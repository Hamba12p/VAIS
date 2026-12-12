import type { ReactNode } from "react";
export const fieldClass = "mt-2 block w-full rounded-lg border border-[var(--s-input-border)] px-3 py-2 text-sm";
export const buttonClass = "s-button-primary inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-800 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50";
export function Panel({ children, title }: { children: ReactNode; title?: string }) {
  return <section className="s-panel rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-6">{title && <h2 className="mb-4 text-lg">{title}</h2>}{children}</section>;
}
