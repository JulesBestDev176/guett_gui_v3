import { createServer, type Server } from 'node:net';

/** Fichier d'essai reconnu par tous les antivirus, sans danger ; coupé en deux pour ne pas alerter celui du poste. */
export const EICAR = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD', '-ANTIVIRUS-TEST-FILE!$H+H*'].join('');
/** Fait répondre une panne au faux antivirus. */
export const SCAN_FAILS = 'antivirus-en-panne';

/** Faux clamd : lit un `INSTREAM` d'un ou plusieurs morceaux et cherche le texte d'essai n'importe où dans le fichier. */
export function fakeClamav(port: number): Promise<Server> {
  const COMMAND = 'zINSTREAM\0';
  const server = createServer((socket) => {
    let got = Buffer.alloc(0);
    socket.on('error', () => socket.destroy());
    socket.on('data', (d: Buffer) => {
      got = Buffer.concat([got, d]);
      if (got.length < COMMAND.length) return;
      if (got.subarray(0, COMMAND.length).toString('latin1') !== COMMAND) return void socket.end('UNKNOWN COMMAND\0');
      const parts: Buffer[] = [];
      for (let at = COMMAND.length; at + 4 <= got.length; ) {
        const size = got.readUInt32BE(at);
        if (size === 0) {
          const file = Buffer.concat(parts);
          return void socket.end(file.includes(SCAN_FAILS) ? 'INSTREAM size limit exceeded. ERROR\0' : file.includes(EICAR) ? 'stream: Eicar-Test-Signature FOUND\0' : 'stream: OK\0');
        }
        if (at + 4 + size > got.length) return;
        parts.push(got.subarray(at + 4, at + 4 + size));
        at += 4 + size;
      }
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
