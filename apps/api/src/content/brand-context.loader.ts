import { Injectable, NotFoundException } from '@nestjs/common';
import { IntelligenceJobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { BrandContext } from './content-composer';

@Injectable()
export class BrandContextLoader {
  constructor(private readonly prisma: PrismaService) {}

  async load(brandId: string, organizationId: string): Promise<BrandContext> {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId, deletedAt: null },
      include: { voice: true },
    });
    if (!brand) throw new NotFoundException('brand not found');

    const intelJob = await this.prisma.brandIntelligenceJob.findFirst({
      where: { brandId, status: IntelligenceJobStatus.COMPLETED },
      orderBy: { completedAt: 'desc' },
      select: { result: true },
    });

    const intel = this.parseIntelligence(intelJob?.result);

    return {
      name: brand.name,
      domain: brand.domain,
      industry: brand.industry,
      description: brand.description,
      voice: brand.voice
        ? {
            tone: brand.voice.tone,
            style: brand.voice.style,
            personality: brand.voice.personality,
            doList: brand.voice.doList,
            dontList: brand.voice.dontList,
          }
        : null,
      intelligence: intel,
    };
  }

  private parseIntelligence(result: unknown): BrandContext['intelligence'] {
    if (!result || typeof result !== 'object') return null;
    const r = result as Record<string, unknown>;
    const metadata = (r.metadata ?? {}) as Record<string, unknown>;
    const tone = (r.tone ?? {}) as Record<string, unknown>;
    const keywords = Array.isArray(r.keywords) ? (r.keywords as Array<{ term: string }>) : [];
    return {
      metadataDescription:
        typeof metadata.description === 'string' ? metadata.description : null,
      services: Array.isArray(r.services) ? (r.services as string[]) : [],
      keywords: keywords.map((k) => k.term).filter(Boolean),
      toneDominant: typeof tone.dominant === 'string' ? tone.dominant : null,
    };
  }
}
