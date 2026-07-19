import { Controller, Get, Header, UnauthorizedException, Headers } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { collectDefaultMetrics, Counter, Histogram, register } from 'prom-client';
import { Public } from '../auth/decorators/public.decorator';

collectDefaultMetrics({ prefix: 'psyber_' });

export const httpRequestsTotal = new Counter({
  name: 'psyber_http_requests_total',
  help: 'HTTP requests count',
  labelNames: ['method', 'route', 'status'] as const,
});

export const httpRequestDurationMs = new Histogram({
  name: 'psyber_http_request_duration_ms',
  help: 'HTTP request latency (ms)',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000],
});

export const bullJobsProcessed = new Counter({
  name: 'psyber_bull_jobs_processed_total',
  help: 'BullMQ jobs processed',
  labelNames: ['queue', 'status'] as const,
});

@Controller('metrics')
export class MetricsController {
  @Public()
  @Get()
  @Header('Content-Type', register.contentType)
  @ApiExcludeEndpoint()
  async scrape(@Headers('authorization') auth?: string): Promise<string> {
    const token = process.env.METRICS_BEARER_TOKEN;
    if (token) {
      const provided = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
      if (provided !== token) throw new UnauthorizedException('metrics token invalid');
    }
    return register.metrics();
  }
}
