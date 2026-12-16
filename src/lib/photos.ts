import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { resolvePrivatePath } from "@/lib/private-path";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function getPhotosDir(): string {
  return resolvePrivatePath(process.env.PHOTOS_PATH, "data/photos");
}

export async function saveProcessedMemberPhoto(params: {
  memberId: number;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ ok: true; relativeFileName: string } | { ok: false; error: string }> {
  if (!ALLOWED_PHOTO_MIMES.has(params.mimeType)) {
    return { ok: false, error: "Only JPEG, PNG, or WebP images are supported." };
  }
  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_PHOTO_BYTES) {
    return { ok: false, error: "Photo must be non-empty and 5 MB or smaller." };
  }

  try {
    const dir = getPhotosDir();
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.chmod(dir, 0o700);

    const fileName = `member-${params.memberId}-${crypto.randomUUID()}.jpg`;
    const fullPath = path.join(dir, fileName);

    await sharp(params.buffer)
      .rotate() // Apply orientation before stripping EXIF
      .resize(600, 600, {
        fit: "cover",
        position: "centre",
      })
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(fullPath);
    await fs.chmod(fullPath, 0o600);

    return { ok: true, relativeFileName: fileName };
  } catch {
    return { ok: false, error: "Could not process image file. Try another photo." };
  }
}

export async function deleteMemberPhotoFile(photoPath: string | null | undefined): Promise<void> {
  if (!photoPath) return;
  const baseName = path.basename(photoPath);
  const fullPath = path.join(getPhotosDir(), baseName);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore if already removed
  }
}

export async function readMemberPhotoBuffer(photoPath: string): Promise<Buffer | null> {
  const baseName = path.basename(photoPath);
  const fullPath = path.join(getPhotosDir(), baseName);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}
