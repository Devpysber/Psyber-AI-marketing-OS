import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InvitationStatus, SystemRole } from '@prisma/client';
import { OrganizationsService } from './organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';
import { TokenService } from '../auth/token.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_ORG = '00000000-0000-0000-0000-000000000002';
const ACTOR_ID = '00000000-0000-0000-0000-0000000000aa';
const TARGET_ID = '00000000-0000-0000-0000-0000000000bb';
const ROLE_ID = '00000000-0000-0000-0000-0000000000cc';

const actor = (roles: SystemRole[], orgId = ORG_ID): AuthenticatedUser => ({
  id: ACTOR_ID,
  organizationId: orgId,
  email: 'actor@x.com',
  roles,
  permissions: [],
});

const makePrisma = () => ({
  $transaction: jest.fn(),
  organization: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  role: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn() },
  user: {
    findFirst: jest.fn(),
    findFirstOrThrow: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  userRole: { create: jest.fn(), createMany: jest.fn(), deleteMany: jest.fn(), upsert: jest.fn() },
  invitation: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
});

const makeTokens = () => ({
  generateOpaqueToken: jest.fn().mockReturnValue({ token: 'tok', hash: 'tok-hash' }),
  hash: jest.fn().mockReturnValue('tok-hash'),
});

const makeMailer = () => ({
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
});

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let prisma: ReturnType<typeof makePrisma>;
  let tokens: ReturnType<typeof makeTokens>;
  let mailer: ReturnType<typeof makeMailer>;

  beforeEach(async () => {
    prisma = makePrisma();
    tokens = makeTokens();
    mailer = makeMailer();
    const mod = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
        { provide: MailerService, useValue: mailer },
      ],
    }).compile();
    service = mod.get(OrganizationsService);
  });

  // ---------- CREATE ----------
  describe('create', () => {
    it('throws when slug taken', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'x' });
      await expect(
        service.create({ slug: 'acme', name: 'Acme' }, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates org, owner role, links actor', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      const txOrg = {
        id: 'new-org',
        slug: 'acme',
        name: 'Acme',
        billingEmail: null,
        settings: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          organization: { create: jest.fn().mockResolvedValue(txOrg) },
          role: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
          userRole: { create: jest.fn().mockResolvedValue({}) },
        }),
      );
      const out = await service.create({ slug: 'acme', name: 'Acme' }, actor([SystemRole.OWNER]));
      expect(out.id).toBe('new-org');
    });
  });

  // ---------- READ ----------
  describe('findById', () => {
    it('forbids cross-org', async () => {
      await expect(service.findById(OTHER_ORG, actor([SystemRole.OWNER]))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('404 when missing', async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      await expect(service.findById(ORG_ID, actor([SystemRole.OWNER]))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ---------- UPDATE ----------
  describe('update', () => {
    it('rejects viewer', async () => {
      await expect(
        service.update(ORG_ID, { name: 'New' }, actor([SystemRole.VIEWER])),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('updates name', async () => {
      prisma.organization.findFirst.mockResolvedValue({ id: ORG_ID });
      prisma.organization.update.mockResolvedValue({
        id: ORG_ID,
        slug: 'acme',
        name: 'Acme2',
        billingEmail: null,
        settings: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const out = await service.update(ORG_ID, { name: 'Acme2' }, actor([SystemRole.ADMIN]));
      expect(out.name).toBe('Acme2');
    });
  });

  // ---------- DELETE ----------
  describe('softDelete', () => {
    it('only Owner can delete', async () => {
      await expect(service.softDelete(ORG_ID, actor([SystemRole.ADMIN]))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('sets deletedAt', async () => {
      prisma.organization.findFirst.mockResolvedValue({ id: ORG_ID });
      prisma.organization.update.mockResolvedValue({});
      await service.softDelete(ORG_ID, actor([SystemRole.OWNER]));
      expect(prisma.organization.update).toHaveBeenCalledWith({
        where: { id: ORG_ID },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });

  // ---------- INVITE ----------
  describe('invite', () => {
    it('rejects when user already member', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
      await expect(
        service.invite(ORG_ID, { email: 'x@x.com', systemRole: SystemRole.EDITOR }, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects duplicate pending invitation', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.invitation.findFirst.mockResolvedValue({ id: 'i1' });
      await expect(
        service.invite(ORG_ID, { email: 'x@x.com', systemRole: SystemRole.EDITOR }, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates invitation + sends email when role exists', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.invitation.findFirst.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue({ id: ROLE_ID, name: 'Editor' });
      prisma.invitation.create.mockResolvedValue({
        id: 'inv1',
        email: 'x@x.com',
        roleId: ROLE_ID,
        invitedById: ACTOR_ID,
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 1000),
        createdAt: new Date(),
        role: { name: 'Editor' },
        organization: { name: 'Acme' },
      });
      const out = await service.invite(
        ORG_ID,
        { email: 'x@x.com', systemRole: SystemRole.EDITOR },
        actor([SystemRole.MANAGER]),
      );
      expect(out.id).toBe('inv1');
      expect(mailer.sendInvitationEmail).toHaveBeenCalledWith(
        'x@x.com',
        expect.objectContaining({ token: 'tok', organizationName: 'Acme', roleName: 'Editor' }),
      );
    });

    it('rejects when neither roleId nor systemRole provided', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.invitation.findFirst.mockResolvedValue(null);
      await expect(
        service.invite(ORG_ID, { email: 'x@x.com' }, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ---------- REVOKE ----------
  describe('revokeInvitation', () => {
    it('404 when not found', async () => {
      prisma.invitation.findFirst.mockResolvedValue(null);
      await expect(
        service.revokeInvitation(ORG_ID, 'inv1', actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects non-pending', async () => {
      prisma.invitation.findFirst.mockResolvedValue({ id: 'inv1', status: InvitationStatus.ACCEPTED });
      await expect(
        service.revokeInvitation(ORG_ID, 'inv1', actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('revokes pending', async () => {
      prisma.invitation.findFirst.mockResolvedValue({ id: 'inv1', status: InvitationStatus.PENDING });
      await service.revokeInvitation(ORG_ID, 'inv1', actor([SystemRole.OWNER]));
      expect(prisma.invitation.update).toHaveBeenCalledWith({
        where: { id: 'inv1' },
        data: { status: InvitationStatus.REVOKED, revokedAt: expect.any(Date) },
      });
    });
  });

  // ---------- ACCEPT ----------
  describe('acceptInvitation', () => {
    it('rejects invalid token', async () => {
      prisma.invitation.findUnique.mockResolvedValue(null);
      await expect(
        service.acceptInvitation({ token: 't'.repeat(40) }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('expires stale invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'i1',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() - 1000),
        organizationId: ORG_ID,
        email: 'x@x.com',
        roleId: ROLE_ID,
        role: { name: 'Editor' },
      });
      await expect(
        service.acceptInvitation({ token: 't'.repeat(40) }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.invitation.update).toHaveBeenCalledWith({
        where: { id: 'i1' },
        data: { status: InvitationStatus.EXPIRED },
      });
    });

    it('attaches role to existing user', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'i1',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
        organizationId: ORG_ID,
        email: 'x@x.com',
        roleId: ROLE_ID,
        role: { name: 'Editor' },
      });
      prisma.user.findFirst.mockResolvedValue({ id: TARGET_ID });
      prisma.$transaction.mockResolvedValue([]);
      const out = await service.acceptInvitation({ token: 't'.repeat(40) });
      expect(out).toEqual({ userId: TARGET_ID, organizationId: ORG_ID });
    });

    it('creates new user when password provided', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'i1',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
        organizationId: ORG_ID,
        email: 'x@x.com',
        roleId: ROLE_ID,
        role: { name: 'Editor' },
      });
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: TARGET_ID });
      prisma.$transaction.mockResolvedValue([]);
      const out = await service.acceptInvitation({
        token: 't'.repeat(40),
        password: 'StrongPass123!',
        firstName: 'A',
        lastName: 'B',
      });
      expect(out.userId).toBe(TARGET_ID);
    });

    it('requires password for new account', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'i1',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
        organizationId: ORG_ID,
        email: 'x@x.com',
        roleId: ROLE_ID,
        role: { name: 'Editor' },
      });
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(
        service.acceptInvitation({ token: 't'.repeat(40) }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ---------- MEMBER ROLES ----------
  describe('updateMemberRoles', () => {
    it('rejects invalid role ids', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        organizationId: ORG_ID,
        userRoles: [],
      });
      prisma.role.findMany.mockResolvedValue([{ id: ROLE_ID }]);
      await expect(
        service.updateMemberRoles(
          ORG_ID,
          TARGET_ID,
          { roleIds: [ROLE_ID, 'bad'] },
          actor([SystemRole.OWNER]),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('blocks demoting last owner', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        organizationId: ORG_ID,
        userRoles: [{ role: { systemRole: SystemRole.OWNER } }],
      });
      prisma.role.findMany.mockResolvedValue([{ id: ROLE_ID, systemRole: SystemRole.ADMIN }]);
      prisma.user.count.mockResolvedValue(0);
      await expect(
        service.updateMemberRoles(
          ORG_ID,
          TARGET_ID,
          { roleIds: [ROLE_ID] },
          actor([SystemRole.OWNER]),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('replaces roles when valid', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        organizationId: ORG_ID,
        userRoles: [{ role: { systemRole: SystemRole.EDITOR } }],
      });
      prisma.role.findMany.mockResolvedValue([{ id: ROLE_ID, systemRole: SystemRole.ADMIN }]);
      prisma.$transaction.mockResolvedValue([]);
      prisma.user.findFirstOrThrow.mockResolvedValue({
        id: TARGET_ID,
        email: 't@x.com',
        firstName: null,
        lastName: null,
        createdAt: new Date(),
        lastLoginAt: null,
        userRoles: [{ role: { id: ROLE_ID, name: 'Admin' } }],
      });
      const out = await service.updateMemberRoles(
        ORG_ID,
        TARGET_ID,
        { roleIds: [ROLE_ID] },
        actor([SystemRole.OWNER]),
      );
      expect(out.roleIds).toEqual([ROLE_ID]);
    });
  });

  // ---------- REMOVE MEMBER ----------
  describe('removeMember', () => {
    it('blocks self-removal', async () => {
      await expect(
        service.removeMember(ORG_ID, ACTOR_ID, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('blocks removing last owner', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        userRoles: [{ role: { systemRole: SystemRole.OWNER } }],
      });
      prisma.user.count.mockResolvedValue(0);
      await expect(
        service.removeMember(ORG_ID, TARGET_ID, actor([SystemRole.OWNER])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('soft-deletes when allowed', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        userRoles: [{ role: { systemRole: SystemRole.EDITOR } }],
      });
      prisma.user.update.mockResolvedValue({});
      await service.removeMember(ORG_ID, TARGET_ID, actor([SystemRole.ADMIN]));
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: TARGET_ID },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });
});
