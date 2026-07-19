import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { BrandIntelligenceService } from './brand-intelligence.service';
import { AnalyzeWebsiteDto } from './dto/analyze-website.dto';
import { IntelligenceJobDto } from './dto/intelligence-job.dto';

@ApiBearerAuth()
@ApiTags('brand-intelligence')
@Controller('brands/:brandId/intelligence')
export class BrandIntelligenceController {
  constructor(private readonly service: BrandIntelligenceService) {}

  @Post()
  @Roles(SystemRole.EDITOR)
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Enqueue brand intelligence analysis from website URL' })
  @ApiResponse({ status: 201, type: IntelligenceJobDto })
  enqueue(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: AnalyzeWebsiteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto> {
    return this.service.enqueue(brandId, dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'List intelligence jobs for brand' })
  @ApiResponse({ status: 200, type: [IntelligenceJobDto] })
  list(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto[]> {
    return this.service.listForBrand(brandId, actor);
  }

  @Get(':jobId')
  @ApiOperation({ summary: 'Get intelligence job by id (includes BrandProfile when COMPLETED)' })
  @ApiResponse({ status: 200, type: IntelligenceJobDto })
  findOne(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto> {
    return this.service.findOne(brandId, jobId, actor);
  }

  @Delete(':jobId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a queued or running job' })
  @ApiResponse({ status: 200, type: IntelligenceJobDto })
  cancel(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto> {
    return this.service.cancel(brandId, jobId, actor);
  }
}
