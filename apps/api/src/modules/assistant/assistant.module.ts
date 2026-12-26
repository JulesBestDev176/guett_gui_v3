import { Module } from '@nestjs/common';
import { AssistantController } from './api/assistant.controller';
import { VoiceService } from './infrastructure/voice.service';

/** Relais vers le service vocal (apps/voice, ADR 0013) : aucune table, aucun son ni texte conservé. */
@Module({ controllers: [AssistantController], providers: [VoiceService] })
export class AssistantModule {}
