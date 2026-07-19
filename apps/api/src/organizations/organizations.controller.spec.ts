import { Test } from '@nestjs/testing';
import { SystemRole } from '@prisma/client';
import {
  InvitationsPublicController,
  OrganizationsController,
} from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG_ID = '00000000-0000-0000-0000-000000000001';
const USER_ID = '00000000-0000-0000-0000-0000000000aa';
const TARGET_ID = '00000000-0000-0000-0000-0000000000bb';
const ROLE_ID = '00000000-0000-0000-0000-0000000000cc';
const INV_ID = '00000000-0000-0000-0000-0000000000dd';

const me: AuthenticatedUser = {
  id: USER_ID,
  organizationId: ORG_ID,
  email: 'me@x.com',
  roles: [SystemRole.OWNER],
  permissions: [],
};

const mockSvc: Record<keyof OrganizationsService, jest.Mock> = {
  create: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  listMembers: jest.fn(),
  updateMemberRoles: jest.fn(),
  removeMember: jest.fn(),
  invite: jest.fn(),
  listInvitations: jest.fn(),
  revokeInvitation: jest.fn(),
  acceptInvitation: jest.fn(),
} as never;

describe('OrganizationsController', () => {
  let controller: OrganizationsController;
  let pub: InvitationsPublicController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      controllers: [OrganizationsController, InvitationsPublicController],
      providers: [{ provide: OrganizationsService, useValue: mockSvc }],
    }).compile();
    controller = mod.get(OrganizationsController);
    pub = mod.get(InvitationsPublicController);
  });

  it('create forwards body + actor', async () => {
    mockSvc.create.mockResolvedValue({ id: 'o1' });
    await controller.create({ slug: 'acme', name: 'Acme' } as never, me);
    expect(mockSvc.create).toHaveBeenCalledWith({ slug: 'acme', name: 'Acme' }, me);
  });

  it('findOne forwards id + actor', async () => {
    await controller.findOne(ORG_ID, me);
    expect(mockSvc.findById).toHaveBeenCalledWith(ORG_ID, me);
  });

  it('update forwards id + body + actor', async () => {
    await controller.update(ORG_ID, { name: 'New' } as never, me);
    expect(mockSvc.update).toHaveBeenCalledWith(ORG_ID, { name: 'New' }, me);
  });

  it('remove forwards', async () => {
    await controller.remove(ORG_ID, me);
    expect(mockSvc.softDelete).toHaveBeenCalledWith(ORG_ID, me);
  });

  it('listMembers forwards', async () => {
    mockSvc.listMembers.mockResolvedValue([]);
    await controller.listMembers(ORG_ID, me);
    expect(mockSvc.listMembers).toHaveBeenCalledWith(ORG_ID, me);
  });

  it('updateMemberRoles forwards', async () => {
    await controller.updateMemberRoles(ORG_ID, TARGET_ID, { roleIds: [ROLE_ID] } as never, me);
    expect(mockSvc.updateMemberRoles).toHaveBeenCalledWith(
      ORG_ID,
      TARGET_ID,
      { roleIds: [ROLE_ID] },
      me,
    );
  });

  it('removeMember forwards', async () => {
    await controller.removeMember(ORG_ID, TARGET_ID, me);
    expect(mockSvc.removeMember).toHaveBeenCalledWith(ORG_ID, TARGET_ID, me);
  });

  it('invite forwards', async () => {
    await controller.invite(
      ORG_ID,
      { email: 'x@x.com', systemRole: SystemRole.EDITOR } as never,
      me,
    );
    expect(mockSvc.invite).toHaveBeenCalled();
  });

  it('listInvitations forwards', async () => {
    mockSvc.listInvitations.mockResolvedValue([]);
    await controller.listInvitations(ORG_ID, me);
    expect(mockSvc.listInvitations).toHaveBeenCalledWith(ORG_ID, me);
  });

  it('revokeInvitation forwards', async () => {
    await controller.revokeInvitation(ORG_ID, INV_ID, me);
    expect(mockSvc.revokeInvitation).toHaveBeenCalledWith(ORG_ID, INV_ID, me);
  });

  it('public accept forwards body', async () => {
    mockSvc.acceptInvitation.mockResolvedValue({ userId: USER_ID, organizationId: ORG_ID });
    const out = await pub.accept({ token: 't'.repeat(40) } as never);
    expect(out).toEqual({ userId: USER_ID, organizationId: ORG_ID });
  });
});
