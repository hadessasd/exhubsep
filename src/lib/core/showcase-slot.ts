/** Homepage video slot keys. Pure; unit-tested. */
export const SHOWCASE_SLOTS = ["top", "bottom"] as const;
export type ShowcaseSlot = (typeof SHOWCASE_SLOTS)[number];

/** Legacy 'home' is treated as the top slot. */
export function isShowcaseSlot(v: unknown): v is ShowcaseSlot {
  return v === "top" || v === "bottom";
}

export function parseShowcaseSlot(v: unknown, fallback: ShowcaseSlot = "top"): ShowcaseSlot {
  if (isShowcaseSlot(v)) return v;
  if (v === "home") return "top";
  return fallback;
}

export const DEFAULT_SLOT_HEADING: Record<ShowcaseSlot, string> = {
  top: "Product working in real time",
  bottom: "A closer look",
};

export const DEFAULT_SLOT_EYEBROW: Record<ShowcaseSlot, string> = {
  top: "See it live",
  bottom: "From the prep app",
};
