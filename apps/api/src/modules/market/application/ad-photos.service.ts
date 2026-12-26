import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { loadConfig } from '../../../config';
import { DomainError, notFound, unprocessable } from '../../../core/errors';
import { FileStorage } from '../../../core/file-storage';
import { PHOTO_MIME, rewritePhoto, shrinkPhoto } from '../../../core/photo';
import { PrismaService } from '../../../core/prisma.service';
import { VirusScanner } from '../../../core/virus-scanner';

const POLL_MS = 60_000;
const BATCH = 20;
/** Petites versions gardées en mémoire : une vingtaine de Ko chacune. */
const SMALL_KEPT = 400;

interface StoredPhoto {
  mime: string;
  data: Uint8Array;
}

interface NewPhoto {
  phone: string;
  /** Fichier reçu, tel quel. */
  data: Buffer<ArrayBuffer>;
  createdAt: Date;
}

/**
 * Photos des annonces (R-PA-14, R-PA-16). Une photo reçue est analysée, réécrite, puis d'abord écrite dans la base, puis déplacée vers le stockage :
 * s'il ne répond pas, rien n'est perdu et le déplacement est repris. Les anciennes photos suivent le même chemin.
 */
@Injectable()
export class AdPhotosService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('AdPhotos');
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private readonly small = new Map<string, Promise<StoredPhoto>>();

  constructor(private readonly prisma: PrismaService, private readonly storage: FileStorage, private readonly scanner: VirusScanner) {}

  onModuleInit(): void {
    if (!this.storage.enabled) return;
    void this.moveWaiting();
    this.timer = setInterval(() => void this.moveWaiting(), loadConfig().NODE_ENV === 'test' ? 300 : POLL_MS);
  }
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async add({ data: received, ...from }: NewPhoto): Promise<{ id: string }> {
    await this.refuseVirus(received);
    const data = await rewritePhoto(received).catch(() => unprocessable('VALIDATION_FAILED', 'Cette image ne s’ouvre pas : essayez en JPEG ou PNG'));
    const photo = { ...from, mime: PHOTO_MIME, data };
    const { id } = await this.prisma.adPhoto.create({ data: photo, select: { id: true } });
    if (this.storage.enabled) await this.move({ id, ...photo }).catch((e: unknown) => this.warn(e));
    return { id };
  }

  /** Antivirus en panne : la photo n'est pas gardée, la personne réessaie. */
  private async refuseVirus(data: Uint8Array): Promise<void> {
    if (!this.scanner.enabled) return;
    const virus = await this.scanner.scan(data).catch((e: unknown) => {
      this.log.error(`Photo refusée, analyse impossible : ${e instanceof Error ? e.message : 'erreur'}`);
      throw new DomainError(503, 'SERVICE_UNAVAILABLE', 'La photo n’a pas pu être vérifiée : réessayez dans un instant');
    });
    if (!virus) return;
    this.log.warn(`Photo refusée, virus trouvé : ${virus}`);
    unprocessable('VALIDATION_FAILED', 'Cette photo contient un virus : nous ne l’avons pas gardée');
  }

  /** Version légère pour les listes, faite une fois puis gardée en mémoire tant qu'elle sert. */
  readSmall(id: string): Promise<StoredPhoto> {
    const photo = this.small.get(id) ?? this.shrink(id);
    this.small.delete(id);
    this.small.set(id, photo);
    if (this.small.size > SMALL_KEPT) for (const oldest of this.small.keys()) { this.small.delete(oldest); break; }
    // Un échec n'est pas gardé : la demande suivante réessaie.
    photo.catch(() => this.small.get(id) === photo && this.small.delete(id));
    return photo;
  }

  private async shrink(id: string): Promise<StoredPhoto> {
    const photo = await this.read(id);
    // Une photo d'avant la réécriture peut ne pas s'ouvrir : elle part telle quelle.
    return shrinkPhoto(photo.data).then((data) => ({ mime: PHOTO_MIME, data }), () => photo);
  }

  async read(id: string): Promise<StoredPhoto> {
    const { mime, data, storageKey } = (await this.prisma.adPhoto.findUnique({ where: { id }, select: { mime: true, data: true, storageKey: true } })) ?? notFound('Photo');
    if (data) return { mime, data };
    try {
      return { mime, data: await this.storage.get(storageKey ?? '') };
    } catch (e) {
      this.warn(e);
      throw new DomainError(503, 'SERVICE_UNAVAILABLE', 'La photo ne s’affiche pas pour le moment : réessayez');
    }
  }

  /** La base ne lâche la photo qu'une fois relue à l'identique dans le stockage. */
  private async move({ id, mime, data }: { id: string; mime: string; data: Uint8Array }): Promise<void> {
    const storageKey = `ad-photos/${id}`;
    await this.storage.put(storageKey, data, mime);
    if (!(await this.storage.get(storageKey)).equals(data)) throw new Error('Photo relue différente');
    await this.prisma.adPhoto.updateMany({ where: { id, storageKey: null }, data: { storageKey, data: null } });
  }

  private async moveWaiting(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const rows = await this.prisma.adPhoto.findMany({ where: { storageKey: null }, select: { id: true, mime: true, data: true }, orderBy: { id: 'asc' }, take: BATCH });
        for (const { data, ...photo } of rows) if (data) await this.move({ ...photo, data });
        if (rows.length < BATCH) return;
      }
    } catch (e) {
      this.warn(e);
    } finally {
      this.running = false;
    }
  }

  private warn(e: unknown): void {
    this.log.warn(`Photo gardée dans la base ou illisible : ${e instanceof Error ? e.message : 'erreur'}`);
  }
}
