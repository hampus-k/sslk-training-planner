import type { Rect } from './shapes';

const MAX_SIDE = 1600;
const MAX_BYTES = 600 * 1024;

export interface Picture {
  /** JPEG som data-URL */
  src: string;
  /** Höjd när bredden är 1000 */
  height: number;
}

export function toCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(source, 0, 0, width, height);
  return canvas;
}

/** Läser in en bild från telefonen, rätt vänd. */
export async function readPicture(file: File): Promise<HTMLCanvasElement> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const canvas = toCanvas(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return canvas;
  } catch {
    throw new Error('Det gick inte att öppna bilden. Prova en JPEG eller PNG.');
  }
}

/** Beskär och förminskar. Den nya JPEG-filen innehåller inga uppgifter om plats eller telefon. */
export function exportPicture(source: HTMLCanvasElement, crop: Rect): Picture {
  const w = crop.w * source.width;
  const h = crop.h * source.height;
  let side = Math.min(MAX_SIDE, Math.max(w, h));
  for (;;) {
    const scale = side / Math.max(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, crop.x * source.width, crop.y * source.height, w, h, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.75, 0.65]) {
      const src = canvas.toDataURL('image/jpeg', quality);
      if (src.length * 0.75 <= MAX_BYTES) return { src, height: Math.round((canvas.height / canvas.width) * 1000) };
    }
    side *= 0.8;
  }
}

export async function toDataUrl(url: string): Promise<string> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Bilden kunde inte hämtas');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Bilden kunde inte läsas'));
    reader.readAsDataURL(blob);
  });
}
