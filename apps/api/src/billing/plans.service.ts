import { Injectable, Logger } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PLAN_CATALOG, type PlanSpec } from './plan-catalog';
import type { PlanDto } from './dto/response.dto';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(private readonly prisma: PrismaService) {}

  async ensureSeeded(): Promise<void> {
    for (const spec of PLAN_CATALOG) {
      await this.prisma.plan.upsert({
        where: { code: spec.code },
        create: this.specToCreate(spec),
        update: this.specToUpdate(spec),
      });
    }
    this.logger.log(`plan catalog synced (${PLAN_CATALOG.length} plans)`);
  }

  async listPublic(): Promise<PlanDto[]> {
    await this.ensureSeeded();
    const rows = await this.prisma.plan.findMany({
      where: { isPublic: true, isActive: true },
      orderBy: { position: 'asc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async findById(id: string): Promise<PlanDto | null> {
    const p = await this.prisma.plan.findUnique({ where: { id } });
    return p ? this.toDto(p) : null;
  }

  private specToCreate(spec: PlanSpec): Prisma.PlanCreateInput {
    return {
      code: spec.code,
      tier: spec.tier,
      name: spec.name,
      description: spec.description,
      priceCents: spec.priceCents,
      interval: spec.interval,
      aiCreditsIncluded: spec.aiCreditsIncluded,
      meterLimits: spec.meterLimits as Prisma.InputJsonValue,
      features: spec.features as Prisma.InputJsonValue,
      isPublic: spec.isPublic,
      position: spec.position,
    };
  }

  private specToUpdate(spec: PlanSpec): Prisma.PlanUpdateInput {
    return {
      tier: spec.tier,
      name: spec.name,
      description: spec.description,
      priceCents: spec.priceCents,
      interval: spec.interval,
      aiCreditsIncluded: spec.aiCreditsIncluded,
      meterLimits: spec.meterLimits as Prisma.InputJsonValue,
      features: spec.features as Prisma.InputJsonValue,
      isPublic: spec.isPublic,
      position: spec.position,
    };
  }

  private toDto(p: {
    id: string;
    code: string;
    tier: string;
    name: string;
    description: string | null;
    priceCents: number;
    currency: string;
    interval: string;
    aiCreditsIncluded: number;
    meterLimits: unknown;
    features: unknown;
    position: number;
  }): PlanDto {
    return {
      id: p.id,
      code: p.code,
      tier: p.tier,
      name: p.name,
      description: p.description,
      priceCents: p.priceCents,
      currency: p.currency,
      interval: p.interval,
      aiCreditsIncluded: p.aiCreditsIncluded,
      meterLimits: (p.meterLimits ?? {}) as Record<string, number>,
      features: (p.features ?? {}) as Record<string, unknown>,
      position: p.position,
    };
  }
}
