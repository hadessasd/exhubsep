/** Per-package delivery & setup (admin-chosen) + uploaded study files. SERVER-ONLY. */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import { isTier, TIERS, type Tier } from "@/lib/core/payments";
import { cleanText, safeHttpUrl } from "@/lib/core/validate";
import { HttpError, toBuffer } from "./http";

export type ResourceKind = "link" | "practice" | "video" | "community";
export type DeliveryResource = { label: string; url: string; kind: ResourceKind; note?: string };
export type DeliveryFile = { id: string; tier: Tier; fileName: string; mime: string; sizeBytes: number; createdAt: string };
export type PackageDelivery = {
  tier: Tier;
  welcomeText: string;
  setupInstructions: string;
  resources: DeliveryResource[];
  files: DeliveryFile[];
  updatedAt: string | null;
};

export const MAX_DELIVERY_FILE_BYTES = 25 * 1024 * 1024;
const KINDS: ResourceKind[] = ["link", "practice", "video", "community"];

function parseResources(raw: unknown): DeliveryResource[] {
  try {
    const arr = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

/** Validate admin input: http(s) only, bounded sizes. */
export function sanitizeResources(input: unknown): DeliveryResource[] {
  if (!Array.isArray(input)) throw new HttpError(400, "resources must be a list");
  if (input.length > 50) throw new HttpError(400, "Too many resources (max 50)");
  return input.map((r, i) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const url = safeHttpUrl(o.url);
    if (!url) throw new HttpError(400, `Resource #${i + 1}: enter a full https:// link`);
    const label = cleanText(o.label, 120);
    if (!label) throw new HttpError(400, `Resource #${i + 1}: add a label`);
    const kind = KINDS.includes(o.kind as ResourceKind) ? (o.kind as ResourceKind) : "link";
    const note = cleanText(o.note, 300) || undefined;
    return { label, url, kind, note };
  });
}

async function filesFor(tiers: Tier[]): Promise<DeliveryFile[]> {
  if (!tiers.length) return [];
  const sql = await getSql();
  const rows = (await sql.query(
    `SELECT id, tier, file_name, mime, size_bytes, created_at FROM delivery_files
      WHERE tier = ANY($1::text[]) ORDER BY created_at ASC`,
    [tiers],
  )) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    tier: r.tier as Tier,
    fileName: String(r.file_name),
    mime: String(r.mime),
    sizeBytes: Number(r.size_bytes),
    createdAt: new Date(r.created_at as string).toISOString(),
  }));
}

export async function getDeliveries(tiers: readonly Tier[] = TIERS): Promise<PackageDelivery[]> {
  const list = [...tiers].filter(isTier);
  if (!list.length) return [];
  const sql = await getSql();
  const rows = (await sql.query(
    `SELECT tier, welcome_text, setup_instructions, resources_json, updated_at
       FROM package_delivery WHERE tier = ANY($1::text[])`,
    [list],
  )) as Array<Record<string, unknown>>;
  const files = await filesFor(list);
  return list.map((tier) => {
    const r = rows.find((x) => x.tier === tier);
    return {
      tier,
      welcomeText: String(r?.welcome_text ?? ""),
      setupInstructions: String(r?.setup_instructions ?? ""),
      resources: parseResources(r?.resources_json),
      files: files.filter((f) => f.tier === tier),
      updatedAt: r?.updated_at ? new Date(r.updated_at as string).toISOString() : null,
    };
  });
}

export async function saveDelivery(input: {
  tier: Tier;
  welcomeText: string;
  setupInstructions: string;
  resources: DeliveryResource[];
  updatedBy: string;
}): Promise<void> {
  const sql = await getSql();
  await sql`
    INSERT INTO package_delivery (tier, welcome_text, setup_instructions, resources_json, updated_by, updated_at)
    VALUES (${input.tier}, ${input.welcomeText}, ${input.setupInstructions}, ${JSON.stringify(input.resources)}, ${input.updatedBy}, now())
    ON CONFLICT (tier) DO UPDATE SET
      welcome_text = EXCLUDED.welcome_text,
      setup_instructions = EXCLUDED.setup_instructions,
      resources_json = EXCLUDED.resources_json,
      updated_by = EXCLUDED.updated_by,
      updated_at = now()
  `;
}

export async function addDeliveryFile(input: {
  tier: Tier;
  fileName: string;
  mime: string;
  data: Buffer;
}): Promise<DeliveryFile> {
  const sql = await getSql();
  const [{ c }] = (await sql`SELECT COUNT(*)::int AS c FROM delivery_files WHERE tier = ${input.tier}`) as Array<{
    c: number;
  }>;
  if (c >= 40) throw new HttpError(400, "This package already has 40 files — remove some first");
  const id = `df_${randomBytes(12).toString("hex")}`;
  await sql`
    INSERT INTO delivery_files (id, tier, file_name, mime, size_bytes, data)
    VALUES (${id}, ${input.tier}, ${input.fileName}, ${input.mime}, ${input.data.byteLength}, ${input.data})
  `;
  return {
    id,
    tier: input.tier,
    fileName: input.fileName,
    mime: input.mime,
    sizeBytes: input.data.byteLength,
    createdAt: new Date().toISOString(),
  };
}

export async function getDeliveryFileMeta(id: string): Promise<DeliveryFile | null> {
  if (!/^df_[a-f0-9]{24}$/.test(id)) return null;
  const sql = await getSql();
  const rows = (await sql`
    SELECT id, tier, file_name, mime, size_bytes, created_at FROM delivery_files WHERE id = ${id} LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return null;
  return {
    id: String(r.id),
    tier: r.tier as Tier,
    fileName: String(r.file_name),
    mime: String(r.mime),
    sizeBytes: Number(r.size_bytes),
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

export async function getDeliveryFileData(id: string): Promise<Buffer | null> {
  if (!/^df_[a-f0-9]{24}$/.test(id)) return null;
  const sql = await getSql();
  const rows = (await sql`SELECT data FROM delivery_files WHERE id = ${id} LIMIT 1`) as Array<{ data: unknown }>;
  return rows[0] ? toBuffer(rows[0].data) : null;
}

export async function deleteDeliveryFile(id: string): Promise<DeliveryFile | null> {
  const meta = await getDeliveryFileMeta(id);
  if (!meta) return null;
  const sql = await getSql();
  await sql`DELETE FROM delivery_files WHERE id = ${id}`;
  return meta;
}
