import type { ErrorCode, Problem } from '@guettgui/contracts';

/** Erreur métier traduite en problem+json par le filtre unique (C-A-6). */
export class DomainError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    detail?: string,
    readonly errors?: Problem['errors'],
  ) {
    super(detail ?? code);
  }
}

export function notFound(what = 'Élément'): never {
  throw new DomainError(404, 'NOT_FOUND', `${what} introuvable`);
}

export function forbidden(detail = 'Action non autorisée pour votre rôle'): never {
  throw new DomainError(403, 'FORBIDDEN', detail);
}

export function conflict(code: ErrorCode, detail: string): never {
  throw new DomainError(409, code, detail);
}

export function unprocessable(code: ErrorCode, detail: string): never {
  throw new DomainError(422, code, detail);
}
