import { useEffect, useRef } from "react";
import { MonitorPlay, Radio } from "lucide-react";
import { parseVideoUrl } from "@/lib/core/video-url";

export type ShowcaseData = {
  label: string | null;
  externalUrl: string | null;
  fileUrl: string | null;
  fileMime: string | null;
};

/**
 * "Product working in real time" — the admin-uploaded demo of the prep app.
 * Uploaded file wins over a pasted URL. Shows a tasteful placeholder when empty.
 */
export function ShowcaseVideo({ data }: { data: ShowcaseData | null }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fromUrl = parseVideoUrl(data?.externalUrl);
  const fileSrc = data?.fileUrl ?? (fromUrl.kind === "file" ? fromUrl.src : null);
  const embed = !fileSrc && (fromUrl.kind === "youtube" || fromUrl.kind === "vimeo") ? fromUrl.embedSrc : null;

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !fileSrc) return;
    el.muted = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) el.play().catch(() => undefined);
        else el.pause();
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [fileSrc]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-surface p-2 shadow-[var(--shadow-pop)]">
      <div className="flex items-center gap-1.5 px-3 pb-2 pt-1">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate text-xs text-muted">ExamHub prep app · practice session</span>
        {fileSrc || embed ? (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger">
            <Radio className="h-3 w-3" /> LIVE DEMO
          </span>
        ) : null}
      </div>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#0b0d1a]">
        {fileSrc ? (
          <video
            ref={videoRef}
            key={fileSrc}
            className="h-full w-full object-contain"
            src={fileSrc}
            muted
            playsInline
            loop
            controls
            preload="metadata"
            aria-label={data?.label || "ExamHub product demo"}
          />
        ) : embed ? (
          <iframe
            title={data?.label || "ExamHub product demo"}
            src={embed}
            className="h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#1b1f45] via-[#141833] to-[#0b2a24] text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
              <MonitorPlay className="h-8 w-8 text-white/90" />
            </div>
            <p className="font-display text-lg font-bold text-white">Product demo coming soon</p>
            <p className="max-w-xs text-sm text-white/60">
              A walkthrough of practice tests, AI explanations and progress tracking will appear here.
            </p>
          </div>
        )}
      </div>
      {data?.label && (fileSrc || embed) ? (
        <p className="px-3 pb-1 pt-3 text-sm font-medium text-fg-muted">{data.label}</p>
      ) : null}
    </div>
  );
}
