import type { MotionLevel } from "../../shared/types";
import { useStore } from "../state/useStore";

const LEVELS: { id: MotionLevel; label: string }[] = [{ id: "little", label: "Little" }, { id: "medium", label: "Medium" }, { id: "lots", label: "A lot" }];

/** Three stops. The full dot is where you are, and it moves the way the app will move. */
export function MotionSlider() {
  const { motion, setMotion } = useStore();
  const at = LEVELS.findIndex(({ id }) => id === motion);
  const choose = (index: number) => { if (index !== at) setMotion(LEVELS[index].id); };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return <div>
    <label className="flex items-center gap-4">Animations
      <span className="relative block h-9 w-60 text-ink">
        <span aria-hidden className="absolute inset-x-6 top-2 h-0.5 bg-line" />
        {LEVELS.map(({ id, label }, i) => <span key={id} aria-hidden className="absolute top-0 flex w-12 flex-col items-center gap-0.5" style={{ left: `${i * 40}%` }}>
          <span className="my-[3px] block h-3 w-3 rounded-full border-2 border-line bg-paper" />
          <span className={`text-xs transition-colors ${i === at ? "font-semibold" : "text-soft"}`}>{label}</span>
        </span>)}
        <input type="range" min={0} max={2} step={1} value={at} aria-valuetext={LEVELS[at].label} onChange={(event) => choose(Number(event.target.value))}
          className="peer absolute inset-x-3 top-0 m-0 h-full w-[calc(100%-1.5rem)] cursor-pointer opacity-0" />
        <span aria-hidden className="slider-dot pointer-events-none absolute left-0 top-0 flex w-12 justify-center rounded-full peer-active:[&>span]:scale-125 peer-focus-visible:[&>span]:outline peer-focus-visible:[&>span]:outline-2 peer-focus-visible:[&>span]:outline-offset-2 peer-focus-visible:[&>span]:outline-ink" style={{ transform: `translateX(${at * 6}rem)` }}>
          <span key={motion} className="slider-land block h-[18px] w-[18px] rounded-full bg-ink" />
        </span>
      </span>
    </label>
    {reduced ? <p className="mt-1 text-xs">Your computer is set to reduce motion, so the app stays on Little.</p> : null}
  </div>;
}
