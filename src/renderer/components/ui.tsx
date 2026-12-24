import type { ButtonHTMLAttributes, ReactNode } from "react";

const STYLES = {
  primary: "bg-ink text-white hover:bg-black/80",
  secondary: "bg-fog hover:bg-line",
  quiet: "hover:bg-fog"
};

export function Button({ look = "secondary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof STYLES }) {
  return <button type="button" {...props}
    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40 ${STYLES[look]} ${className}`} />;
}

export function Key({ children }: { children: ReactNode }) {
  return <kbd aria-hidden className="font-sans text-xs font-medium opacity-70">{children}</kbd>;
}

export function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <ul className="space-y-1 rounded-2xl bg-fog p-4 text-sm font-medium">
    {items.map((item) => <li key={item}>{item}</li>)}
  </ul>;
}

export function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return <div className="fixed inset-0 z-20 grid place-items-center overflow-auto bg-black/40 p-6">
    <section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-xl space-y-4 rounded-[28px] bg-white p-8 shadow-2xl">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  </div>;
}

export const selectClass = "rounded-full border-0 bg-fog px-3 py-2 text-sm font-medium";
export const formatDate = (iso?: string) =>
  (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
