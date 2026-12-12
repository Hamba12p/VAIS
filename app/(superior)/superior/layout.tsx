import type { Metadata } from "next";
import "@/styles/superior.css";

export const metadata: Metadata = {
  title: { default: "Superior", template: "%s | Superior" },
  description: "Private project operations.",
  manifest: '/superior-manifest.webmanifest',
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

export default function SuperiorLayout({ children }: { children: React.ReactNode }) {
  return <div className="superior min-h-screen bg-[var(--s-bg)] font-display text-[var(--s-text)]">
    <a href="#superior-main" className="sr-only focus:not-sr-only focus:block focus:p-4">Skip to content</a>
    <header className="border-b border-[var(--s-border)] px-6 py-5">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <a href="/superior" className="text-xl font-semibold tracking-tight">Superior<span className="ml-3 text-xs font-normal uppercase tracking-widest text-[var(--s-muted)]">VAIS</span></a>
        <span className="text-xs uppercase tracking-widest text-[var(--s-muted)]">Private workspace</span>
      </div>
    </header>
    <main id="superior-main" tabIndex={-1} className="mx-auto max-w-7xl px-6 py-10">{children}</main>
  </div>;
}
