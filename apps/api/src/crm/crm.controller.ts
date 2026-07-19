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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { LeadStatus, SystemRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CrmService } from './crm.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { CreateNoteDto, UpdateNoteDto } from './dto/note.dto';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto';
import { MoveStageDto } from './dto/move-stage.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';
import {
  LeadDto,
  LeadNoteDto,
  LeadTaskDto,
  PipelineDto,
} from './dto/response.dto';

@ApiBearerAuth()
@ApiTags('crm')
@Controller('brands/:brandId')
export class CrmController {
  constructor(private readonly service: CrmService) {}

  // ---------- PIPELINE ----------
  @Get('pipeline')
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Get pipeline (auto-seeds default stages on first call)' })
  @ApiResponse({ status: 200, type: PipelineDto })
  pipeline(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PipelineDto> {
    return this.service.ensurePipeline(brandId, actor);
  }

  // ---------- LEADS ----------
  @Post('leads')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create lead' })
  @ApiResponse({ status: 201, type: LeadDto })
  create(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateLeadDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    return this.service.createLead(brandId, dto, actor);
  }

  @Get('leads')
  @ApiQuery({ name: 'status', required: false, enum: LeadStatus })
  @ApiQuery({ name: 'stageId', required: false, type: String })
  @ApiQuery({ name: 'assignedToId', required: false, type: String })
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiOperation({ summary: 'List leads' })
  @ApiResponse({ status: 200, type: [LeadDto] })
  list(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('status') status?: LeadStatus,
    @Query('stageId') stageId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('q') q?: string,
    @Query('take') take?: string,
  ): Promise<LeadDto[]> {
    return this.service.listLeads(brandId, actor, {
      status,
      stageId,
      assignedToId,
      q,
      take: take ? Number(take) : undefined,
    });
  }

  @Get('leads/:leadId')
  @ApiOperation({ summary: 'Get lead by id' })
  @ApiResponse({ status: 200, type: LeadDto })
  findOne(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    return this.service.findLead(brandId, leadId, actor);
  }

  @Patch('leads/:leadId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update lead fields (not stage — use /stage)' })
  update(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Body() dto: UpdateLeadDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    return this.service.updateLead(brandId, leadId, dto, actor);
  }

  @Patch('leads/:leadId/stage')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Move lead to a pipeline stage (and sync status)' })
  moveStage(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Body() dto: MoveStageDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadDto> {
    return this.service.moveStage(brandId, leadId, dto, actor);
  }

  @Delete('leads/:leadId')
  @Roles(SystemRole.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete lead' })
  remove(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.deleteLead(brandId, leadId, actor);
  }

  // ---------- NOTES ----------
  @Get('leads/:leadId/notes')
  @ApiOperation({ summary: 'List notes for lead' })
  @ApiResponse({ status: 200, type: [LeadNoteDto] })
  listNotes(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadNoteDto[]> {
    return this.service.listNotes(brandId, leadId, actor);
  }

  @Post('leads/:leadId/notes')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Add note to lead' })
  @ApiResponse({ status: 201, type: LeadNoteDto })
  addNote(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Body() dto: CreateNoteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadNoteDto> {
    return this.service.addNote(brandId, leadId, dto, actor);
  }

  @Patch('leads/:leadId/notes/:noteId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Edit note' })
  updateNote(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Param('noteId', new ParseUUIDPipe()) noteId: string,
    @Body() dto: UpdateNoteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadNoteDto> {
    return this.service.updateNote(brandId, leadId, noteId, dto, actor);
  }

  @Delete('leads/:leadId/notes/:noteId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete note' })
  removeNote(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Param('noteId', new ParseUUIDPipe()) noteId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.deleteNote(brandId, leadId, noteId, actor);
  }

  // ---------- TASKS ----------
  @Get('leads/:leadId/tasks')
  @ApiOperation({ summary: 'List tasks for lead' })
  @ApiResponse({ status: 200, type: [LeadTaskDto] })
  listTasks(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadTaskDto[]> {
    return this.service.listTasks(brandId, leadId, actor);
  }

  @Post('leads/:leadId/tasks')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create task on lead' })
  @ApiResponse({ status: 201, type: LeadTaskDto })
  addTask(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Body() dto: CreateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadTaskDto> {
    return this.service.addTask(brandId, leadId, dto, actor);
  }

  @Patch('leads/:leadId/tasks/:taskId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update task' })
  updateTask(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeadTaskDto> {
    return this.service.updateTask(brandId, leadId, taskId, dto, actor);
  }

  @Delete('leads/:leadId/tasks/:taskId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete task' })
  removeTask(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('leadId', new ParseUUIDPipe()) leadId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.deleteTask(brandId, leadId, taskId, actor);
  }
}
