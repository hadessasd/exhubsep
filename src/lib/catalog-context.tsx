import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_PACKAGES, type Package } from "@/lib/data/catalog";

export type CatalogPackage = Package & { priceCents: number; highlighted?: boolean };

const fallback: CatalogPackage[] = DEFAULT_PACKAGES.map((p) => ({
  ...p,
  priceCents: Math.round(p.price * 100),
}));

const CatalogContext = createContext<CatalogPackage[]>(fallback);

export function CatalogProvider({
  packages,
  children,
}: {
  packages?: CatalogPackage[] | null;
  children: ReactNode;
}) {
  const list = packages && packages.length ? packages : fallback;
  return <CatalogContext.Provider value={list}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogPackage[] {
  return useContext(CatalogContext);
}

export function useCatalogPackage(tierOrSlug: string): CatalogPackage | undefined {
  const list = useCatalog();
  return list.find((p) => p.tier === tierOrSlug || p.slug === tierOrSlug);
}
