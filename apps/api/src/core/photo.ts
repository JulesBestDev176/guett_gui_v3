import sharp from 'sharp';

const MAX_SIDE = 1280;
const QUALITY = 78;
/** Côté d'une photo dans une liste, sur un écran de téléphone fin. */
const SMALL_SIDE = 480;
/** Une petite image peut en cacher une immense : au-delà, elle n'est pas ouverte. */
const MAX_PIXELS = 25_000_000;

export const PHOTO_MIME = 'image/webp';

/**
 * Réécrit une photo à partir de ses seuls pixels (SEC-12) : plus légère, droite, sans lieu de prise de vue
 * ni contenu ajouté au fichier. Lève une erreur si l'image ne s'ouvre pas en entier.
 */
export function rewritePhoto(data: Uint8Array): Promise<Buffer<ArrayBuffer>> {
  return sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
    .autoOrient()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer() as Promise<Buffer<ArrayBuffer>>;
}

/** Version légère d'une photo déjà réécrite, pour les listes. */
export function shrinkPhoto(data: Uint8Array): Promise<Buffer<ArrayBuffer>> {
  return sharp(data, { limitInputPixels: MAX_PIXELS })
    .autoOrient()
    .resize({ width: SMALL_SIDE, height: SMALL_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer() as Promise<Buffer<ArrayBuffer>>;
}
