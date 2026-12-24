import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MotionLevel } from "../shared/types";

const LEAVE_MS = 130;
const COUNT_MS = 700;

/** How much the app moves now. A computer that is set to reduce motion always wins. */
export function motionLevel(): MotionLevel {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "little";
  return (document.documentElement.dataset.motion as MotionLevel | undefined) ?? "medium";
}

/** Plays a movement from code, at the same pace as the movements in styles.css. */
export function animate(element: Element | null | undefined, frames: Keyframe[], delay = 0): void {
  if (!element || motionLevel() === "little") return;
  const style = getComputedStyle(document.documentElement);
  element.animate(frames, { duration: parseFloat(style.getPropertyValue("--pace")), easing: style.getPropertyValue("--spring"), delay });
}

/** Things in a row come in one after the other. Far down it makes no difference, so the wait stops growing. */
export const inTurn = (index: number) => ({ "--turn": Math.min(index, 14) }) as CSSProperties;

/** Keeps something on screen for a moment after it is gone, so it can leave instead of blink out. */
export function useLeaving<T>(value: T | null | undefined): { shown: T | null; leaving: boolean } {
  const [last, setLast] = useState<T | null>(value ?? null);
  useEffect(() => {
    if (value != null) { setLast(value); return; }
    const timer = setTimeout(() => setLast(null), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return { shown: value ?? last, leaving: value == null && last != null };
}

/** Counts up to a number when it first appears, and on to the next one when it changes. */
export function useCountUp(value: number): number {
  const [shown, setShown] = useState(() => (motionLevel() === "lots" ? 0 : value));
  const from = useRef(shown);
  useEffect(() => {
    let start: number | undefined;
    const first = from.current;
    let frame = 0;
    const step = (now: number) => {
      start ??= now;
      const left = motionLevel() === "lots" ? Math.max(0, 1 - (now - start) / COUNT_MS) : 0;
      from.current = Math.round(value + (first - value) * left ** 4);
      setShown(from.current);
      if (left) frame = requestAnimationFrame(step);
    };
    if (first !== value) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** A shortcut presses its button, so the screen answers the same way as to a click. */
export function showPress(key: string): void {
  animate(document.querySelector(`[data-shortcut="${key.toUpperCase()}"]:enabled`), [{ transform: "scale(1)", easing: "ease-out" }, { transform: "scale(0.9)", offset: 0.12 }, { transform: "scale(1)" }]);
}

/** The whole window changes at once, spreading from the place where you asked for it. */
export async function spreadFrom(element: Element | null, change: () => Promise<void>): Promise<void> {
  if (!element || motionLevel() === "little") return change();
  const { x, y, width, height } = element.getBoundingClientRect();
  const [left, top] = [x + width / 2, y + height / 2];
  const radius = Math.hypot(Math.max(left, innerWidth - left), Math.max(top, innerHeight - top));
  let failure: unknown;
  const transition = document.startViewTransition(() => change().catch((error: unknown) => { failure = error; }));
  await transition.ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0 at ${left}px ${top}px)`, `circle(${radius}px at ${left}px ${top}px)`] },
      { duration: motionLevel() === "lots" ? 800 : 450, easing: "cubic-bezier(0.5, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" });
  }).catch(() => undefined);
  await transition.updateCallbackDone;
  if (failure) throw failure;
}
