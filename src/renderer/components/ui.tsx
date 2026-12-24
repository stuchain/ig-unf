import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

const STYLES = {
  primary: "bg-ink text-paper hover:bg-ink/80",
  secondary: "bg-fog hover:bg-line",
  quiet: "hover:bg-fog"
};

/** A shortcut is shown on the button and lets the keyboard press it on screen. */
export function Button({ look = "secondary", shortcut, className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof STYLES; shortcut?: string }) {
  // Saving takes a few milliseconds, so the disabled look waits a little. Otherwise every decision would flicker.
  return <button type="button" {...props} data-shortcut={shortcut}
    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-[background-color,opacity,transform] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 disabled:delay-200 ${STYLES[look]} ${className}`}>
    {children}{shortcut ? <kbd aria-hidden className="font-sans text-xs font-medium opacity-70">{shortcut}</kbd> : null}
  </button>;
}

export function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <ul className="space-y-1 rounded-2xl bg-fog p-4 text-sm font-medium">
    {items.map((item) => <li key={item}>{item}</li>)}
  </ul>;
}

/** A real modal window: Tab stays inside, Escape closes it, and the page behind can't be used. */
export function Dialog({ title, leaving, onClose, children }: { title: string; leaving: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Closing it, rather than only removing it, gives the focus back to the button that opened it.
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={(event) => event.preventDefault()}
    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }}
    className={`m-auto w-[calc(100%-3rem)] max-w-xl space-y-4 floating rounded-3xl bg-paper p-8 text-ink shadow-2xl ${leaving ? "sink" : "rise"}`}>
    <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
    {children}
  </dialog>;
}

export const selectClass = "select rounded-full bg-fog py-2 pl-4 pr-8 text-sm font-medium transition-colors hover:bg-line disabled:opacity-40 disabled:delay-200";
export const inputClass = "rounded-full bg-fog px-4 py-2 text-sm font-medium placeholder:text-soft";
export const formatDate = (iso?: string) =>
  (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
