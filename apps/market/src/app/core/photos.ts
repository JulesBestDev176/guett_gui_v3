const MAX_SIDE = 1280;
const MAX_BASE64 = 880_000;

/** Réduit la photo choisie avant l'envoi ; `null` si le navigateur ne sait pas l'ouvrir. */
export async function shrinkPhoto(file: File): Promise<{ mime: 'image/jpeg'; data: string } | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    for (let side = MAX_SIDE, quality = 0.82; side >= 400; side *= 0.8, quality -= 0.06) {
      const k = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * k));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      if (data.length > 16 && data.length <= MAX_BASE64) return { mime: 'image/jpeg', data };
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
