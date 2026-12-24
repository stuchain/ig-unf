import { useEffect, useState } from "react";
import { inTurn } from "../motion";
import { useStore } from "../state/useStore";

const TUMBLE_MS = 1200;

/** The name of the current person. With a lot of animation its letters drop in while the previous name drops out. */
export function Name({ username }: { username: string }) {
  const motion = useStore((s) => s.motion);
  const [{ now, before }, setNames] = useState({ now: username, before: "" });
  const [settled, setSettled] = useState(false);
  if (now !== username) { setNames({ now: username, before: now }); setSettled(false); }
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), TUMBLE_MS);
    return () => clearTimeout(timer);
  }, [username]);
  if (motion !== "lots" || settled) return <span key={username} className={settled ? "" : "rise"}>{username}</span>;
  return <span key={username} className="relative [clip-path:inset(-0.06em_-1em)]">
    <span className="sr-only">{username}</span>
    <Letters text={username} className="drop-in" />
    <Letters text={before} className="drop-out" wrapper="absolute left-0 top-0 w-max max-w-full" />
  </span>;
}

function Letters({ text, className, wrapper }: { text: string; className: string; wrapper?: string }) {
  return <span aria-hidden className={wrapper}>{[...text].map((letter, i) => <span key={i} className={`inline-block ${className}`} style={inTurn(i)}>{letter}</span>)}</span>;
}

/** A number whose digits roll over when they change. */
export function Rolling({ value }: { value: string }) {
  return <>{[...value].map((digit, i) => <span key={`${value.length - i}${digit}`} className="roll inline-block">{digit}</span>)}</>;
}
