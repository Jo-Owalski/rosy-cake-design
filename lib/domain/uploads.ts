export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES = 6;

/** Check declared MIME and magic bytes; never trust the file name. */
export function sniffImage(bytes: Uint8Array): (typeof ALLOWED_IMAGE_TYPES)[number] | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp";
  const brand = String.fromCharCode(...b.slice(4, 12));
  if (brand.startsWith("ftypheic") || brand.startsWith("ftypheix") || brand.startsWith("ftypmif1")) return "image/heic";
  return null;
}

export type UploadCheck = { ok: true; type: string } | { ok: false; reason: string };

export function checkUpload(file: { size: number; type: string }, head: Uint8Array): UploadCheck {
  if (file.size === 0) return { ok: false, reason: "Empty file." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, reason: "Each photo must be 8 MB or less." };
  const sniffed = sniffImage(head);
  if (!sniffed || !(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type) || sniffed !== file.type)
    return { ok: false, reason: "Photos must be JPEG, PNG, WebP or HEIC." };
  return { ok: true, type: sniffed };
}
