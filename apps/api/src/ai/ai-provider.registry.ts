import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { AiKind, AiProvider as ProviderEnum } from '@prisma/client';
import { AI_PROVIDERS, type AIProvider } from './types/ai-provider';

@Injectable()
export class AIProviderRegistry {
  private readonly byKey: Map<ProviderEnum, AIProvider>;

  constructor(@Inject(AI_PROVIDERS) providers: AIProvider[]) {
    this.byKey = new Map(providers.map((p) => [p.key, p]));
  }

  get(key: ProviderEnum): AIProvider {
    const p = this.byKey.get(key);
    if (!p) throw new BadRequestException(`provider not registered: ${key}`);
    return p;
  }

  getForKind(key: ProviderEnum, kind: AiKind): AIProvider {
    const p = this.get(key);
    if (!p.supports(kind)) {
      throw new BadRequestException(`provider ${key} does not support ${kind}`);
    }
    return p;
  }

  list(): Array<{ key: ProviderEnum; kinds: AiKind[] }> {
    const all: AiKind[] = [AiKind.TEXT, AiKind.IMAGE, AiKind.VIDEO];
    return [...this.byKey.values()].map((p) => ({
      key: p.key,
      kinds: all.filter((k) => p.supports(k)),
    }));
  }
}
