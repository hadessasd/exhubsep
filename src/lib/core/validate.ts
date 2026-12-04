/** Input validation helpers. Pure; unit-tested. */

/** Only absolute http(s) URLs — blocks javascript:, data:, etc. */
export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v || v.length > 2000) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  // strip control chars except newline / tab
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export function cleanFileName(raw: unknown): string {
  const base = typeof raw === "string" ? raw.split(/[\\/]/).pop() ?? "" : "";
  const cleaned = base.replace(/[^A-Za-z0-9._ ()-]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return cleaned || "file";
}

export function isEmail(raw: unknown): raw is string {
  return typeof raw === "string" && raw.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
}

export const DELIVERY_MIME: Record<string, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};

export const VIDEO_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** Mime is derived from the extension allow-list, never trusted from the client. */
export function mimeForFile(name: string, table: Record<string, string>): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return table[ext] ?? null;
}
