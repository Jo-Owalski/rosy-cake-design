import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/config/env";
import { hasEnvVars } from "@/lib/utils";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Object storage behind one small interface.
 * - "private" bucket: customer reference photos and WhatsApp media. Served only to the
 *   authenticated owner (app/api/admin/media). Never public.
 * - "catalogue" bucket: product photos uploaded by the owner. Served publicly by /media/[...key].
 * Live mode uses Supabase Storage (approved stack); mock mode writes under MOCK_DATA_DIR/uploads.
 */
export type Bucket = "private" | "catalogue";

const SAFE_KEY = /^[A-Za-z0-9_-]{6,80}$/;
export const isSafeKey = (key: string) => SAFE_KEY.test(key);

function supabaseStorageEnabled() {
  return env().APP_MODE === "live" && hasEnvVars && !!process.env.SUPABASE_SECRET_KEY;
}

function localPath(bucket: Bucket, key: string) {
  if (!isSafeKey(key)) throw new Error("Invalid storage key");
  return path.join(path.resolve(/*turbopackIgnore: true*/ process.cwd(), env().MOCK_DATA_DIR, "uploads", bucket), key);
}

export async function putObject(bucket: Bucket, key: string, data: Uint8Array, contentType: string) {
  if (supabaseStorageEnabled()) {
    const { error } = await createAdminClient().storage.from(bucket).upload(key, data, { contentType, upsert: false });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
    return;
  }
  const file = localPath(bucket, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

export async function getObject(bucket: Bucket, key: string): Promise<Uint8Array | null> {
  if (!isSafeKey(key)) return null;
  if (supabaseStorageEnabled()) {
    const { data, error } = await createAdminClient().storage.from(bucket).download(key);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }
  try {
    return new Uint8Array(await readFile(localPath(bucket, key)));
  } catch {
    return null;
  }
}
