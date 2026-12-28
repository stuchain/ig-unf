import { motionLevel } from "../motion";

/**
 * The icons on Keep, Unfollow, Mute and Ask later. At rest they are the dot, the ring, the line and the three dots used everywhere in the app.
 * When the button is used, the dot is a heart for a moment, the ring a trash can, the line a sound that goes quiet, and the three dots a clock.
 */
type Icon = "keep" | "unfollow" | "mute" | "later";

/** Without a profile that pours in, the trash can shuts after this long, in seconds. */
const ALONE = 0.62;
const AFTER = 1.1;

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** 0 to 1, a little too far and back. `period` in seconds. */
function spring(t: number, period: number, damping: number): number {
  if (t <= 0) return 0;
  const speed = (2 * Math.PI) / period;
  const swing = speed * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * speed * t) * (Math.cos(swing * t) + ((damping * speed) / swing) * Math.sin(swing * t));
}
/** 0 to 0, with a few smaller and smaller swings. */
const wobble = (t: number, period: number, damping: number) =>
  (t <= 0 ? 0 : Math.exp((-damping * 2 * Math.PI * t) / period) * Math.sin((2 * Math.PI * t) / period));
const thereAndBack = (t: number, from: number, to: number, period = 0.45) => (t < to ? spring(t - from, 0.4, 0.62) : 1 - spring(t - to, period, 0.75));

