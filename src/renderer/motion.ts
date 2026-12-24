import { useEffect, useState } from "react";

const LEAVE_MS = 130;
const MOVE: KeyframeAnimationOptions = { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" };

/** Plays a movement from code, unless the computer is set to reduce motion. */
export function animate(element: Element | null | undefined, frames: Keyframe[]): void {
  if (element && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) element.animate(frames, MOVE);
}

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

/** A shortcut presses its button, so the screen answers the same way as to a click. */
export function showPress(key: string): void {
  animate(document.querySelector(`[data-shortcut="${key.toUpperCase()}"]:enabled`), [{ transform: "scale(1)" }, { transform: "scale(0.94)", offset: 0.3 }, { transform: "scale(1)" }]);
}
