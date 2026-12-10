import { useEffect, useState } from "react";
import type { Product, ProductCategory, ProductTier } from "@/lib/data/catalog";

export type BillingMode = "one_time" | "recurring";
export type BillingInterval = "week" | "month" | "year";

export type CatalogItemOverride = {
  productKey: string;
  billingMode: BillingMode;
  billingInterval: BillingInterval;
  shortDescription: string | null;
  longDescription: string | null;
  features: string[] | null;
};

export type PublicPackage = {
  id: string;
  sectionId: string;
  name: string;
  tier: string | null;
  priceUsd: number;
  shortDescription: string;
  longDescription: string;
  features: string[];
  billingMode: BillingMode;
  billingInterval: BillingInterval;
  configured: boolean;
};

export type PublicSection = {
  id: string;
  title: string;
  subtitle: string | null;
  eyebrow: string | null;
  packages: PublicPackage[];
};

export type CatalogPayload = {
  items: CatalogItemOverride[];
  sections: PublicSection[];
};

const empty: CatalogPayload = { items: [], sections: [] };
let pending: Promise<CatalogPayload> | null = null;

export function loadPublicCatalog(): Promise<CatalogPayload> {
  if (!pending) {
    pending = fetch("/api/payment-links/catalog")
      .then((res) => (res.ok ? res.json() : empty))
      .then((data: CatalogPayload) => ({
        items: data.items || [],
        sections: data.sections || [],
      }))
      .catch(() => empty);
  }
  return pending;
}

export function usePublicCatalog() {
  const [data, setData] = useState<CatalogPayload>(empty);
  useEffect(() => {
    void loadPublicCatalog().then(setData);
  }, []);
  return data;
}

export function billingCaption(mode?: string | null, interval?: string | null) {
  if (mode !== "recurring") return "one-time";
  if (interval === "week") return "every week";
  if (interval === "year") return "every year";
  return "every month";
}

export function applyOverride(product: Product, items: CatalogItemOverride[]): Product {
  const ov = items.find((item) => item.productKey === product.id);
  if (!ov) return product;
  return {
    ...product,
    shortDescription: ov.shortDescription?.trim() || product.shortDescription,
    longDescription: ov.longDescription?.trim() || product.longDescription,
    features: ov.features?.length ? ov.features : product.features,
  };
}

export function packageToProduct(section: PublicSection, pkg: PublicPackage): Product {
  const tier =
    pkg.tier === "pro" || pkg.tier === "premium" || pkg.tier === "standard"
      ? (pkg.tier as ProductTier)
      : undefined;
  return {
    id: pkg.id,
    slug: pkg.id,
    name: pkg.name,
    category: "tools" as ProductCategory,
    tier,
    priceUsd: pkg.priceUsd,
    shortDescription: pkg.shortDescription,
    longDescription: pkg.longDescription || pkg.shortDescription,
    features: pkg.features.length ? pkg.features : ["Included with this package"],
    seoTitle: `${pkg.name} | ExamHub`,
    seoDescription: pkg.shortDescription,
    seoKeywords: [section.title, pkg.name],
    sectionLabel: section.title,
    badge: tier || undefined,
  };
}
