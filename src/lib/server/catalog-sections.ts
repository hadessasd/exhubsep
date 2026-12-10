/**
 * Admin-created homepage sections (a new exam family, like ACT).
 * Built-in SAT / ACT / GRE / GMAT stay in the static catalog.
 */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import type { BillingInterval, BillingMode } from "@/lib/server/payment-links";

export type CatalogPackage = {
  id: string;
  sectionId: string;
  name: string;
  tier: string | null;
  priceUsd: number;
  shortDescription: string;
  longDescription: string;
  featuresText: string;
  features: string[];
  billingMode: BillingMode;
  billingInterval: BillingInterval;
  paymentLinkUrl: string;
  sortOrder: number;
  visible: boolean;
};

export type CatalogSection = {
  id: string;
  title: string;
  subtitle: string | null;
  eyebrow: string | null;
  sortOrder: number;
  visible: boolean;
  packages: CatalogPackage[];
};

const RESERVED = new Set([
  "sat",
  "act",
  "gre",
  "gmat",
  "proctor",
  "proctoring",
  "general",
  "research",
  "internship",
  "tools",
  "contests",
  "bundle",
  "catalog",
  "admin",
  "api",
  "standard",
  "pro",
  "premium",
]);

let ready: Promise<void> | null = null;

function uid(prefix: string) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

function clip(value: string | null | undefined, max: number): string {
  return (value ?? "").trim().slice(0, max);
}

function splitFeatures(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 24);
}

function asMode(value: unknown): BillingMode {
  return value === "recurring" ? "recurring" : "one_time";
}

function asInterval(value: unknown): BillingInterval {
  if (value === "week" || value === "year" || value === "month") return value;
  return "month";
}

