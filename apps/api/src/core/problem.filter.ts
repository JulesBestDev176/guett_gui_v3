import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Problem } from '@guettgui/contracts';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { Context } from './context';
import { DomainError } from './errors';
import { problemText } from './problem-texts';

/** Toutes les erreurs sortent en application/problem+json, sans pile (C-A-6, OBS-3). */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Problem');

  catch(e: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const problem = this.toProblem(e);
    const body = { ...problem, detail: problem.detail && problemText(problem.detail, Context.maybe()?.language ?? 'fr') };
    res.status(body.status).type('application/problem+json').json(body);
  }

  private toProblem(e: unknown): Problem {
    if (e instanceof DomainError) {
      return { type: `https://guettgui.app/errors/${e.code}`, title: e.code, status: e.status, code: e.code, detail: e.message, errors: e.errors };
    }
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const code = status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 429 ? 'RATE_LIMITED' : 'VALIDATION_FAILED';
      const detail = status === 429 ? 'Trop de requêtes, réessayez dans un instant' : status === 404 ? 'Ressource inconnue' : status === 413 ? 'Requête trop volumineuse' : e.message;
      return { type: `https://guettgui.app/errors/${code}`, title: code, status, code, detail };
    }
    const incidentId = randomUUID().slice(0, 8);
    this.log.error({ incidentId, err: e }, 'Erreur inattendue');
    return { type: 'about:blank', title: 'INTERNAL', status: 500, code: 'VALIDATION_FAILED', detail: 'Erreur inattendue', incidentId };
  }
}
