import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';

/** Faux stockage S3 : range les fichiers en mémoire, vérifie leur empreinte. `POST /down` et `POST /up` simulent une panne et le retour ; `GET /keys` liste les fichiers. */
export function fakeS3(port: number): Promise<Server> {
  const files = new Map<string, Buffer>();
  let down = false;
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (d: Buffer) => chunks.push(d));
    req.on('end', () => {
      const url = req.url ?? '';
      const send = (status: number, body: string | Buffer = '') => res.writeHead(status).end(body);
      if (url === '/keys') return send(200, JSON.stringify([...files.keys()]));
      if (url === '/down' || url === '/up') { down = url === '/down'; return send(200); }
      if (down) return send(503, '<Error><Code>SlowDown</Code></Error>');
      if (!req.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=s3_test/')) return send(403, '<Error><Code>AccessDenied</Code></Error>');
      if (req.method === 'PUT') {
        const body = Buffer.concat(chunks);
        if (createHash('sha256').update(body).digest('hex') !== req.headers['x-amz-content-sha256']) return send(400, '<Error><Code>BadDigest</Code></Error>');
        files.set(url, body);
        return send(200);
      }
      const file = files.get(url);
      return file ? send(200, file) : send(404, '<Error><Code>NoSuchKey</Code></Error>');
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
