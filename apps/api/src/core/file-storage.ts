import { Injectable, Logger } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { loadConfig } from '../config';

const TIMEOUT_MS = 10_000;

/** Fichiers dans un stockage compatible S3 (MinIO). Le seau reste privé : seul le serveur y lit et y écrit. */
@Injectable()
export class FileStorage {
  private readonly log = new Logger('FileStorage');
  private readonly client: AwsClient | null;
  private readonly base: string;

  constructor() {
    const { NODE_ENV, S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_FORCE_PATH_STYLE } = loadConfig();
    if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
      this.client = null;
      this.base = '';
      if (NODE_ENV === 'production') this.log.warn('Stockage S3 non réglé ou incomplet : les photos restent dans la base');
      return;
    }
    this.client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION, service: 's3', retries: 1 });
    const url = new URL(S3_ENDPOINT);
    if (!S3_FORCE_PATH_STYLE) url.hostname = `${S3_BUCKET}.${url.hostname}`;
    this.base = url.href.replace(/\/+$/, '') + (S3_FORCE_PATH_STYLE ? `/${S3_BUCKET}` : '');
  }

  get enabled(): boolean {
    return !!this.client;
  }

  /** L'empreinte signée fait refuser par le serveur un fichier abîmé en route. */
  async put(key: string, data: Uint8Array, mime: string): Promise<void> {
    await this.send('PUT', key, { body: Buffer.from(data), headers: { 'Content-Type': mime, 'X-Amz-Content-Sha256': createHash('sha256').update(data).digest('hex') } });
  }

  async get(key: string): Promise<Buffer> {
    return Buffer.from(await (await this.send('GET', key)).arrayBuffer());
  }

  private async send(method: string, key: string, init: RequestInit = {}): Promise<Response> {
    if (!this.client) throw new Error('Stockage S3 non réglé');
    const res = await this.client.fetch(`${this.base}/${key}`, { ...init, method, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return res;
    // Le code S3 (`NoSuchBucket`, `AccessDenied`…) dit quoi corriger, sans rien révéler des clés.
    const code = /<Code>(\w+)<\/Code>/.exec(await res.text())?.[1] ?? '';
    throw new Error(`Stockage S3 : ${res.status} ${code}`.trim());
  }
}
