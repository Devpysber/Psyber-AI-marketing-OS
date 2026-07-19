import { Injectable, Logger } from '@nestjs/common';

export class FetchError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'FetchError';
  }
}

export interface FetchResult {
  url: string;
  status: number;
  html: string;
  contentType: string;
}

@Injectable()
export class HttpFetcher {
  private readonly logger = new Logger(HttpFetcher.name);
  private readonly userAgent = 'PsyberBrandIntelligence/1.0 (+https://psyber.co/bot)';
  private readonly timeoutMs = 15_000;
  private readonly maxBytes = 5 * 1024 * 1024;

  async fetchHtml(url: string): Promise<FetchResult> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: ctl.signal,
        headers: {
          'User-Agent': this.userAgent,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en;q=0.9',
        },
      });

      if (res.status >= 500) {
        throw new FetchError(`upstream ${res.status}`, res.status, true);
      }
      if (res.status === 429) {
        throw new FetchError('rate limited', 429, true);
      }
      if (res.status >= 400) {
        throw new FetchError(`http ${res.status}`, res.status, false);
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('html') && !contentType.includes('xml')) {
        throw new FetchError(`non-html content-type: ${contentType}`, res.status, false);
      }

      const html = await this.readBounded(res);
      return { url: res.url, status: res.status, html, contentType };
    } catch (err) {
      if (err instanceof FetchError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new FetchError('timeout', undefined, true);
      }
      throw new FetchError(`network error: ${(err as Error).message}`, undefined, true);
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchText(url: string): Promise<string | null> {
    try {
      const res = await this.fetchHtml(url);
      return res.html;
    } catch (err) {
      this.logger.debug(`fetchText optional miss: ${url} ${(err as Error).message}`);
      return null;
    }
  }

  private async readBounded(res: Response): Promise<string> {
    const reader = res.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > this.maxBytes) {
        await reader.cancel();
        throw new FetchError(`response exceeds ${this.maxBytes} bytes`, res.status, false);
      }
      chunks.push(value);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
  }
}
