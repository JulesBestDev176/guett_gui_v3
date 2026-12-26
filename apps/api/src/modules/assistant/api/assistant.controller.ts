import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { type SpeechInput, speechInput, type TranscriptionInput, transcriptionInput } from '@guettgui/contracts';
import { Stateless } from '../../../core/idempotency.interceptor';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { VoiceService } from '../infrastructure/voice.service';

/** Oreille et voix de l'assistant. Tout rôle peut parler à l'assistant ; ses actions passent par les routes métier et leurs droits. */
@Controller('assistant')
export class AssistantController {
  constructor(private readonly voice: VoiceService) {}

  @CheckPolicies('read', 'Report')
  @Get('voice')
  status() {
    return this.voice.status();
  }

  @CheckPolicies('read', 'Report')
  @Stateless()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('transcriptions')
  transcribe(@Body(new ZodPipe(transcriptionInput)) input: TranscriptionInput) {
    return this.voice.transcribe(input);
  }

  @CheckPolicies('read', 'Report')
  @Stateless()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(200)
  @Post('speech')
  speak(@Body(new ZodPipe(speechInput)) input: SpeechInput) {
    return this.voice.speak(input);
  }
}
