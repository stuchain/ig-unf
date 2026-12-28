import type { ReactNode } from "react";
import type { ListId } from "../../shared/lists";
import type { Account } from "../../shared/types";
import { isUnavailable, isWaiting } from "../../shared/lists";

function Svg({ width, children, className = "", label }: { width: number; children: ReactNode; className?: string; label?: string }) {
  return <svg viewBox={`0 0 ${width} 20`} className={`h-5 w-auto shrink-0 ${className}`} fill="none" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>{children}</svg>;
}

type DotKind = "full" | "ring" | "dashed" | "cross";

export function Dot({ x, kind }: { x: number; kind: DotKind }) {
  if (kind === "full") return <circle cx={x} cy={10} r={9} fill="currentColor" />;
  if (kind === "cross") return <path d={`M${x - 5} 5l10 10m0-10l-10 10`} stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />;
  return <circle cx={x} cy={10} r={7.7} stroke="currentColor" strokeWidth={2.6} strokeDasharray={kind === "dashed" ? "3.4 2.65" : undefined} />;
}

/** You follow them, they don't follow you. */
export function Logo({ className }: { className?: string }) {
  return <Svg width={41} className={className} label="ig-unf"><Dot x={10} kind="full" /><Dot x={31} kind="ring" /></Svg>;
}

/** The first dot is you, the second is them. */
const LIST_DOTS: Record<ListId, [DotKind, DotKind?]> = {
  notFollowingBack: ["full", "ring"],
  stoppedFollowingYou: ["full", "cross"],
  pending: ["dashed", "ring"],
  mutual: ["full", "full"],
  following: ["full"],
  unavailable: ["cross"]
};

export function ListDots({ id }: { id: ListId }) {
  const [you, them] = LIST_DOTS[id];
  return <Svg width={41} className="!h-7"><Dot x={10} kind={you} />{them ? <Dot x={31} kind={them} /> : null}</Svg>;
}

/** The same marks as on the buttons (see ActionIcon). */
export function DecisionDot({ account }: { account: Account }) {
  if (isUnavailable(account)) return <Svg width={20} className="!h-3"><Dot x={10} kind="cross" /></Svg>;
  if (account.decision === "keep") return <Svg width={20} className="!h-3"><Dot x={10} kind="full" /></Svg>;
  if (account.decision === "remove") return <Svg width={20} className="!h-3"><Dot x={10} kind="ring" /></Svg>;
  if (account.decision === "mute") return <Svg width={20} className="!h-3"><path d="M2 10h16" stroke="currentColor" strokeWidth={4} strokeLinecap="round" /></Svg>;
  if (isWaiting(account)) return <Svg width={20} className="!h-3">{[3, 10, 17].map((x) => <circle key={x} cx={x} cy={10} r={2.6} fill="currentColor" />)}</Svg>;
  return null;
}
