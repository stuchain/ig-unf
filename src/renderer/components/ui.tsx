import type { ButtonHTMLAttributes, ReactNode } from "react";

const STYLES = {
  primary: "bg-accent text-black hover:bg-accent/85",
  secondary: "bg-white/10 hover:bg-white/15",
  quiet: "text-slate-300 hover:bg-white/10",
  keep: "bg-emerald-700 hover:bg-emerald-600",
  remove: "bg-rose-800 hover:bg-rose-700",
  mute: "bg-amber-700 hover:bg-amber-600"
};

export function Button({ look = "secondary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof STYLES }) {
  return <button type="button" {...props}
    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 ${STYLES[look]} ${className}`} />;
}

export function Key({ children }: { children: ReactNode }) {
  return <kbd aria-hidden className="rounded bg-black/30 px-1.5 font-sans text-xs opacity-80">{children}</kbd>;
}

export function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <ul className="space-y-1 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
    {items.map((item) => <li key={item}>{item}</li>)}
  </ul>;
}

export function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return <div className="fixed inset-0 z-20 grid place-items-center overflow-auto bg-black/70 p-6">
    <section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-xl space-y-4 rounded-xl border border-white/15 bg-surface p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  </div>;
}

export const selectClass = "rounded-lg border border-white/15 bg-surface px-2 py-2 text-sm";
export const formatDate = (iso?: string) =>
  (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
