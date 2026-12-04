import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh w-full flex-col">
      <SiteHeader />
      <main className="w-full min-w-0 flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
