import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AIController } from './ai.controller';
import { AIProviderRegistry } from './ai-provider.registry';
import { AIService } from './ai.service';
import { AnthropicProvider } from './providers/anthropic.provider';
import { GoogleProvider } from './providers/google.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AI_PROVIDERS } from './types/ai-provider';

@Module({
  imports: [AuthModule],
  controllers: [AIController],
  providers: [
    OpenAIProvider,
    AnthropicProvider,
    GoogleProvider,
    {
      provide: AI_PROVIDERS,
      inject: [OpenAIProvider, AnthropicProvider, GoogleProvider],
      useFactory: (openai: OpenAIProvider, anthropic: AnthropicProvider, google: GoogleProvider) => [
        openai,
        anthropic,
        google,
      ],
    },
    AIProviderRegistry,
    AIService,
  ],
  exports: [AIService, AIProviderRegistry],
})
export class AIModule {}
