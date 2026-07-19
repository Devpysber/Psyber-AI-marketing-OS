import { Module } from '@nestjs/common';
import { AIModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { BrandContextLoader } from './brand-context.loader';
import { ContentComposer } from './content-composer';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';

@Module({
  imports: [AuthModule, AIModule],
  controllers: [ContentController],
  providers: [ContentService, ContentComposer, BrandContextLoader],
  exports: [ContentService],
})
export class ContentModule {}
