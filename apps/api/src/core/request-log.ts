import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';

/** Identifiant de la demande, le même dans les journaux, la réponse et le journal d'audit. */
export function requestId(req: Pick<IncomingMessage, 'headers'>): string {
  const given = req.headers['x-request-id'];
  const id = (typeof given === 'string' && given ? given : randomUUID()).slice(0, 64);
  req.headers['x-request-id'] = id;
  return id;
}

/**
 * Ce que les journaux gardent d'une demande (C-A-12) : ni en-têtes, qui portent des jetons d'accès, ni recherche,
 * ni adresse du visiteur, ni jeton d'invitation placé dans le chemin.
 */
export function requestLog(req: { id: unknown; method: string; url: string; headers: IncomingHttpHeaders }) {
  const path = (req.url.split('?')[0] ?? '').replace(/(\/invitations\/)[^/]{20,}/, '$1…');
  return { id: req.id, method: req.method, path, userAgent: req.headers['user-agent']?.slice(0, 200) };
}

export const responseLog = (res: { statusCode: number }) => ({ statusCode: res.statusCode });