export async function ensureCatalogSectionTables(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    const sql = await getSql();
    await sql.query(`
CREATE TABLE IF NOT EXISTS catalog_sections (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  eyebrow TEXT,
  sort_order INTEGER NOT NULL DEFAULT 100,
  visible BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(`
CREATE TABLE IF NOT EXISTS catalog_packages (
  id TEXT PRIMARY KEY,
  section_id TEXT NOT NULL,
  name TEXT NOT NULL,
  tier TEXT,
  price_usd INTEGER NOT NULL DEFAULT 0,
  short_description TEXT NOT NULL DEFAULT '',
  long_description TEXT NOT NULL DEFAULT '',
  features_text TEXT NOT NULL DEFAULT '',
  billing_mode TEXT NOT NULL DEFAULT 'one_time',
  billing_interval TEXT NOT NULL DEFAULT 'month',
  payment_link_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(
      `CREATE INDEX IF NOT EXISTS catalog_packages_section_idx ON catalog_packages (section_id)`,
    );
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

function rowSection(r: Record<string, unknown>): Omit<CatalogSection, "packages"> {
  return {
    id: String(r.id),
    title: String(r.title),
    subtitle: (r.subtitle as string) ?? null,
    eyebrow: (r.eyebrow as string) ?? null,
    sortOrder: Number(r.sort_order ?? 100),
    visible: r.visible !== false && r.visible !== "false",
  };
}

function rowPackage(r: Record<string, unknown>): CatalogPackage {
  const featuresText = String(r.features_text ?? "");
  return {
    id: String(r.id),
    sectionId: String(r.section_id),
    name: String(r.name),
    tier: (r.tier as string) ?? null,
    priceUsd: Number(r.price_usd ?? 0),
    shortDescription: String(r.short_description ?? ""),
    longDescription: String(r.long_description ?? ""),
    featuresText,
    features: splitFeatures(featuresText),
    billingMode: asMode(r.billing_mode),
    billingInterval: asInterval(r.billing_interval),
    paymentLinkUrl: String(r.payment_link_url ?? ""),
    sortOrder: Number(r.sort_order ?? 0),
    visible: r.visible !== false && r.visible !== "false",
  };
}

export async function listCatalogSections(opts?: {
  visibleOnly?: boolean;
}): Promise<CatalogSection[]> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  const sections = (
    opts?.visibleOnly
      ? await sql`SELECT * FROM catalog_sections WHERE visible = true ORDER BY sort_order, title`
      : await sql`SELECT * FROM catalog_sections ORDER BY sort_order, title`
  ) as Array<Record<string, unknown>>;
  const packages = (await sql`
    SELECT * FROM catalog_packages ORDER BY sort_order, name
  `) as Array<Record<string, unknown>>;
  const bySection = new Map<string, CatalogPackage[]>();
  for (const row of packages) {
    const pkg = rowPackage(row);
    if (opts?.visibleOnly && !pkg.visible) continue;
    const list = bySection.get(pkg.sectionId) ?? [];
    list.push(pkg);
    bySection.set(pkg.sectionId, list);
  }
  return sections.map((row) => {
    const section = rowSection(row);
    return { ...section, packages: bySection.get(section.id) ?? [] };
  });
}

export async function listCatalogSectionIds(): Promise<string[]> {
  const sections = await listCatalogSections();
  return sections.map((s) => s.id);
}

export async function getCatalogPackage(
  id: string,
): Promise<(CatalogPackage & { sectionTitle: string }) | null> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  const key = id.trim().toLowerCase();
  const rows = (await sql`
    SELECT p.*, s.title AS section_title
    FROM catalog_packages p
    JOIN catalog_sections s ON s.id = p.section_id
    WHERE p.id = ${key} AND p.visible = true AND s.visible = true
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row) return null;
  return { ...rowPackage(row), sectionTitle: String(row.section_title ?? "") };
}

export async function saveCatalogSection(input: {
  id?: string | null;
  title: string;
  subtitle?: string | null;
  eyebrow?: string | null;
  visible?: boolean;
}): Promise<CatalogSection> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  const title = clip(input.title, 80);
  if (title.length < 2) throw new Error("Section title is required");
  const id = slugify(input.id?.trim() || title);
  if (id.length < 2) throw new Error("Section id is too short");
  if (RESERVED.has(id)) {
    throw new Error(`“${id}” is already a built-in section. Pick another name.`);
  }
  const subtitle = clip(input.subtitle, 240) || null;
  const eyebrow = clip(input.eyebrow, 40) || "Exam pathway";
  const visible = input.visible !== false;
  const existing = (await sql`
    SELECT sort_order FROM catalog_sections WHERE id = ${id} LIMIT 1
  `) as Array<{ sort_order: number }>;
  const sortOrder = existing[0]?.sort_order ?? 100 + Math.floor(Math.random() * 50);
  await sql`
    INSERT INTO catalog_sections (id, title, subtitle, eyebrow, sort_order, visible, updated_at)
    VALUES (${id}, ${title}, ${subtitle}, ${eyebrow}, ${sortOrder}, ${visible}, now())
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      eyebrow = EXCLUDED.eyebrow,
      visible = EXCLUDED.visible,
      updated_at = now()
  `;
  const sections = await listCatalogSections();
  const saved = sections.find((s) => s.id === id);
  if (!saved) throw new Error("Section save failed");
  return saved;
}

export async function deleteCatalogSection(id: string): Promise<void> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  const key = slugify(id);
  await sql`DELETE FROM catalog_packages WHERE section_id = ${key}`;
  await sql`DELETE FROM catalog_sections WHERE id = ${key}`;
}

export async function saveCatalogPackage(input: {
  id?: string | null;
  sectionId: string;
  name: string;
  tier?: string | null;
  priceUsd?: number | null;
  shortDescription?: string | null;
  longDescription?: string | null;
  featuresText?: string | null;
  billingMode?: BillingMode | null;
  billingInterval?: BillingInterval | null;
  paymentLinkUrl?: string | null;
  visible?: boolean;
}): Promise<CatalogPackage> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  const sectionId = slugify(input.sectionId);
  const sections = await listCatalogSections();
  if (!sections.some((s) => s.id === sectionId)) {
    throw new Error("Create the section first");
  }
  const name = clip(input.name, 80);
  if (name.length < 2) throw new Error("Package name is required");
  const tier = slugify(input.tier || "") || null;
  const id =
    slugify(input.id || "") ||
    (tier ? `${sectionId}-${tier}` : `${sectionId}-${slugify(name)}`);
  if (RESERVED.has(id) || id === "sat-standard" || id === "act-standard") {
    throw new Error("That package id is reserved");
  }
  const url = clip(input.paymentLinkUrl, 400);
  if (url && !/^https:\/\/(buy\.stripe\.com|stripe\.com)\//i.test(url)) {
    throw new Error("Payment link must be a buy.stripe.com URL (or leave empty)");
  }
  const price = Math.max(0, Math.min(100000, Math.round(Number(input.priceUsd) || 0)));
  const siblings = sections.find((s) => s.id === sectionId)?.packages ?? [];
  const sortOrder = siblings.find((p) => p.id === id)?.sortOrder ?? siblings.length;
  await sql`
    INSERT INTO catalog_packages (
      id, section_id, name, tier, price_usd, short_description, long_description,
      features_text, billing_mode, billing_interval, payment_link_url, sort_order, visible, updated_at
    ) VALUES (
      ${id}, ${sectionId}, ${name}, ${tier}, ${price},
      ${clip(input.shortDescription, 500)},
      ${clip(input.longDescription, 4000)},
      ${clip(input.featuresText, 4000)},
      ${asMode(input.billingMode)},
      ${asInterval(input.billingInterval)},
      ${url},
      ${sortOrder},
      ${input.visible !== false},
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      section_id = EXCLUDED.section_id,
      name = EXCLUDED.name,
      tier = EXCLUDED.tier,
      price_usd = EXCLUDED.price_usd,
      short_description = EXCLUDED.short_description,
      long_description = EXCLUDED.long_description,
      features_text = EXCLUDED.features_text,
      billing_mode = EXCLUDED.billing_mode,
      billing_interval = EXCLUDED.billing_interval,
      payment_link_url = EXCLUDED.payment_link_url,
      visible = EXCLUDED.visible,
      updated_at = now()
  `;
  const saved = (await listCatalogSections())
    .flatMap((s) => s.packages)
    .find((p) => p.id === id);
  if (!saved) throw new Error("Package save failed");
  return saved;
}

export async function deleteCatalogPackage(id: string): Promise<void> {
  await ensureCatalogSectionTables();
  const sql = await getSql();
  await sql`DELETE FROM catalog_packages WHERE id = ${id.trim().toLowerCase()}`;
}

export function sectionDeliveryPresets(
  sections: CatalogSection[],
): Array<{ scopeKey: string; label: string }> {
  const presets: Array<{ scopeKey: string; label: string }> = [];
  for (const section of sections) {
    presets.push(
      { scopeKey: `${section.id}-all-macos`, label: `${section.title} · All · macOS` },
      { scopeKey: `${section.id}-all-windows`, label: `${section.title} · All · Windows` },
    );
    for (const pkg of section.packages) {
      const tier = pkg.tier || "all";
      presets.push(
        {
          scopeKey: `${section.id}-${tier}-macos`,
          label: `${section.title} ${pkg.name} · macOS`,
        },
        {
          scopeKey: `${section.id}-${tier}-windows`,
          label: `${section.title} ${pkg.name} · Windows`,
        },
      );
    }
  }
  return presets;
}

export { uid };
