/**
 * Homepage "Product working in real time" video — single 'home' slot. SERVER-ONLY.
 * Uploaded files are stored as BYTEA and served with HTTP Range support.
 */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import { toBuffer } from "./http";

const SLOT = "home";
export const MAX_SHOWCASE_BYTES = 60 * 1024 * 1024;

export type ShowcaseInfo = {
  label: string | null;
  externalUrl: string | null;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number | null;
  /** Versioned public URL of the uploaded file (null when none). */
  fileUrl: string | null;
  updatedAt: string | null;
};

const EMPTY: ShowcaseInfo = {
  label: null,
  externalUrl: null,
  fileName: null,
  fileMime: null,
  fileSize: null,
  fileUrl: null,
  updatedAt: null,
};

export async function getShowcase(): Promise<ShowcaseInfo> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT label, external_url, file_name, file_mime, file_size, updated_at,
           (file_bytes IS NOT NULL) AS has_file
      FROM category_showcase_videos WHERE category = ${SLOT} LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return EMPTY;
  const updatedAt = r.updated_at ? new Date(r.updated_at as string).toISOString() : null;
  const hasFile = Boolean(r.has_file);
  return {
    label: (r.label as string) ?? null,
    externalUrl: (r.external_url as string) || null,
    fileName: hasFile ? ((r.file_name as string) ?? null) : null,
    fileMime: hasFile ? ((r.file_mime as string) ?? null) : null,
    fileSize: hasFile ? Number(r.file_size ?? 0) : null,
    // version param busts browser/CDN caches after a re-upload
    fileUrl: hasFile ? `/api/showcase-video/file?v=${encodeURIComponent(updatedAt ?? "1")}` : null,
    updatedAt,
  };
}

async function ensureRow(): Promise<void> {
  const sql = await getSql();
  await sql`
    INSERT INTO category_showcase_videos (id, category) VALUES (${`scv_${randomBytes(10).toString("hex")}`}, ${SLOT})
    ON CONFLICT (category) DO NOTHING
  `;
}

export async function saveShowcaseMeta(input: { label: string | null; externalUrl: string | null }): Promise<void> {
  await ensureRow();
  const sql = await getSql();
  await sql`
    UPDATE category_showcase_videos SET label = ${input.label}, external_url = ${input.externalUrl}, updated_at = now()
     WHERE category = ${SLOT}
  `;
}

export async function saveShowcaseFile(input: { fileName: string; mime: string; data: Buffer }): Promise<void> {
  await ensureRow();
  const sql = await getSql();
  await sql`
    UPDATE category_showcase_videos SET
      file_bytes = ${input.data}, file_size = ${input.data.byteLength},
      file_name = ${input.fileName}, file_mime = ${input.mime}, file_data = NULL, updated_at = now()
    WHERE category = ${SLOT}
  `;
}

export async function clearShowcaseFile(): Promise<void> {
  const sql = await getSql();
  await sql`
    UPDATE category_showcase_videos SET file_bytes = NULL, file_size = NULL, file_name = NULL,
      file_mime = NULL, file_data = NULL, updated_at = now()
    WHERE category = ${SLOT}
  `;
}

export async function getShowcaseFileMeta(): Promise<{ size: number; mime: string; updatedAt: string } | null> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT file_size, file_mime, updated_at FROM category_showcase_videos
     WHERE category = ${SLOT} AND file_bytes IS NOT NULL LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return null;
  return {
    size: Number(r.file_size ?? 0),
    mime: String(r.file_mime || "video/mp4"),
    updatedAt: new Date(r.updated_at as string).toISOString(),
  };
}

/** Read [start, end] inclusive straight from Postgres (substring is 1-based). */
export async function readShowcaseBytes(start: number, end: number): Promise<Buffer> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT substring(file_bytes FROM ${start + 1}::int FOR ${end - start + 1}::int) AS chunk
      FROM category_showcase_videos WHERE category = ${SLOT} LIMIT 1
  `) as Array<{ chunk: unknown }>;
  return toBuffer(rows[0]?.chunk);
}