type Outline = (angle: number) => [number, number];
const POINTS = 72;
const circle = (radius: number): Outline => (a) => [10 + Math.sin(a) * radius, 10 - Math.cos(a) * radius];
const heart: Outline = (a) => [10 + 8.96 * Math.sin(a) ** 3, 9.6 - 0.56 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
/** A box with round corners, a little narrower at the bottom. */
const can: Outline = (a) => {
  const [x, y] = [Math.sin(a), -Math.cos(a)];
  const far = 1 / (Math.abs(x / 5.9) ** 8 + Math.abs(y / 6.2) ** 8) ** (1 / 8);
  return [10 + x * far * (1 - 0.05 * ((y * far) / 6.2 + 1)), 12.6 + y * far];
};
function between(first: Outline, second: Outline, p: number): string {
  const points = Array.from({ length: POINTS }, (_, i) => {
    const angle = (i / POINTS) * Math.PI * 2;
    const [a, b] = [first(angle), second(angle)];
    return `${mix(a[0], b[0], p).toFixed(2)} ${mix(a[1], b[1], p).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}

const LINE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
/** Wider and lower, or narrower and taller, standing on the ground. */
const squash = (by: number, inside: string) => `<g transform="translate(10 19) scale(${1 + by} ${1 - by}) translate(-10 -19)">${inside}</g>`;

/** The icon `t` seconds after its button was used. The profile has arrived at `landing`. `alone` when none is on its way. */
const DRAW: Record<Icon, (t: number, landing: number, alone: boolean) => string> = {
  keep(t, landing) {
    const size = 1 + 0.2 * wobble(t - landing + 0.08, 0.36, 0.18);
    return `<g transform="translate(10 10) scale(${size}) translate(-10 -10)"><path d="${between(circle(8), heart, thereAndBack(t, 0.05, landing + 0.55))}" fill="currentColor"/></g>`;
  },
  mute(t, landing) {
    const loud = 4.6 * smooth(part(t, 0, 0.16)) * (1 - smooth(part(t, landing - 0.1, landing + 0.45)));
    const points = Array.from({ length: 41 }, (_, i) => {
      const x = 3 + i * 0.35;
      return `${x.toFixed(2)} ${(10 + Math.sin(x * 1.05 - t * 16) * loud * Math.sin(((x - 3) / 14) * Math.PI)).toFixed(2)}`;
    });
    return `<path d="M${points.join("L")}" ${LINE} stroke-width="${mix(3.6, 2.4, clamp(loud / 3))}"/>`;
  },
  later(t, landing) {
    const shape = clamp(thereAndBack(t, 0.02, landing + 0.5), 0, 1.1);
    const shown = clamp(shape);
    // The outer dots move apart and become the rim, and the middle one holds the hands.
    const outer = [-1, 1].map((side) => `<circle cx="${10 + side * mix(6.2, 7.4, shape)}" cy="10" r="${mix(2.1, 1.2, shown)}" fill="currentColor"/>`).join("");
    const turned = 360 * smooth(part(t, 0.12, landing + 0.4));
    return `${outer}<circle cx="10" cy="10" r="${mix(2.1, 1.2, shown)}" fill="currentColor"/>
      <g opacity="${smooth(shown)}"><circle cx="10" cy="10" r="7.4" ${LINE} stroke-width="2.4"/>
      <path d="M10 10V5.8" ${LINE} stroke-width="2" transform="rotate(${turned} 10 10)"/><path d="M10 10H12.8" ${LINE} stroke-width="2" transform="rotate(${turned / 12} 10 10)"/></g>`;
  },
  unfollow(t, landing, alone) {
    const shape = thereAndBack(t, 0.02, landing + 0.5);
    const lid = clamp(thereAndBack(t, 0.1, landing + 0.46), 0, 1.2);
    const open = thereAndBack(t, 0.14, landing + 0.02, 0.3);
    const fall = part(t, 0.3, landing - 0.02);
    return squash(0.12 * wobble(t - landing - 0.04, 0.3, 0.3), `<path d="${between(circle(7.4), can, shape)}" ${LINE} stroke-width="${mix(2.6, 2, clamp(shape))}"/>
      <path d="M8 10v5.4M12 10v5.4" ${LINE} stroke-width="1.6" opacity="${t > landing ? clamp(shape * 1.4 - 0.6) : 0}"/>
      <g opacity="${clamp(lid)}" transform="rotate(${-open * 58} 3 5.4) translate(10 0) scale(${lid} 1) translate(-10 0)"><path d="M2.6 5.4H17.4M7.6 5.2V3.4Q7.6 2.6 8.4 2.6H11.6Q12.4 2.6 12.4 3.4V5.2" ${LINE} stroke-width="2"/></g>`)
      + (alone && fall > 0 && fall < 1 ? `<circle cx="${mix(21, 10.5, clamp(fall * 1.2))}" cy="${mix(-7, 13, fall ** 1.8)}" r="2.3" fill="currentColor"/>` : "");
  }
};
const AT_REST = Object.fromEntries((Object.keys(DRAW) as Icon[]).map((icon) => [icon, { __html: DRAW[icon](0, 1, false) }])) as Record<Icon, { __html: string }>;

export function ActionIcon({ icon }: { icon: Icon }) {
  return <svg data-action-icon={icon} aria-hidden viewBox="0 0 20 20" className="h-[18px] w-[18px] shrink-0" dangerouslySetInnerHTML={AT_REST[icon]} />;
}

const playing = new WeakMap<Element, Animation>();

/** Plays the icon on a button. `landingMs` is how long the profile takes to get there, if one is on its way. */
export function playIcon(button: Element | null, landingMs?: number): void {
  const svg = button?.querySelector("[data-action-icon]");
  if (!svg || motionLevel() === "little") return;
  const icon = svg.getAttribute("data-action-icon") as Icon;
  const landing = landingMs === undefined ? ALONE : landingMs / 1000;
  // An empty animation is the clock, so this keeps the same time as everything else that moves.
  const clock = svg.animate([], { duration: (landing + AFTER) * 1000 });
  playing.get(svg)?.cancel();
  playing.set(svg, clock);
  const step = () => {
    if (playing.get(svg) !== clock) return;
    const done = clock.playState !== "running" || !svg.isConnected;
    svg.innerHTML = done ? AT_REST[icon].__html : DRAW[icon](Number(clock.currentTime) / 1000, landing, landingMs === undefined);
    if (!done) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
