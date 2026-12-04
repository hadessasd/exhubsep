/** Turn an admin-pasted video URL into something playable. Pure; unit-tested. */
export type Playback =
  | { kind: "youtube" | "vimeo"; embedSrc: string }
  | { kind: "file"; src: string }
  | { kind: "none" };

export function parseVideoUrl(raw: string | null | undefined): Playback {
  const url = (raw || "").trim();
  if (!url) return { kind: "none" };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: "none" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { kind: "none" };
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let yt: string | null = null;
  if (host === "youtu.be") yt = u.pathname.slice(1).split("/")[0] || null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    yt =
      u.searchParams.get("v") ||
      /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(u.pathname)?.[1] ||
      null;
  }
  if (yt && /^[A-Za-z0-9_-]{6,20}$/.test(yt)) {
    return {
      kind: "youtube",
      embedSrc: `https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1&mute=1&autoplay=1&loop=1&playlist=${yt}`,
    };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = /(\d{5,})/.exec(u.pathname)?.[1];
    if (id) {
      return {
        kind: "vimeo",
        embedSrc: `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1`,
      };
    }
  }
  return { kind: "file", src: u.toString() };
}
