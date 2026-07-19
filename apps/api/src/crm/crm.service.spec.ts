import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { LeadStatus, LeadTaskStatus, SystemRole } from '@prisma/client';
import { CrmService } from './crm.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const LEAD = '00000000-0000-0000-0000-000000000003';
const STAGE = '00000000-0000-0000-0000-000000000004';
const USER = '00000000-0000-0000-0000-0000000000aa';
const NOTE = '00000000-0000-0000-0000-000000000005';
const TASK = '00000000-0000-0000-0000-000000000006';

const actor = (roles: SystemRole[]): AuthenticatedUser => ({
  id: USER,
  organizationId: ORG,
  email: 'a@x.com',
  roles,
  permissions: [],
});

const makePrisma = () => ({
  brand: { findFirst: jest.fn() },
  crmPipeline: { findFirst: jest.fn(), create: jest.fn(), findUniqueOrThrow: jest.fn() },
  pipelineStage: { findFirst: jest.fn(), findUnique: jest.fn(), createMany: jest.fn() },
  lead: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  leadNote: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  leadTask: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  user: { findFirst: jest.fn() },
});

const stages = [
  { id: STAGE, name: 'New', position: 0, probability: 10 },
  { id: 's2', name: 'Contacted', position: 1, probability: 25 },
  { id: 's3', name: 'Won', position: 4, probability: 100 },
  { id: 's4', name: 'Lost', position: 5, probability: 0 },
];

