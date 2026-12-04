/**
 * Homepage showcase videos — independent 'top' and 'bottom' slots. SERVER-ONLY.
 * Uploaded files are stored as BYTEA and served with HTTP Range support.
 */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import { DEFAULT_SLOT_HEADING, isShowcaseSlot, parseShowcaseSlot, type ShowcaseSlot } from "@/lib/core/showcase-slot";
import { toBuffer } from "./http";

export const MAX_SHOWCASE_BYTES = 60 * 1024 * 1024;

export type ShowcaseInfo = {
  slot: ShowcaseSlot;
  heading: string;
  label: string | null;
  externalUrl: string | null;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number | null;
  /** Versioned public URL of the uploaded file (null when none). */
  fileUrl: string | null;
  updatedAt: string | null;
};

function empty(slot: ShowcaseSlot): ShowcaseInfo {
  return {
    slot,
    heading: DEFAULT_SLOT_HEADING[slot],
    label: null,
    externalUrl: null,
    fileName: null,
    fileMime: null,
    fileSize: null,
    fileUrl: null,
    updatedAt: null,
  };
}

function fileUrlFor(slot: ShowcaseSlot, updatedAt: string | null, hasFile: boolean): string | null {
  if (!hasFile) return null;
  return `/api/showcase-video/file?slot=${slot}&v=${encodeURIComponent(updatedAt ?? "1")}`;
}

function rowToInfo(slot: ShowcaseSlot, r: Record<string, unknown> | undefined): ShowcaseInfo {
  if (!r) return empty(slot);
  const updatedAt = r.updated_at ? new Date(r.updated_at as string).toISOString() : null;
  const hasFile = Boolean(r.has_file);
  const heading = String(r.heading ?? "").trim() || DEFAULT_SLOT_HEADING[slot];
  return {
    slot,
    heading,
    label: (r.label as string) ?? null,
    externalUrl: (r.external_url as string) || null,
    fileName: hasFile ? ((r.file_name as string) ?? null) : null,
    fileMime: hasFile ? ((r.file_mime as string) ?? null) : null,
    fileSize: hasFile ? Number(r.file_size ?? 0) : null,
    fileUrl: fileUrlFor(slot, updatedAt, hasFile),
    updatedAt,
  };
}

export async function getShowcase(slot: ShowcaseSlot | string = "top"): Promise<ShowcaseInfo> {
  const key = parseShowcaseSlot(slot);
  const sql = await getSql();
  const rows = (await sql`
    SELECT label, heading, external_url, file_name, file_mime, file_size, updated_at,
           (file_bytes IS NOT NULL) AS has_file
      FROM category_showcase_videos WHERE category = ${key} LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rowToInfo(key, rows[0]);
}

export async function getShowcases(): Promise<Record<ShowcaseSlot, ShowcaseInfo>> {
  const [top, bottom] = await Promise.all([getShowcase("top"), getShowcase("bottom")]);
  return { top, bottom };
}

async function ensureRow(slot: ShowcaseSlot): Promise<void> {
  const sql = await getSql();
  await sql`
    INSERT INTO category_showcase_videos (id, category) VALUES (${`scv_${randomBytes(10).toString("hex")}`}, ${slot})
    ON CONFLICT (category) DO NOTHING
  `;
}

export async function saveShowcaseMeta(
  slot: ShowcaseSlot,
  input: { label: string | null; externalUrl: string | null; heading?: string | null },
): Promise<void> {
  if (!isShowcaseSlot(slot)) return;
  await ensureRow(slot);
  const sql = await getSql();
  const heading = (input.heading ?? "").trim() || null;
  // heading column may not exist on a pre-migration DB; we only set label/url
  // plus heading when the column is present (added in 0019 if we add it).
  // We'll store heading in label's sibling: use the label field for caption only.
  // If heading column is absent this UPDATE would fail — add the column in 0019.
  await sql`
    UPDATE category_showcase_videos
       SET label = ${input.label},
           external_url = ${input.externalUrl},
           heading = ${heading},
           updated_at = now()
     WHERE category = ${slot}
  `;
}

export async function saveShowcaseFile(
  slot: ShowcaseSlot,
  input: { fileName: string; mime: string; data: Buffer },
): Promise<void> {
  if (!isShowcaseSlot(slot)) return;
  await ensureRow(slot);
  const sql = await getSql();
  await sql`
    UPDATE category_showcase_videos SET
      file_bytes = ${input.data}, file_size = ${input.data.byteLength},
      file_name = ${input.fileName}, file_mime = ${input.mime}, file_data = NULL, updated_at = now()
    WHERE category = ${slot}
  `;
}

export async function clearShowcaseFile(slot: ShowcaseSlot): Promise<void> {
  if (!isShowcaseSlot(slot)) return;
  const sql = await getSql();
  await sql`
    UPDATE category_showcase_videos SET file_bytes = NULL, file_size = NULL, file_name = NULL,
      file_mime = NULL, file_data = NULL, updated_at = now()
    WHERE category = ${slot}
  `;
}

export async function getShowcaseFileMeta(slot: ShowcaseSlot = "top"): Promise<{ size: number; mime: string; updatedAt: string } | null> {
  const key = parseShowcaseSlot(slot);
  const sql = await getSql();
  const rows = (await sql`
    SELECT file_size, file_mime, updated_at FROM category_showcase_videos
     WHERE category = ${key} AND file_bytes IS NOT NULL LIMIT 1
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
export async function readShowcaseBytes(slot: ShowcaseSlot, start: number, end: number): Promise<Buffer> {
  const key = parseShowcaseSlot(slot);
  const sql = await getSql();
  const rows = (await sql`
    SELECT substring(file_bytes FROM ${start + 1}::int FOR ${end - start + 1}::int) AS chunk
      FROM category_showcase_videos WHERE category = ${key} LIMIT 1
  `) as Array<{ chunk: unknown }>;
  return toBuffer(rows[0]?.chunk);
}
