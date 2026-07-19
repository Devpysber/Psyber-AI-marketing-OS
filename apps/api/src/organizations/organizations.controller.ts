import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import {
  InvitationDto,
  MemberDto,
  OrganizationDto,
} from './dto/organization-response.dto';
import { UpdateMemberRolesDto } from './dto/update-member-role.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { OrganizationsService } from './organizations.service';

@ApiBearerAuth()
@ApiTags('organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly service: OrganizationsService) {}

  // ---------- ORG ----------
  @Post()
  @ApiOperation({ summary: 'Create new organization (caller becomes Owner)' })
  @ApiResponse({ status: 201, type: OrganizationDto })
  create(
    @Body() dto: CreateOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationDto> {
    return this.service.create(dto, actor);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOperation({ summary: 'Get organization by id' })
  @ApiResponse({ status: 200, type: OrganizationDto })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationDto> {
    return this.service.findById(id, actor);
  }

  @Patch(':id')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Update organization (Admin+)' })
  @ApiResponse({ status: 200, type: OrganizationDto })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationDto> {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(SystemRole.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete organization (Owner only)' })
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.softDelete(id, actor);
  }

  // ---------- MEMBERS ----------
  @Get(':id/members')
  @ApiOperation({ summary: 'List organization members' })
  @ApiResponse({ status: 200, type: [MemberDto] })
  listMembers(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<MemberDto[]> {
    return this.service.listMembers(id, actor);
  }

  @Patch(':id/members/:userId/roles')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Replace roles for a member (Admin+)' })
  @ApiResponse({ status: 200, type: MemberDto })
  updateMemberRoles(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() dto: UpdateMemberRolesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<MemberDto> {
    return this.service.updateMemberRoles(id, userId, dto, actor);
  }

  @Delete(':id/members/:userId')
  @Roles(SystemRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove member (soft delete user)' })
  removeMember(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.removeMember(id, userId, actor);
  }

  // ---------- INVITATIONS ----------
  @Post(':id/invitations')
  @Roles(SystemRole.MANAGER)
  @ApiOperation({ summary: 'Invite a new team member (Manager+)' })
  @ApiResponse({ status: 201, type: InvitationDto })
  invite(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: InviteMemberDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<InvitationDto> {
    return this.service.invite(id, dto, actor);
  }

  @Get(':id/invitations')
  @Roles(SystemRole.MANAGER)
  @ApiOperation({ summary: 'List invitations for organization' })
  @ApiResponse({ status: 200, type: [InvitationDto] })
  listInvitations(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<InvitationDto[]> {
    return this.service.listInvitations(id, actor);
  }

  @Delete(':id/invitations/:invitationId')
  @Roles(SystemRole.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke pending invitation' })
  revokeInvitation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.revokeInvitation(id, invitationId, actor);
  }
}

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsPublicController {
  constructor(private readonly service: OrganizationsService) {}

  @Public()
  @Post('accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept invitation via token (public)' })
  accept(@Body() dto: AcceptInvitationDto) {
    return this.service.acceptInvitation(dto);
  }
}
