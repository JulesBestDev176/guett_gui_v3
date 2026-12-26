import { createServer, type Server } from 'node:http';

/** Faux service vocal : écoute le wolof et le français, répète la langue reçue, parle wolof. « panne » simule une erreur du modèle. */
export function fakeVoice(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      if (req.url === '/health') return send(200, { listens: ['fr', 'wo'], speaks: ['wo'], models: 'interne' });
      const body = JSON.parse(raw || '{}');
      if (req.url === '/transcriptions') return send(200, { text: `entendu en ${body.language}` });
      if (body.text === 'panne') return send(500, { detail: 'trace interne' });
      return send(200, { audio: 'UklGRg==' });
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
