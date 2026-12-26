import { Injectable, Logger } from '@nestjs/common';
import { connect } from 'node:net';
import { loadConfig } from '../config';

/** Le rechargement des signatures, chaque jour, fait attendre l'antivirus une dizaine de secondes. */
const TIMEOUT_MS = 20_000;
const MAX_ANSWER = 4096;

/** Antivirus ClamAV, par le réseau interne (protocole `INSTREAM` de clamd). */
@Injectable()
export class VirusScanner {
  private readonly log = new Logger('VirusScanner');
  private readonly host: string | undefined;
  private readonly port: number;

  constructor() {
    const { NODE_ENV, CLAMAV_HOST, CLAMAV_PORT } = loadConfig();
    this.host = CLAMAV_HOST;
    this.port = CLAMAV_PORT;
    if (!CLAMAV_HOST && NODE_ENV === 'production') this.log.warn('Antivirus non réglé : les photos sont réécrites, sans analyse');
  }

  get enabled(): boolean {
    return !!this.host;
  }

  /** Nom du virus trouvé, ou `null`. Une panne lève une erreur : elle ne vaut jamais « rien trouvé ». */
  async scan(data: Uint8Array): Promise<string | null> {
    const answer = await this.ask(data);
    if (answer === 'stream: OK') return null;
    const virus = /^stream: (.+) FOUND$/.exec(answer)?.[1];
    if (!virus) throw new Error(`Antivirus : réponse « ${answer.slice(0, 200)} »`);
    return virus;
  }

  private ask(data: Uint8Array): Promise<string> {
    return new Promise((resolve, reject) => {
      let answer = '';
      const socket = connect({ host: this.host, port: this.port });
      const timer = setTimeout(() => socket.destroy(new Error('Antivirus : pas de réponse')), TIMEOUT_MS);
      socket.on('connect', () => {
        const size = Buffer.alloc(4);
        size.writeUInt32BE(data.byteLength);
        // Un seul morceau précédé de sa taille, puis un morceau vide pour finir.
        socket.write(Buffer.concat([Buffer.from('zINSTREAM\0'), size, data, Buffer.alloc(4)]));
      });
      socket.on('data', (d: Buffer) => {
        answer += d.toString('utf8');
        if (answer.length > MAX_ANSWER) socket.destroy(new Error('Antivirus : réponse trop longue'));
      });
      socket.on('error', reject);
      socket.on('close', () => {
        clearTimeout(timer);
        resolve(answer.replace(/\0/g, '').trim());
      });
    });
  }
}
