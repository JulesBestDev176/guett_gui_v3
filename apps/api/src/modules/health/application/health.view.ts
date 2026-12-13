import { Injectable } from '@nestjs/common';
import type { HealthEpisode, Treatment, Vaccination } from '@guettgui/contracts';
import { toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { HealthEpisode as EpisodeRow, Treatment as TreatmentRow, Vaccination as VaccinationRow } from '../../../generated/prisma/client';

/** Lignes Prisma → DTO (même forme que le mode démo, views.ts#episode et #vaccination). */
@Injectable()
export class HealthView {
  constructor(private readonly meta: MetaService) {}

  episode(e: EpisodeRow, x: { label: string; deaths: number; severeSymptoms: string[]; treatments: TreatmentRow[] }): HealthEpisode {
    const symptoms = Array.isArray(e.symptoms) ? (e.symptoms as string[]) : [];
    return {
      id: e.id,
      target: { kind: e.targetKind, ref: e.targetRef, label: x.label },
      startedOn: toLocal(e.startedOn),
      endedOn: toLocal(e.endedOn),
      status: e.endedOn ? 'CLOSED' : 'ONGOING',
      symptoms,
      suspicion: e.suspicion,
      diagnosis: e.diagnosis,
      deaths: x.deaths,
      severe: x.severeSymptoms.some((s) => symptoms.includes(s)),
      treatments: x.treatments.map((t) => this.treatment(t)),
      meta: this.meta.meta(e),
    };
  }

  treatment(t: TreatmentRow): Treatment {
    return {
      id: t.id,
      date: toLocal(t.date),
      productName: t.productName,
      dose: t.dose,
      adviceSource: t.adviceSource,
      durationDays: t.durationDays,
      withdrawalDays: t.withdrawalDays,
      by: this.meta.actor(t.createdBy),
    };
  }

  vaccination(v: VaccinationRow, lotCode: string): Vaccination {
    return { id: v.id, lotId: v.lotId, lotCode, vaccine: v.vaccine, dueOn: toLocal(v.dueOn), doneOn: toLocal(v.doneOn), doneBy: v.doneBy ? this.meta.actor(v.doneBy) : null, meta: this.meta.meta(v) };
  }
}
