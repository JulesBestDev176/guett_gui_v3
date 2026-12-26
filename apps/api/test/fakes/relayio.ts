import { createServer, type Server } from 'node:http';

/** Faux Relayio : garde les messages reçus, lisibles sur GET /sent. Un numéro qui finit par 0000 simule une panne. */
export function fakeRelayio(port: number): Promise<Server> {
  const sent: Array<{ to: string; text: string }> = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      if (req.method === 'GET') return send(200, sent);
      const ok = req.url === '/v1/messages/text' && req.headers['x-api-key'] === 'relayio_test' && req.headers['x-instance-id'] === 'ses_test' && !!req.headers['idempotency-key'];
      if (!ok) return send(401, {});
      const body = JSON.parse(raw) as { to: string; text: string };
      if (body.to.endsWith('0000')) return send(503, {});
      sent.push({ to: body.to, text: body.text });
      return send(202, { id: 'msg_1' });
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
