import {
  Body,
  Controller,
  Get,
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
import { AIService } from './ai.service';
import { AiGenerationDto, AvailableProviderDto } from './dto/ai-response.dto';
import { GenerateImageDto } from './dto/generate-image.dto';
import { GenerateTextDto } from './dto/generate-text.dto';
import { GenerateVideoDto } from './dto/generate-video.dto';

@ApiBearerAuth()
@ApiTags('ai')
@Controller()
export class AIController {
  constructor(private readonly service: AIService) {}

  @Get('ai/providers')
  @ApiOperation({ summary: 'List available AI providers + supported kinds' })
  @ApiResponse({ status: 200, type: [AvailableProviderDto] })
  listProviders(): AvailableProviderDto[] {
    return this.service.listProviders();
  }

  @Post('brands/:brandId/ai/text')
  @Roles(SystemRole.EDITOR)
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Generate text via selected provider + model' })
  @ApiResponse({ status: 201, type: AiGenerationDto })
  text(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: GenerateTextDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.service.generateText(brandId, dto, actor);
  }

  @Post('brands/:brandId/ai/image')
  @Roles(SystemRole.EDITOR)
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Generate image via selected provider + model' })
  @ApiResponse({ status: 201, type: AiGenerationDto })
  image(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: GenerateImageDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.service.generateImage(brandId, dto, actor);
  }

  @Post('brands/:brandId/ai/video')
  @Roles(SystemRole.EDITOR)
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Generate video via selected provider + model' })
  @ApiResponse({ status: 201, type: AiGenerationDto })
  video(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: GenerateVideoDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.service.generateVideo(brandId, dto, actor);
  }

  @Get('brands/:brandId/ai/:id')
  @ApiOperation({ summary: 'Get past generation by id' })
  @ApiResponse({ status: 200, type: AiGenerationDto })
  findOne(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.service.findOne(brandId, id, actor);
  }
}
