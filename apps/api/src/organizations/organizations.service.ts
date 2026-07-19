import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  InvitationStatus,
  type Prisma,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';
import { TokenService } from '../auth/token.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import type { CreateOrganizationDto } from './dto/create-organization.dto';
import type { UpdateOrganizationDto } from './dto/update-organization.dto';
import type { InviteMemberDto } from './dto/invite-member.dto';
import type { AcceptInvitationDto } from './dto/accept-invitation.dto';
import type { UpdateMemberRolesDto } from './dto/update-member-role.dto';
import type {
  InvitationDto,
  MemberDto,
  OrganizationDto,
} from './dto/organization-response.dto';

const BCRYPT_ROUNDS = 12;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
    private readonly tokens: TokenService,
  ) {}

  // ---------- ORG CRUD ----------
  async create(dto: CreateOrganizationDto, actor: AuthenticatedUser): Promise<OrganizationDto> {
    const existing = await this.prisma.organization.findUnique({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException('slug taken');

    const org = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          slug: dto.slug,
          name: dto.name,
          billingEmail: dto.billingEmail,
        },
      });
      const ownerRole = await tx.role.create({
        data: {
          organizationId: created.id,
          name: 'Owner',
          systemRole: SystemRole.OWNER,
          isSystem: true,
        },
      });
      await tx.userRole.create({ data: { userId: actor.id, roleId: ownerRole.id } });
      return created;
    });

    return this.toOrgDto(org);
  }

  async findById(id: string, actor: AuthenticatedUser): Promise<OrganizationDto> {
    this.assertSameOrg(id, actor);
    const org = await this.prisma.organization.findFirst({ where: { id, deletedAt: null } });
    if (!org) throw new NotFoundException('organization not found');
    return this.toOrgDto(org);
  }

  async update(
    id: string,
    dto: UpdateOrganizationDto,
    actor: AuthenticatedUser,
  ): Promise<OrganizationDto> {
    this.assertSameOrg(id, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN]);
    const exists = await this.prisma.organization.findFirst({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException('organization not found');

    const data: Prisma.OrganizationUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.billingEmail !== undefined) data.billingEmail = dto.billingEmail;
    if (dto.settings !== undefined) data.settings = dto.settings as Prisma.InputJsonValue;

    const org = await this.prisma.organization.update({ where: { id }, data });
    return this.toOrgDto(org);
  }

  async softDelete(id: string, actor: AuthenticatedUser): Promise<void> {
    this.assertSameOrg(id, actor);
    this.assertRole(actor, [SystemRole.OWNER]);
    const exists = await this.prisma.organization.findFirst({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException('organization not found');
    await this.prisma.organization.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- MEMBERS ----------
  async listMembers(orgId: string, actor: AuthenticatedUser): Promise<MemberDto[]> {
    this.assertSameOrg(orgId, actor);
    const users = await this.prisma.user.findMany({
      where: { organizationId: orgId, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return users.map((u) => ({
      userId: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      roleIds: u.userRoles.map((ur) => ur.role.id),
      roleNames: u.userRoles.map((ur) => ur.role.name),
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    }));
  }

  async updateMemberRoles(
    orgId: string,
    userId: string,
    dto: UpdateMemberRolesDto,
    actor: AuthenticatedUser,
  ): Promise<MemberDto> {
    this.assertSameOrg(orgId, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN]);

    const target = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: orgId, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) throw new NotFoundException('member not found');

    const roles = await this.prisma.role.findMany({
      where: { id: { in: dto.roleIds }, organizationId: orgId, deletedAt: null },
    });
    if (roles.length !== dto.roleIds.length) {
      throw new BadRequestException('one or more roles invalid for this organization');
    }

    const targetIsOwner = target.userRoles.some((ur) => ur.role.systemRole === SystemRole.OWNER);
    const newHasOwner = roles.some((r) => r.systemRole === SystemRole.OWNER);
    if (targetIsOwner && !newHasOwner) {
      await this.assertNotLastOwner(orgId, userId);
    }

    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId } }),
      this.prisma.userRole.createMany({
        data: dto.roleIds.map((roleId) => ({ userId, roleId })),
      }),
    ]);

    const refreshed = await this.prisma.user.findFirstOrThrow({
      where: { id: userId },
      include: { userRoles: { include: { role: true } } },
    });
    return {
      userId: refreshed.id,
      email: refreshed.email,
      firstName: refreshed.firstName,
      lastName: refreshed.lastName,
      roleIds: refreshed.userRoles.map((ur) => ur.role.id),
      roleNames: refreshed.userRoles.map((ur) => ur.role.name),
      createdAt: refreshed.createdAt,
      lastLoginAt: refreshed.lastLoginAt,
    };
  }

  async removeMember(orgId: string, userId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertSameOrg(orgId, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN]);
    if (userId === actor.id) throw new BadRequestException('cannot remove self');

    const target = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: orgId, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) throw new NotFoundException('member not found');

    const isOwner = target.userRoles.some((ur) => ur.role.systemRole === SystemRole.OWNER);
    if (isOwner) await this.assertNotLastOwner(orgId, userId);

    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- INVITATIONS ----------
  async invite(
    orgId: string,
    dto: InviteMemberDto,
    actor: AuthenticatedUser,
  ): Promise<InvitationDto> {
    this.assertSameOrg(orgId, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);

    const email = dto.email.toLowerCase();
    const existingUser = await this.prisma.user.findFirst({
      where: { organizationId: orgId, email, deletedAt: null },
    });
    if (existingUser) throw new ConflictException('user already member of organization');

    const existingPending = await this.prisma.invitation.findFirst({
      where: { organizationId: orgId, email, status: InvitationStatus.PENDING },
    });
    if (existingPending) throw new ConflictException('pending invitation already exists');

    const role = await this.resolveRole(orgId, dto);

    const { token, hash } = this.tokens.generateOpaqueToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    const invitation = await this.prisma.invitation.create({
      data: {
        organizationId: orgId,
        email,
        roleId: role.id,
        invitedById: actor.id,
        tokenHash: hash,
        expiresAt,
      },
      include: { role: true, organization: true },
    });

    await this.mailer.sendInvitationEmail(email, {
      token,
      organizationName: invitation.organization.name,
      inviterEmail: actor.email,
      roleName: invitation.role.name,
    });

    return this.toInvitationDto(invitation);
  }

  async listInvitations(orgId: string, actor: AuthenticatedUser): Promise<InvitationDto[]> {
    this.assertSameOrg(orgId, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);
    const rows = await this.prisma.invitation.findMany({
      where: { organizationId: orgId },
      include: { role: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toInvitationDto(r));
  }

  async revokeInvitation(
    orgId: string,
    invitationId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    this.assertSameOrg(orgId, actor);
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);
    const inv = await this.prisma.invitation.findFirst({
      where: { id: invitationId, organizationId: orgId },
    });
    if (!inv) throw new NotFoundException('invitation not found');
    if (inv.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`cannot revoke invitation in ${inv.status} state`);
    }
    await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED, revokedAt: new Date() },
    });
  }

  async acceptInvitation(dto: AcceptInvitationDto): Promise<{ userId: string; organizationId: string }> {
    const tokenHash = this.tokens.hash(dto.token);
    const inv = await this.prisma.invitation.findUnique({
      where: { tokenHash },
      include: { role: true },
    });
    if (!inv) throw new BadRequestException('invalid invitation');
    if (inv.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`invitation ${inv.status.toLowerCase()}`);
    }
    if (inv.expiresAt < new Date()) {
      await this.prisma.invitation.update({
        where: { id: inv.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('invitation expired');
    }

    const existing = await this.prisma.user.findFirst({
      where: { organizationId: inv.organizationId, email: inv.email, deletedAt: null },
    });

    const userId = existing
      ? existing.id
      : await this.createUserFromInvitation(inv.organizationId, inv.email, dto);

    await this.prisma.$transaction([
      this.prisma.userRole.upsert({
        where: { userId_roleId: { userId, roleId: inv.roleId } },
        create: { userId, roleId: inv.roleId },
        update: {},
      }),
      this.prisma.invitation.update({
        where: { id: inv.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: new Date(),
          acceptedById: userId,
        },
      }),
    ]);

    return { userId, organizationId: inv.organizationId };
  }

  // ---------- helpers ----------
  private async createUserFromInvitation(
    organizationId: string,
    email: string,
    dto: AcceptInvitationDto,
  ): Promise<string> {
    if (!dto.password) {
      throw new BadRequestException('password required for new account');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        organizationId,
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        emailVerifiedAt: new Date(),
      },
    });
    return user.id;
  }

  private async resolveRole(orgId: string, dto: InviteMemberDto) {
    if (dto.roleId) {
      const role = await this.prisma.role.findFirst({
        where: { id: dto.roleId, organizationId: orgId, deletedAt: null },
      });
      if (!role) throw new BadRequestException('roleId not valid for organization');
      return role;
    }
    if (dto.systemRole) {
      let role = await this.prisma.role.findFirst({
        where: { organizationId: orgId, systemRole: dto.systemRole, deletedAt: null },
      });
      if (!role) {
        role = await this.prisma.role.create({
          data: {
            organizationId: orgId,
            name: dto.systemRole.charAt(0) + dto.systemRole.slice(1).toLowerCase(),
            systemRole: dto.systemRole,
            isSystem: true,
          },
        });
      }
      return role;
    }
    throw new BadRequestException('roleId or systemRole required');
  }

  private async assertNotLastOwner(orgId: string, userId: string): Promise<void> {
    const otherOwners = await this.prisma.user.count({
      where: {
        organizationId: orgId,
        deletedAt: null,
        id: { not: userId },
        userRoles: { some: { role: { systemRole: SystemRole.OWNER } } },
      },
    });
    if (otherOwners === 0) {
      throw new BadRequestException('cannot remove last owner of organization');
    }
  }

  private assertSameOrg(orgId: string, actor: AuthenticatedUser): void {
    if (actor.organizationId !== orgId) {
      throw new ForbiddenException('cross-organization access denied');
    }
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    const has = actor.roles.some((r) => allowed.includes(r));
    if (!has) throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
  }

  private toOrgDto(org: {
    id: string;
    slug: string;
    name: string;
    billingEmail: string | null;
    settings: unknown;
    createdAt: Date;
    updatedAt: Date;
  }): OrganizationDto {
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      billingEmail: org.billingEmail,
      settings: (org.settings ?? {}) as Record<string, unknown>,
      createdAt: org.createdAt,
      updatedAt: org.updatedAt,
    };
  }

  private toInvitationDto(inv: {
    id: string;
    email: string;
    roleId: string;
    role: { name: string };
    status: InvitationStatus;
    expiresAt: Date;
    createdAt: Date;
    invitedById: string;
  }): InvitationDto {
    return {
      id: inv.id,
      email: inv.email,
      roleId: inv.roleId,
      roleName: inv.role.name,
      status: inv.status,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
      invitedById: inv.invitedById,
    };
  }
}
