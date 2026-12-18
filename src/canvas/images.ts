import type { El, Pt } from '@/types';
import { useStore } from '@/store';
import { makeImage } from '@/lib/factory';

/** Shared pointer position so paste/insert can land under the cursor. */
export const pointerState = { world: { x: 0, y: 0 } as Pt, inside: false };

function readAsDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read image'));
    img.src = src;
  });
}

const MAX_SIDE = 1800;

/** Read image files, downscale very large ones (keeps the local database small) and insert them. */
export async function insertImageFiles(files: Iterable<File>, at?: Pt): Promise<void> {
  const els: El[] = [];
  let offset = 0;
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    try {
      let src = await readAsDataURL(file);
      const img = await loadImage(src);
      let w = img.naturalWidth || 320, h = img.naturalHeight || 240;
      if (file.type !== 'image/svg+xml' && file.type !== 'image/gif' && Math.max(w, h) > MAX_SIDE) {
        const k = MAX_SIDE / Math.max(w, h);
        const c = document.createElement('canvas');
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        src = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
        w = c.width;
        h = c.height;
      }
      const k = Math.min(1, 480 / w, 420 / h);
      els.push(makeImage(src, offset, offset, Math.round(w * k), Math.round(h * k)));
      offset += 24;
    } catch {
      /* skip unreadable files */
    }
  }
  if (!els.length) return;
  const s = useStore.getState();
  s.insertElements(els, at);
  s.setTool('select');
}

/** Open a file picker and insert the chosen images at the centre of the view. */
export function pickImages(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.style.display = 'none';
  input.onchange = () => {
    if (input.files?.length) void insertImageFiles(Array.from(input.files));
    input.remove();
  };
  document.body.appendChild(input);
  input.click();
}
