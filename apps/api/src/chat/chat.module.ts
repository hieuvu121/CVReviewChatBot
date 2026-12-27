import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module.js';
import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [AiModule, RateLimitModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