describe('CrmService', () => {
  let service: CrmService;
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(async () => {
    prisma = makePrisma();
    const mod = await Test.createTestingModule({
      providers: [CrmService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = mod.get(CrmService);
  });

  // ---------- PIPELINE ----------
  describe('ensurePipeline', () => {
    it('creates default pipeline + 6 stages when none exists', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.crmPipeline.findFirst.mockResolvedValue(null);
      prisma.crmPipeline.create.mockResolvedValue({ id: 'p1', name: 'Sales Pipeline', stages });
      const out = await service.ensurePipeline(BRAND, actor([SystemRole.VIEWER]));
      expect(prisma.crmPipeline.create).toHaveBeenCalled();
      expect(out.stages.length).toBeGreaterThan(0);
    });

    it('seeds stages when pipeline exists without any', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.crmPipeline.findFirst.mockResolvedValue({ id: 'p1', name: 'Sales Pipeline', stages: [] });
      prisma.pipelineStage.createMany.mockResolvedValue({ count: 6 });
      prisma.crmPipeline.findUniqueOrThrow.mockResolvedValue({
        id: 'p1',
        name: 'Sales Pipeline',
        stages,
      });
      const out = await service.ensurePipeline(BRAND, actor([SystemRole.VIEWER]));
      expect(prisma.pipelineStage.createMany).toHaveBeenCalled();
      expect(out.stages.length).toBe(stages.length);
    });
  });

  // ---------- LEADS ----------
  describe('createLead', () => {
    it('rejects viewer', async () => {
      await expect(
        service.createLead(BRAND, { email: 'x@x.com' }, actor([SystemRole.VIEWER])),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects invalid stage', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.pipelineStage.findFirst.mockResolvedValue(null);
      await expect(
        service.createLead(BRAND, { pipelineStageId: 'bad' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('creates with explicit stage + syncs status', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.pipelineStage.findFirst.mockResolvedValue({ id: STAGE, name: 'Contacted' });
      prisma.lead.create.mockResolvedValue({
        id: LEAD,
        brandId: BRAND,
        email: 'x@x.com',
        phone: null,
        firstName: null,
        lastName: null,
        company: null,
        jobTitle: null,
        valueCents: null,
        status: LeadStatus.CONTACTED,
        score: 0,
        source: null,
        pipelineStageId: STAGE,
        assignedToId: null,
        movedToStageAt: new Date(),
        closedAt: null,
        createdAt: new Date(),
      });
      const out = await service.createLead(
        BRAND,
        { email: 'x@x.com', pipelineStageId: STAGE },
        actor([SystemRole.EDITOR]),
      );
      expect(out.status).toBe(LeadStatus.CONTACTED);
    });

    it('rejects assignedToId not in org', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(
        service.createLead(BRAND, { assignedToId: 'bad' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('moveStage', () => {
    it('rejects when nothing supplied', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      await expect(
        service.moveStage(BRAND, LEAD, {}, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('sets closedAt when status becomes WON', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD, pipelineStageId: STAGE });
      prisma.pipelineStage.findFirst.mockResolvedValue({ id: 's3', name: 'Won' });
      prisma.lead.update.mockResolvedValue({
        id: LEAD,
        brandId: BRAND,
        email: null,
        phone: null,
        firstName: null,
        lastName: null,
        company: null,
        jobTitle: null,
        valueCents: null,
        status: LeadStatus.WON,
        score: 0,
        source: null,
        pipelineStageId: 's3',
        assignedToId: null,
        movedToStageAt: new Date(),
        closedAt: new Date(),
        createdAt: new Date(),
      });
      const out = await service.moveStage(
        BRAND,
        LEAD,
        { pipelineStageId: 's3' },
        actor([SystemRole.EDITOR]),
      );
      expect(out.status).toBe(LeadStatus.WON);
      expect(prisma.lead.update).toHaveBeenCalledWith({
        where: { id: LEAD },
        data: expect.objectContaining({ closedAt: expect.any(Date), status: LeadStatus.WON }),
      });
    });
  });

  describe('deleteLead', () => {
    it('requires Manager+', async () => {
      await expect(service.deleteLead(BRAND, LEAD, actor([SystemRole.EDITOR]))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  // ---------- NOTES ----------
  describe('notes', () => {
    it('addNote persists with createdById', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      prisma.leadNote.create.mockResolvedValue({
        id: NOTE,
        leadId: LEAD,
        body: 'called',
        createdById: USER,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const out = await service.addNote(BRAND, LEAD, { body: 'called' }, actor([SystemRole.EDITOR]));
      expect(out.body).toBe('called');
      expect(prisma.leadNote.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ leadId: LEAD, createdById: USER, body: 'called' }),
      });
    });

    it('updateNote 404 when missing', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      prisma.leadNote.findFirst.mockResolvedValue(null);
      await expect(
        service.updateNote(BRAND, LEAD, NOTE, { body: 'x' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ---------- TASKS ----------
  describe('tasks', () => {
    it('addTask validates dueAt', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      await expect(
        service.addTask(BRAND, LEAD, { title: 'call', dueAt: 'not-a-date' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('updateTask DONE sets completedAt', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      prisma.leadTask.findFirst.mockResolvedValue({ id: TASK });
      prisma.leadTask.update.mockResolvedValue({
        id: TASK,
        leadId: LEAD,
        title: 'call',
        description: null,
        status: LeadTaskStatus.DONE,
        dueAt: null,
        completedAt: new Date(),
        assignedToId: null,
        createdAt: new Date(),
      });
      const out = await service.updateTask(
        BRAND,
        LEAD,
        TASK,
        { status: LeadTaskStatus.DONE },
        actor([SystemRole.EDITOR]),
      );
      expect(out.status).toBe(LeadTaskStatus.DONE);
      expect(prisma.leadTask.update).toHaveBeenCalledWith({
        where: { id: TASK },
        data: expect.objectContaining({ status: LeadTaskStatus.DONE, completedAt: expect.any(Date) }),
      });
    });

    it('updateTask reopen clears completedAt', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.lead.findFirst.mockResolvedValue({ id: LEAD });
      prisma.leadTask.findFirst.mockResolvedValue({ id: TASK });
      prisma.leadTask.update.mockResolvedValue({
        id: TASK,
        leadId: LEAD,
        title: 't',
        description: null,
        status: LeadTaskStatus.OPEN,
        dueAt: null,
        completedAt: null,
        assignedToId: null,
        createdAt: new Date(),
      });
      await service.updateTask(
        BRAND,
        LEAD,
        TASK,
        { status: LeadTaskStatus.OPEN },
        actor([SystemRole.EDITOR]),
      );
      expect(prisma.leadTask.update).toHaveBeenCalledWith({
        where: { id: TASK },
        data: expect.objectContaining({ status: LeadTaskStatus.OPEN, completedAt: null }),
      });
    });
  });
});
