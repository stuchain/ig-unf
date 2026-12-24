import { useEffect } from "react";
import { X } from "lucide-react";
import { useLeaving } from "../motion";
import { useStore } from "../state/useStore";

const NOTICE_MS = 8000;

/** Errors, results and questions. They float over the page, so nothing below them jumps when one comes or goes. */
export function Messages({ className }: { className: string }) {
  const { error, notice, view, confirming, current, accounts, dismissMessage } = useStore();
  const person = view === "review" && confirming && confirming === current ? accounts[confirming] : undefined;
  useEffect(() => {
    // "Checking…" stays until the check is over.
    if (!notice || notice.endsWith("…")) return;
    const timer = setTimeout(() => { if (useStore.getState().notice === notice) dismissMessage(); }, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, dismissMessage]);
  return <div className={`pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-2 px-6 ${className}`}>
    <Message text={notice} onDismiss={dismissMessage} />
    <Message urgent text={error} onDismiss={dismissMessage} />
    <Message urgent text={person ? `This is a ${person.closeFriend ? "close friend" : "favourite"}. Press the same button again if you are sure.` : undefined} />
  </div>;
}

function Message({ text, urgent = false, onDismiss }: { text?: string; urgent?: boolean; onDismiss?: () => void }) {
  const { shown, leaving } = useLeaving(text);
  if (!shown) return null;
  return <div role={urgent ? "alert" : "status"} className={`pointer-events-auto flex max-w-2xl items-center gap-3 rounded-3xl py-2.5 pl-5 text-sm font-medium shadow-lg shadow-black/15 ${onDismiss ? "pr-2.5" : "pr-5"} ${urgent ? "bg-ink text-paper" : "floating bg-paper"} ${leaving ? "sink" : urgent ? "nudge" : "pop"}`}>
    <span className="min-w-0 [overflow-wrap:anywhere]">{shown}</span>
    {onDismiss ? <button type="button" aria-label="Dismiss" onClick={onDismiss} className={`shrink-0 rounded-full p-1.5 transition-colors ${urgent ? "outline-paper hover:bg-paper/20" : "hover:bg-fog"}`}><X size={16} /></button> : null}
  </div>;
}
