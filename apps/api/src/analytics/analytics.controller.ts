import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AnalyticsService } from './analytics.service';
import { RangeQueryDto, TimeseriesQueryDto } from './dto/query.dto';
import {
  AnalyticsKpiDto,
  ContentPerformanceRowDto,
  LeadsFunnelDto,
  RevenueDto,
  TimeseriesPointDto,
  TopEventDto,
} from './dto/response.dto';
import { TrackBatchDto, TrackEventDto } from './dto/track-event.dto';

@ApiBearerAuth()
@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly service: AnalyticsService) {}

  @Post('events')
  @Roles(SystemRole.VIEWER)
  @ApiOperation({ summary: 'Track single event' })
  @ApiResponse({ status: 201 })
  track(@Body() dto: TrackEventDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.track(dto, actor);
  }

  @Post('events/batch')
  @Roles(SystemRole.VIEWER)
  @ApiOperation({ summary: 'Track batch (≤500 events)' })
  trackBatch(@Body() dto: TrackBatchDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.trackBatch(dto, actor);
  }

  @Get('summary')
  @ApiOperation({ summary: 'KPI summary across reach/engagement/leads/conversion/revenue' })
  @ApiResponse({ status: 200, type: AnalyticsKpiDto })
  summary(@Query() query: RangeQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.summary(query, actor);
  }

  @Get('top-events')
  @ApiOperation({ summary: 'Top 10 event names by count' })
  @ApiResponse({ status: 200, type: [TopEventDto] })
  top(@Query() query: RangeQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.topEvents(query, actor);
  }

  @Get('timeseries')
  @ApiOperation({ summary: 'Bucketed timeseries (hour/day/week) for a single metric' })
  @ApiResponse({ status: 200, type: [TimeseriesPointDto] })
  timeseries(@Query() query: TimeseriesQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.timeseries(query, actor);
  }

  @Get('content-performance')
  @ApiOperation({ summary: 'Per-content KPI table (impressions, clicks, ctr, engagement)' })
  @ApiResponse({ status: 200, type: [ContentPerformanceRowDto] })
  contentPerformance(@Query() query: RangeQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.contentPerformance(query, actor);
  }

  @Get('leads-funnel')
  @ApiOperation({ summary: 'Captured → Qualified → Converted funnel' })
  @ApiResponse({ status: 200, type: LeadsFunnelDto })
  leadsFunnel(@Query() query: RangeQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.leadsFunnel(query, actor);
  }

  @Get('revenue')
  @ApiOperation({ summary: 'Revenue aggregates (gross/refunds/net/AOV)' })
  @ApiResponse({ status: 200, type: RevenueDto })
  revenue(@Query() query: RangeQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.revenue(query, actor);
  }
}
