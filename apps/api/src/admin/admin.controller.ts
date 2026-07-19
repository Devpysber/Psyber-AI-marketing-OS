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
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AdminService } from './admin.service';
import { AdminListQueryDto, AdminRangeQueryDto, UpdateUserDto } from './dto/admin-query.dto';
import {
  CreateFeatureFlagDto,
  FlagAssignmentDto,
  UpdateFeatureFlagDto,
} from './dto/feature-flag.dto';
import {
  AdminAiUsageRowDto,
  AdminOrganizationDto,
  AdminUserDto,
  AuditLogRowDto,
  BillingOverviewDto,
  FeatureFlagDto,
  FlagAssignmentRowDto,
  QueueStatsDto,
} from './dto/response.dto';
import { FeatureFlagsService } from './feature-flags.service';
import { QueueMonitorService } from './queue-monitor.service';
import { SuperAdminGuard } from './super-admin.guard';
import { SuperAdminOnly } from './super-admin.decorator';

@ApiBearerAuth()
@ApiTags('admin')
@UseGuards(SuperAdminGuard)
@SuperAdminOnly()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly queues: QueueMonitorService,
    private readonly flags: FeatureFlagsService,
  ) {}

  // ---------- USERS ----------
  @Get('users')
  @ApiOperation({ summary: 'List users across all organizations' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiResponse({ status: 200, type: [AdminUserDto] })
  listUsers(@Query() query: AdminListQueryDto) {
    return this.admin.listUsers(query);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Toggle super admin or suspend user' })
  @ApiResponse({ status: 200, type: AdminUserDto })
  updateUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admin.updateUser(id, dto, actor.id);
  }

  // ---------- ORGS ----------
  @Get('organizations')
  @ApiOperation({ summary: 'List organizations with subscription + counts' })
  @ApiResponse({ status: 200, type: [AdminOrganizationDto] })
  listOrgs(@Query() query: AdminListQueryDto) {
    return this.admin.listOrganizations(query);
  }

  @Delete('organizations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete organization' })
  softDeleteOrg(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.admin.softDeleteOrg(id);
  }

  @Post('organizations/:id/restore')
  @ApiOperation({ summary: 'Restore soft-deleted organization' })
  restoreOrg(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.admin.restoreOrg(id);
  }

  // ---------- AI USAGE ----------
  @Get('ai-usage')
  @ApiOperation({ summary: 'Cross-org AI usage rollup (tokens + cost)' })
  @ApiResponse({ status: 200, type: [AdminAiUsageRowDto] })
  aiUsage(@Query() query: AdminRangeQueryDto) {
    return this.admin.aiUsage(query);
  }

  // ---------- QUEUES ----------
  @Get('queues')
  @ApiOperation({ summary: 'BullMQ queue stats' })
  @ApiResponse({ status: 200, type: [QueueStatsDto] })
  queueStats(): Promise<QueueStatsDto[]> {
    return this.queues.listStats();
  }

  @Get('queues/:name/failed')
  @ApiOperation({ summary: 'List recent failed jobs for queue' })
  failedJobs(@Param('name') name: string) {
    return this.queues.failedJobs(name);
  }

  @Post('queues/:name/jobs/:jobId/retry')
  @ApiOperation({ summary: 'Retry failed job' })
  retryJob(@Param('name') name: string, @Param('jobId') jobId: string) {
    return this.queues.retryJob(name, jobId);
  }

  @Delete('queues/:name/jobs/:jobId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove job from queue' })
  removeJob(@Param('name') name: string, @Param('jobId') jobId: string) {
    return this.queues.removeJob(name, jobId);
  }

  @Post('queues/:name/pause')
  pause(@Param('name') name: string) {
    return this.queues.pause(name);
  }

  @Post('queues/:name/resume')
  resume(@Param('name') name: string) {
    return this.queues.resume(name);
  }

  // ---------- BILLING ----------
  @Get('billing/overview')
  @ApiOperation({ summary: 'Platform billing overview (MRR/ARR/tier breakdown)' })
  @ApiResponse({ status: 200, type: BillingOverviewDto })
  billing(): Promise<BillingOverviewDto> {
    return this.admin.billingOverview();
  }

  // ---------- AUDIT LOGS ----------
  @Get('audit-logs')
  @ApiOperation({ summary: 'Cross-org audit log feed' })
  @ApiResponse({ status: 200, type: [AuditLogRowDto] })
  auditLogs(@Query() query: AdminRangeQueryDto) {
    return this.admin.auditLogs(query);
  }

  // ---------- FEATURE FLAGS ----------
  @Get('feature-flags')
  @ApiOperation({ summary: 'List all feature flags' })
  @ApiResponse({ status: 200, type: [FeatureFlagDto] })
  listFlags() {
    return this.flags.list();
  }

  @Post('feature-flags')
  @ApiOperation({ summary: 'Create feature flag' })
  @ApiResponse({ status: 201, type: FeatureFlagDto })
  createFlag(@Body() dto: CreateFeatureFlagDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.flags.create(dto, actor);
  }

  @Patch('feature-flags/:key')
  @ApiOperation({ summary: 'Update flag global state + rollout' })
  updateFlag(@Param('key') key: string, @Body() dto: UpdateFeatureFlagDto) {
    return this.flags.update(key, dto);
  }

  @Delete('feature-flags/:key')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete flag' })
  removeFlag(@Param('key') key: string) {
    return this.flags.remove(key);
  }

  @Get('feature-flags/:key/assignments')
  @ApiOperation({ summary: 'List per-org assignments for flag' })
  @ApiResponse({ status: 200, type: [FlagAssignmentRowDto] })
  listAssignments(@Param('key') key: string) {
    return this.flags.listAssignments(key);
  }

  @Post('feature-flags/:key/assignments')
  @ApiOperation({ summary: 'Set per-org override' })
  upsertAssignment(
    @Param('key') key: string,
    @Body() dto: FlagAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.flags.setAssignment(key, dto, actor);
  }

  @Delete('feature-flags/:key/assignments/:organizationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Clear per-org override (revert to global)' })
  removeAssignment(
    @Param('key') key: string,
    @Param('organizationId', new ParseUUIDPipe()) organizationId: string,
  ) {
    return this.flags.removeAssignment(key, organizationId);
  }
}
