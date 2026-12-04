/** ExamHub SAT prep catalog — exactly three packages. Client-safe. */
import type { Tier } from "@/lib/core/payments";

export const APP_NAME = "ExamHub";
export const SUPPORT_EMAIL = "support@examhub.shop";

export type Package = {
  tier: Tier;
  slug: `sat-${Tier}`;
  name: string;
  shortName: string;
  price: number;
  priceCents?: number;
  tagline: string;
  description: string;
  bestFor: string;
  features: string[];
  highlighted?: boolean;
};

/** Built-in defaults; live values come from `package_catalog`. */
export const DEFAULT_PACKAGES: Package[] = [
  {
    tier: "standard",
    slug: "sat-standard",
    name: "SAT Standard",
    shortName: "Standard",
    price: 190,
    tagline: "Everything you need to build a solid foundation",
    bestFor: "Self-starters who want a structured plan",
    description:
      "A complete digital SAT study system: adaptive practice across Reading & Writing and Math, full-length practice tests, step-by-step AI tutor explanations and a weekly study plan that adjusts to how you're doing.",
    features: [
      "3 full-length adaptive practice tests",
      "Full adaptive question bank (RW + Math)",
      "AI tutor explanations for every question",
      "Personal weekly study plan",
      "Progress analytics by skill",
      "Email support within 48h",
    ],
  },
  {
    tier: "pro",
    slug: "sat-pro",
    name: "SAT Pro",
    shortName: "Pro",
    price: 450,
    tagline: "More practice, deeper analytics, faster help",
    bestFor: "Students targeting a big score jump",
    highlighted: true,
    description:
      "Everything in Standard plus a larger bank of full-length tests, targeted drill sets for your weakest skills, timing analytics and priority support so you never stay stuck on a concept.",
    features: [
      "Everything in Standard",
      "10 full-length adaptive practice tests",
      "Advanced question sets for higher scores",
      "Targeted drill sets for weak skills",
      "Pacing & timing analytics",
      "Priority support within 12h",
    ],
  },
  {
    tier: "premium",
    slug: "sat-premium",
    name: "SAT Premium",
    shortName: "Premium",
    price: 890,
    tagline: "Personal coaching on top of the full platform",
    bestFor: "Students who want a coach in their corner",
    description:
      "The full ExamHub platform plus live 1:1 coaching. A coach reviews your diagnostics, builds a personalized plan around your test date and meets with you to work through strategy and problem areas.",
    features: [
      "Everything in Pro",
      "Unlimited full-length practice tests",
      "4 × 1:1 coaching sessions (45 min)",
      "Personalized plan built around your test date",
      "Essay-style feedback on practice sections",
      "Same-day support",
    ],
  },
];

export const PACKAGES = DEFAULT_PACKAGES;

export function getPackageBySlug(slug: string, list: Package[] = DEFAULT_PACKAGES): Package | undefined {
  return list.find((p) => p.slug === slug);
}

export function getPackage(tier: Tier, list: Package[] = DEFAULT_PACKAGES): Package {
  return list.find((p) => p.tier === tier) ?? DEFAULT_PACKAGES.find((p) => p.tier === tier)!;
}

export function dollarsOf(pkg: { price?: number; priceCents?: number }): number {
  if (typeof pkg.priceCents === "number") return pkg.priceCents / 100;
  return pkg.price ?? 0;
}


export const FEATURES = [
  {
    icon: "target",
    title: "Adaptive question bank",
    body: "Questions get harder or easier as you go, mirroring the adaptive digital SAT so practice time goes where it matters.",
  },
  {
    icon: "clipboard",
    title: "Full-length practice tests",
    body: "Timed, section-adaptive practice tests with a score estimate and a breakdown of every question afterward.",
  },
  {
    icon: "sparkles",
    title: "AI tutor explanations",
    body: "Stuck? Get a step-by-step explanation, a hint, or a similar question to try. You learn the method, not just the answer.",
  },
  {
    icon: "calendar",
    title: "Study plans that adapt",
    body: "Tell us your test date and target. Your weekly plan rebalances automatically as your skills improve.",
  },
  {
    icon: "chart",
    title: "Progress analytics",
    body: "See accuracy, pacing and growth by skill so you always know what to study next.",
  },
  {
    icon: "users",
    title: "Real coaches (Premium)",
    body: "Work 1:1 with an experienced SAT coach who reviews your results and builds strategy with you.",
  },
] as const;

export const STEPS = [
  { title: "Pick a package", body: "Choose Standard, Pro or Premium and check out securely with Stripe." },
  { title: "Get instant access", body: "Sign in with the same email and your package's materials and setup steps unlock on your dashboard." },
  { title: "Take a diagnostic", body: "A short diagnostic finds your strengths and gaps and builds your first study plan." },
  { title: "Practice & improve", body: "Work through your plan, take practice tests and track your progress week by week." },
] as const;

export const FAQ = [
  {
    q: "Do you guarantee a specific score?",
    a: "No. Nobody can honestly guarantee a score. What we promise is a structured, adaptive study system and real support. Students who follow their plan and take the practice tests see steady improvement.",
  },
  {
    q: "How do I get access after paying?",
    a: "After checkout you're sent back to ExamHub. Sign in or create an account with the email you used at checkout and your package unlocks on your dashboard right away.",
  },
  {
    q: "What's the difference between the packages?",
    a: "Standard covers the full platform. Pro adds more full-length tests, targeted drills, pacing analytics and faster support. Premium adds four live 1:1 coaching sessions and a plan built around your test date.",
  },
  {
    q: "Is this for the digital SAT?",
    a: "Yes. All practice tests and questions follow the current digital, section-adaptive SAT format for Reading & Writing and Math.",
  },
  {
    q: "Can I upgrade later?",
    a: "Yes. Contact support and we'll credit what you've already paid toward a higher package.",
  },
  {
    q: "What is your refund policy?",
    a: "If ExamHub isn't right for you, email us within 7 days of purchase for a full refund.",
  },
] as const;
