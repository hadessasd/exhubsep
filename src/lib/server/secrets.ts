/** Server-only secret helpers. */
export function fileTokenSecret(): string {
  const s = process.env.FILE_TOKEN_SECRET?.trim() || process.env.BETTER_AUTH_SECRET?.trim();
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") return "";
  return "dev-only-file-token-secret-not-for-production";
}
