import { createHash } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import type {
  CreateFeatureFlagDto,
  FlagAssignmentDto,
  UpdateFeatureFlagDto,
} from './dto/feature-flag.dto';
import type { FeatureFlagDto, FlagAssignmentRowDto } from './dto/response.dto';

@Injectable()
export class FeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<FeatureFlagDto[]> {
    const rows = await this.prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
      include: { _count: { select: { assignments: true } } },
    });
    return rows.map((r) => this.toDto(r, r._count.assignments));
  }

  async create(dto: CreateFeatureFlagDto, actor: AuthenticatedUser): Promise<FeatureFlagDto> {
    try {
      const row = await this.prisma.featureFlag.create({
        data: {
          key: dto.key,
          name: dto.name,
          description: dto.description,
          enabledGlobally: dto.enabledGlobally ?? false,
          rolloutPercentage: dto.rolloutPercentage ?? 0,
          conditions: (dto.conditions ?? {}) as Prisma.InputJsonValue,
          createdById: actor.id,
        },
      });
      return this.toDto(row, 0);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException(`flag key already exists: ${dto.key}`);
      }
      throw err;
    }
  }

  async update(key: string, dto: UpdateFeatureFlagDto): Promise<FeatureFlagDto> {
    const existing = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!existing) throw new NotFoundException('flag not found');
    const row = await this.prisma.featureFlag.update({
      where: { key },
      data: {
        name: dto.name,
        description: dto.description,
        enabledGlobally: dto.enabledGlobally,
        rolloutPercentage: dto.rolloutPercentage,
        conditions: dto.conditions ? (dto.conditions as Prisma.InputJsonValue) : undefined,
      },
      include: { _count: { select: { assignments: true } } },
    });
    return this.toDto(row, row._count.assignments);
  }

  async remove(key: string): Promise<void> {
    await this.prisma.featureFlag.delete({ where: { key } }).catch(() => undefined);
  }

  async listAssignments(key: string): Promise<FlagAssignmentRowDto[]> {
    const assignments = await this.prisma.featureFlagAssignment.findMany({
      where: { flagKey: key },
      orderBy: { createdAt: 'desc' },
    });
    if (assignments.length === 0) return [];
    const orgIds = [...new Set(assignments.map((a) => a.organizationId))];
    const orgs = await this.prisma.organization.findMany({
      where: { id: { in: orgIds } },
      select: { id: true, name: true },
    });
    const byId = new Map(orgs.map((o) => [o.id, o.name]));
    return assignments.map((a) => ({
      organizationId: a.organizationId,
      organizationName: byId.get(a.organizationId) ?? 'Unknown',
      enabled: a.enabled,
      createdAt: a.createdAt,
    }));
  }

  async setAssignment(
    key: string,
    dto: FlagAssignmentDto,
    actor: AuthenticatedUser,
  ): Promise<FlagAssignmentRowDto> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) throw new NotFoundException('flag not found');
    const org = await this.prisma.organization.findUnique({
      where: { id: dto.organizationId },
      select: { id: true, name: true },
    });
    if (!org) throw new NotFoundException('organization not found');

    const row = await this.prisma.featureFlagAssignment.upsert({
      where: {
        flagKey_organizationId: { flagKey: key, organizationId: dto.organizationId },
      },
      create: {
        flagKey: key,
        organizationId: dto.organizationId,
        enabled: dto.enabled,
        createdById: actor.id,
      },
      update: { enabled: dto.enabled },
    });
    return {
      organizationId: row.organizationId,
      organizationName: org.name,
      enabled: row.enabled,
      createdAt: row.createdAt,
    };
  }

  async removeAssignment(key: string, organizationId: string): Promise<void> {
    await this.prisma.featureFlagAssignment
      .delete({ where: { flagKey_organizationId: { flagKey: key, organizationId } } })
      .catch(() => undefined);
  }

  /** Used by other modules to check flag for a tenant. */
  async isEnabled(key: string, organizationId: string): Promise<boolean> {
    const [flag, override] = await Promise.all([
      this.prisma.featureFlag.findUnique({ where: { key } }),
      this.prisma.featureFlagAssignment.findUnique({
        where: { flagKey_organizationId: { flagKey: key, organizationId } },
      }),
    ]);
    if (!flag) return false;
    if (override) return override.enabled;
    if (flag.enabledGlobally) return true;
    if (flag.rolloutPercentage <= 0) return false;
    return this.bucket(`${key}:${organizationId}`) < flag.rolloutPercentage;
  }

  private bucket(seed: string): number {
    const hex = createHash('sha256').update(seed).digest('hex').slice(0, 8);
    const n = parseInt(hex, 16);
    return n % 100;
  }

  private toDto(
    f: {
      id: string;
      key: string;
      name: string;
      description: string | null;
      enabledGlobally: boolean;
      rolloutPercentage: number;
      conditions: unknown;
    },
    assignmentCount: number,
  ): FeatureFlagDto {
    return {
      id: f.id,
      key: f.key,
      name: f.name,
      description: f.description,
      enabledGlobally: f.enabledGlobally,
      rolloutPercentage: f.rolloutPercentage,
      conditions: (f.conditions ?? {}) as Record<string, unknown>,
      assignmentCount,
    };
  }
}
