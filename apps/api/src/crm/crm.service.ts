import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadStatus,
  LeadTaskStatus,
  type Prisma,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DEFAULT_PIPELINE_NAME, DEFAULT_STAGES, stageStatusFor } from './default-stages';
import type { CreateLeadDto } from './dto/create-lead.dto';
import type { CreateNoteDto, UpdateNoteDto } from './dto/note.dto';
import type { CreateTaskDto, UpdateTaskDto } from './dto/task.dto';
import type { MoveStageDto } from './dto/move-stage.dto';
import type { UpdateLeadDto } from './dto/update-lead.dto';
import type {
  LeadDto,
  LeadNoteDto,
  LeadTaskDto,
  PipelineDto,
  PipelineStageDto,
} from './dto/response.dto';

const MUTATE_ROLES = [
  SystemRole.OWNER,
  SystemRole.ADMIN,
  SystemRole.MANAGER,
  SystemRole.EDITOR,
];

@Injectable()
export class CrmService {
  private readonly logger = new Logger(CrmService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------- PIPELINE ----------
  async ensurePipeline(brandId: string, actor: AuthenticatedUser): Promise<PipelineDto> {
    await this.loadBrand(brandId, actor);
    let pipeline = await this.prisma.crmPipeline.findFirst({
      where: { organizationId: actor.organizationId, deletedAt: null },
      include: {
        stages: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' },
        },
      },
    });

    if (!pipeline) {
      pipeline = await this.prisma.crmPipeline.create({
        data: {
          organizationId: actor.organizationId,
          name: DEFAULT_PIPELINE_NAME,
          stages: {
            create: DEFAULT_STAGES.map((s) => ({
              name: s.name,
              position: s.position,
              probability: s.probability,
            })),
          },
        },
        include: { stages: { orderBy: { position: 'asc' } } },
      });
    } else if (pipeline.stages.length === 0) {
      const created = await this.prisma.pipelineStage.createMany({
        data: DEFAULT_STAGES.map((s) => ({
          pipelineId: pipeline!.id,
          name: s.name,
          position: s.position,
          probability: s.probability,
        })),
      });
      this.logger.log(`seeded ${created.count} default stages for pipeline ${pipeline.id}`);
      pipeline = await this.prisma.crmPipeline.findUniqueOrThrow({
        where: { id: pipeline.id },
        include: { stages: { where: { deletedAt: null }, orderBy: { position: 'asc' } } },
      });
    }

    return {
      id: pipeline.id,
      name: pipeline.name,
      stages: pipeline.stages.map(this.toStageDto),
    };
  }

  // ---------- LEADS ----------
  async createLead(brandId: string, dto: CreateLeadDto, actor: AuthenticatedUser): Promise<LeadDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);

    const stage = await this.resolveStage(brandId, actor, dto.pipelineStageId, dto.status);
    if (dto.assignedToId) await this.assertOrgUser(dto.assignedToId, actor.organizationId);

    const lead = await this.prisma.lead.create({
      data: {
        brandId,
        email: dto.email,
        phone: dto.phone,
        firstName: dto.firstName,
        lastName: dto.lastName,
        company: dto.company,
        jobTitle: dto.jobTitle,
        valueCents: dto.valueCents,
        score: dto.score ?? 0,
        source: dto.source,
        assignedToId: dto.assignedToId,
        pipelineStageId: stage?.id,
        status: stage ? stageStatusFor(stage.name) : (dto.status ?? LeadStatus.NEW),
        customFields: (dto.customFields ?? {}) as Prisma.InputJsonValue,
        movedToStageAt: stage ? new Date() : null,
      },
    });
    return this.toLeadDto(lead);
  }

  async listLeads(
    brandId: string,
    actor: AuthenticatedUser,
    filter: { status?: LeadStatus; stageId?: string; assignedToId?: string; q?: string; take?: number },
  ): Promise<LeadDto[]> {
    await this.loadBrand(brandId, actor);
    const where: Prisma.LeadWhereInput = {
      brandId,
      deletedAt: null,
      status: filter.status,
      pipelineStageId: filter.stageId,
      assignedToId: filter.assignedToId,
    };
    if (filter.q && filter.q.trim()) {
      const q = filter.q.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { company: { contains: q, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(filter.take ?? 200, 500),
    });
    return rows.map((r) => this.toLeadDto(r));
  }

  async findLead(brandId: string, id: string, actor: AuthenticatedUser): Promise<LeadDto> {
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.lead.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('lead not found');
    return this.toLeadDto(row);
  }

  async updateLead(
    brandId: string,
    id: string,
    dto: UpdateLeadDto,
    actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const lead = await this.prisma.lead.findFirst({ where: { id, brandId, deletedAt: null } });
    if (!lead) throw new NotFoundException('lead not found');

    if (dto.assignedToId) await this.assertOrgUser(dto.assignedToId, actor.organizationId);

    const data: Prisma.LeadUpdateInput = {
      email: dto.email,
      phone: dto.phone,
      firstName: dto.firstName,
      lastName: dto.lastName,
      company: dto.company,
      jobTitle: dto.jobTitle,
      valueCents: dto.valueCents,
      source: dto.source,
      score: dto.score,
      customFields: dto.customFields ? (dto.customFields as Prisma.InputJsonValue) : undefined,
    };
    if (dto.assignedToId !== undefined) {
      data.assignedTo = dto.assignedToId
        ? { connect: { id: dto.assignedToId } }
        : { disconnect: true };
    }

    const updated = await this.prisma.lead.update({ where: { id }, data });
    return this.toLeadDto(updated);
  }

  async moveStage(
    brandId: string,
    id: string,
    dto: MoveStageDto,
    actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const lead = await this.prisma.lead.findFirst({ where: { id, brandId, deletedAt: null } });
    if (!lead) throw new NotFoundException('lead not found');

    const stage = await this.resolveStage(brandId, actor, dto.pipelineStageId, dto.status);
    if (!stage && !dto.status) {
      throw new BadRequestException('pipelineStageId or status required');
    }

    const newStatus = stage ? stageStatusFor(stage.name) : dto.status!;
    const isClosed = newStatus === LeadStatus.WON || newStatus === LeadStatus.LOST;

    const updated = await this.prisma.lead.update({
      where: { id },
      data: {
        pipelineStageId: stage?.id ?? lead.pipelineStageId,
        status: newStatus,
        movedToStageAt: new Date(),
        closedAt: isClosed ? new Date() : null,
      },
    });
    return this.toLeadDto(updated);
  }

  async deleteLead(brandId: string, id: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);
    await this.loadBrand(brandId, actor);
    const lead = await this.prisma.lead.findFirst({ where: { id, brandId, deletedAt: null } });
    if (!lead) throw new NotFoundException('lead not found');
    await this.prisma.lead.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  // ---------- NOTES ----------
  async addNote(
    brandId: string,
    leadId: string,
    dto: CreateNoteDto,
    actor: AuthenticatedUser,
  ): Promise<LeadNoteDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    const note = await this.prisma.leadNote.create({
      data: {
        leadId,
        brandId,
        body: dto.body,
        createdById: actor.id,
      },
    });
    return this.toNoteDto(note);
  }

  async listNotes(brandId: string, leadId: string, actor: AuthenticatedUser): Promise<LeadNoteDto[]> {
    await this.assertLeadInBrand(brandId, leadId, actor);
    const rows = await this.prisma.leadNote.findMany({
      where: { leadId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((n) => this.toNoteDto(n));
  }

  async updateNote(
    brandId: string,
    leadId: string,
    noteId: string,
    dto: UpdateNoteDto,
    actor: AuthenticatedUser,
  ): Promise<LeadNoteDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    const existing = await this.prisma.leadNote.findFirst({
      where: { id: noteId, leadId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('note not found');
    const updated = await this.prisma.leadNote.update({
      where: { id: noteId },
      data: { body: dto.body },
    });
    return this.toNoteDto(updated);
  }

  async deleteNote(
    brandId: string,
    leadId: string,
    noteId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    const existing = await this.prisma.leadNote.findFirst({
      where: { id: noteId, leadId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('note not found');
    await this.prisma.leadNote.update({
      where: { id: noteId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- TASKS ----------
  async addTask(
    brandId: string,
    leadId: string,
    dto: CreateTaskDto,
    actor: AuthenticatedUser,
  ): Promise<LeadTaskDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    if (dto.assignedToId) await this.assertOrgUser(dto.assignedToId, actor.organizationId);
    const due = dto.dueAt ? new Date(dto.dueAt) : null;
    if (due && Number.isNaN(due.getTime())) throw new BadRequestException('dueAt invalid');

    const task = await this.prisma.leadTask.create({
      data: {
        leadId,
        brandId,
        title: dto.title,
        description: dto.description,
        dueAt: due,
        assignedToId: dto.assignedToId,
        createdById: actor.id,
      },
    });
    return this.toTaskDto(task);
  }

  async listTasks(brandId: string, leadId: string, actor: AuthenticatedUser): Promise<LeadTaskDto[]> {
    await this.assertLeadInBrand(brandId, leadId, actor);
    const rows = await this.prisma.leadTask.findMany({
      where: { leadId, deletedAt: null },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((t) => this.toTaskDto(t));
  }

  async updateTask(
    brandId: string,
    leadId: string,
    taskId: string,
    dto: UpdateTaskDto,
    actor: AuthenticatedUser,
  ): Promise<LeadTaskDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    const existing = await this.prisma.leadTask.findFirst({
      where: { id: taskId, leadId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('task not found');

    if (dto.assignedToId) await this.assertOrgUser(dto.assignedToId, actor.organizationId);
    const data: Prisma.LeadTaskUpdateInput = {
      title: dto.title,
      description: dto.description,
      dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
    };
    if (dto.status) {
      data.status = dto.status;
      if (dto.status === LeadTaskStatus.DONE) data.completedAt = new Date();
      if (dto.status === LeadTaskStatus.OPEN || dto.status === LeadTaskStatus.IN_PROGRESS) {
        data.completedAt = null;
      }
    }
    if (dto.assignedToId !== undefined) {
      data.assignedTo = dto.assignedToId
        ? { connect: { id: dto.assignedToId } }
        : { disconnect: true };
    }

    const updated = await this.prisma.leadTask.update({ where: { id: taskId }, data });
    return this.toTaskDto(updated);
  }

  async deleteTask(
    brandId: string,
    leadId: string,
    taskId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.assertLeadInBrand(brandId, leadId, actor);
    const existing = await this.prisma.leadTask.findFirst({
      where: { id: taskId, leadId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('task not found');
    await this.prisma.leadTask.update({
      where: { id: taskId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private async assertLeadInBrand(brandId: string, leadId: string, actor: AuthenticatedUser): Promise<void> {
    await this.loadBrand(brandId, actor);
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, brandId, deletedAt: null },
      select: { id: true },
    });
    if (!lead) throw new NotFoundException('lead not found');
  }

  private async resolveStage(
    brandId: string,
    actor: AuthenticatedUser,
    stageId?: string,
    status?: LeadStatus,
  ) {
    if (stageId) {
      const stage = await this.prisma.pipelineStage.findFirst({
        where: {
          id: stageId,
          pipeline: { organizationId: actor.organizationId },
          deletedAt: null,
        },
      });
      if (!stage) throw new BadRequestException('pipelineStageId invalid');
      return stage;
    }
    if (status) {
      const pipeline = await this.ensurePipeline(brandId, actor);
      const match = pipeline.stages.find((s) => stageStatusFor(s.name) === status);
      if (match) {
        return this.prisma.pipelineStage.findUnique({ where: { id: match.id } });
      }
    }
    return null;
  }

  private async assertOrgUser(userId: string, organizationId: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new BadRequestException('assignedToId not in organization');
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    if (!actor.roles.some((r) => allowed.includes(r))) {
      throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
    }
  }

  private toStageDto = (s: {
    id: string;
    name: string;
    position: number;
    probability: number;
  }): PipelineStageDto => ({
    id: s.id,
    name: s.name,
    position: s.position,
    probability: s.probability,
    systemKey: stageStatusFor(s.name),
  });

  private toLeadDto(l: {
    id: string;
    brandId: string;
    email: string | null;
    phone: string | null;
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    jobTitle: string | null;
    valueCents: number | null;
    status: LeadStatus;
    score: number;
    source: string | null;
    pipelineStageId: string | null;
    assignedToId: string | null;
    movedToStageAt: Date | null;
    closedAt: Date | null;
    createdAt: Date;
  }): LeadDto {
    return {
      id: l.id,
      brandId: l.brandId,
      email: l.email,
      phone: l.phone,
      firstName: l.firstName,
      lastName: l.lastName,
      company: l.company,
      jobTitle: l.jobTitle,
      valueCents: l.valueCents,
      status: l.status,
      score: l.score,
      source: l.source,
      pipelineStageId: l.pipelineStageId,
      assignedToId: l.assignedToId,
      movedToStageAt: l.movedToStageAt,
      closedAt: l.closedAt,
      createdAt: l.createdAt,
    };
  }

  private toNoteDto(n: {
    id: string;
    leadId: string;
    body: string;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): LeadNoteDto {
    return {
      id: n.id,
      leadId: n.leadId,
      body: n.body,
      createdById: n.createdById,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    };
  }

  private toTaskDto(t: {
    id: string;
    leadId: string;
    title: string;
    description: string | null;
    status: LeadTaskStatus;
    dueAt: Date | null;
    completedAt: Date | null;
    assignedToId: string | null;
    createdAt: Date;
  }): LeadTaskDto {
    return {
      id: t.id,
      leadId: t.leadId,
      title: t.title,
      description: t.description,
      status: t.status,
      dueAt: t.dueAt,
      completedAt: t.completedAt,
      assignedToId: t.assignedToId,
      createdAt: t.createdAt,
    };
  }
}
