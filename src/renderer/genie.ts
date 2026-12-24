import { api } from "./api";
import { playIcon } from "./components/ActionIcon";
import { animate, motionLevel } from "./motion";

/**
 * The profile lifts off like a sheet of paper and slides into the button you pressed. Undo brings it back out.
 * When you decide fast, only the icon plays and the pages change with a short fade, because a whole screen that moves every second is tiring.
 * It is a picture of the Instagram page, bent on the graphics card. The page itself is not touched.
 */

/** Long enough for a slow computer. After that the next person is worth more than the movement. */
const PICTURE_MS = 350;
/** Sooner than this after the last person counts as fast. The picture is then only for Undo, so it is waited for less. */
const FAST_MS = 2000;
const FAST_PICTURE_MS = 120;
const HOLD_MS = 2500;
const FADE_MS = 180;
/** On the way back the button is done long before the profile is. */
const LETS_GO_MS = 300;
const FLIGHT_MS = { medium: 440, lots: 560 };
/** The icon answers just after the profile is in. */
const ICON_AFTER_MS = 40;
/** Inside the round ends of the button. */
const SLOT_INSET = 14;
const COLUMNS = 24;
const ROWS = 160;
/** How far each layer of the shadow reaches, in pixels. Many thin ones look like one soft one. */
const SHADOW = [1, 3, 6, 10, 15, 21, 28, 36];

interface Flight {
  texture: WebGLTexture;
  picture: ImageBitmap;
  from: DOMRect;
  /** The slot it slides into: as wide as the button, at the edge above it. */
  slot: { left: number; right: number; y: number };
  clock: Animation;
  button: Element;
  /** Out of the button instead of into it. */
  back: boolean;
  arrived?: number;
  fading?: number;
}

/** The Instagram page on screen, and whether it has loaded. Kept up to date by the pane. */
export const pane: { element: HTMLElement | null; ready: boolean } = { element: null, ready: false };

/** Kept for Undo. */
let last: { username: string; picture: ImageBitmap; from: DOMRect; shortcut: string } | null = null;
let flights: Flight[] = [];
let drawing = false;
let lastLeft = -Infinity;
/** Goes up with every other person on screen, so a late start notices that it is too late. */
let turn = 0;
let stage: ReturnType<typeof createStage> | undefined;

/** Takes a picture of the profile before it is replaced. The result sends it into the button with that shortcut. */
export async function takePicture(username: string): Promise<(shortcut: string) => void> {
  const { element, ready } = pane;
  const fast = performance.now() - lastLeft < FAST_MS;
  const onlyIcon = (shortcut: string) => { lastLeft = performance.now(); playIcon(findButton(shortcut)); };
  if (!element || !ready || motionLevel() === "little") return onlyIcon;
  const timeout = new Promise<null>((resolve) => { setTimeout(() => resolve(null), fast ? FAST_PICTURE_MS : PICTURE_MS); });
  const taken = api.takePicture().then((jpeg) => (jpeg ? createImageBitmap(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" })) : null)).catch(() => null);
  const picture = await Promise.race([taken, timeout]);
  if (!picture) return onlyIcon;
  return (shortcut) => {
    last?.picture.close();
    last = { username, picture, from: place() ?? element.getBoundingClientRect(), shortcut };
    if (fast || !fly(false)) onlyIcon(shortcut); else lastLeft = performance.now();
  };
}

/** Undo: the same profile comes back out of the button, and stays until the page itself is there again. */
export function bringBack(username: string): void {
  const mine = turn;
  // The buttons and the page may only be there again after the next frame, for example after the last person.
  requestAnimationFrame(() => { if (mine === turn && last?.username === username) fly(true); });
}

/** Someone else is on screen now, so a profile that came back must not stay in front of them. */
export function letGo(): void {
  turn++;
  for (const flight of flights) if (flight.back) flight.fading ??= performance.now();
  coverPane(false);
  if (pane.element) pane.element.style.animation = "";
}

/** Where the page is, also while the page itself is still growing to its full size. */
const place = () => pane.element?.parentElement?.getBoundingClientRect();

/** The page itself waits out of sight while its picture comes back. Only clipped, so it keeps the keyboard. */
function coverPane(covered: boolean): void {
  if (!pane.element) return;
  pane.element.style.clipPath = covered ? "inset(100%)" : "";
  // Its picture has already come in, so the page doesn't do that again.
  if (covered) pane.element.style.animation = "none";
}

export function stopGenie(): void {
  for (const { texture } of flights) stage?.free(texture);
  flights = [];
}

const findButton = (shortcut: string) => document.querySelector(`[data-shortcut="${shortcut}"]`) ?? document.querySelector('[role="group"] button');

/** False when there is nothing to show it with. */
function fly(back: boolean): boolean {
  const level = motionLevel();
  const from = back ? place() ?? last?.from : last?.from;
  if (!last || level === "little" || !from?.width) return false;
  const button = findButton(last.shortcut);
  if (!button) return false;
  if (stage === undefined) stage = createStage();
  if (!stage) return false;
  const ms = FLIGHT_MS[level];
  document.body.append(stage.canvas);
  const clock = stage.canvas.animate([], { duration: ms, fill: "forwards" });
  if (back) {
    // Undo while it is still on its way in: it turns around where it is.
    const away = flights.findIndex((flight) => !flight.back && flight.picture === last?.picture);
    const [flight] = away < 0 ? [] : flights.splice(away, 1);
    if (flight) { clock.currentTime = ms * (1 - (flight.clock.effect?.getComputedTiming().progress ?? 1)); stage.free(flight.texture); }
  }
  flights.push({ texture: stage.upload(last.picture), picture: last.picture, from, slot: slotOf(button, from), clock, button, back });
  if (!drawing) { drawing = true; requestAnimationFrame(draw); }
  playIcon(button, back ? LETS_GO_MS : ms + ICON_AFTER_MS);
  if (back) { gulp(button); coverPane(true); }
  return true;
}

function slotOf(button: Element, from: DOMRect): Flight["slot"] {
  const { left, right } = button.getBoundingClientRect();
  return { left: left + SLOT_INSET, right: right - SLOT_INSET, y: from.bottom };
}

// Half way in, there is no right place for it any more. One that came back stays on its page instead.
window.addEventListener("resize", () => {
  for (const { back, texture } of flights) if (!back) stage?.free(texture);
  flights = flights.filter(({ back }) => back);
});

/** The button swallows, or lets go. */
function gulp(button: Element): void {
  animate(button, [{ transform: "scale(1)", easing: "ease-out" }, { transform: "scale(1.03)", offset: 0.14 }, { transform: "scale(1)" }]);
  // The icons that play along have their own answer.
  animate(button.querySelector("svg:not([data-action-icon])"), [{ transform: "scale(1)", easing: "ease-out" }, { transform: "scale(1.2)", offset: 0.14 }, { transform: "scale(1)" }]);
}

function draw(now: number): void {
  if (!stage) { drawing = false; return; }
  const { canvas, clear, bend, free } = stage;
  clear();
  flights = flights.filter((flight) => {
    const { clock, back, button, texture } = flight;
    const passed = clock.effect?.getComputedTiming().progress ?? 1;
    if (passed === 1) {
      if (!back) gulp(button);
      flight.arrived ??= now;
      if (back && flight.fading === undefined && (pane.ready || now - flight.arrived > HOLD_MS)) {
        flight.fading = now;
        coverPane(false);
        // A page that is this late comes in by itself, like any other.
        if (!pane.ready && pane.element) pane.element.style.animation = "";
      }
    }
    // The window or the list may have changed size while it waits for the page.
    const rect = back && flight.fading === undefined ? place() : undefined;
    if (rect?.width) { flight.from = rect; flight.slot = slotOf(button, rect); }
    const progress = back ? 1 - passed : passed;
    const alpha = flight.fading === undefined ? 1 : 1 - (now - flight.fading) / FADE_MS;
    if (alpha <= 0 || (passed === 1 && !back)) { free(texture); return false; }
    bend(flight, progress, Math.min(1, Math.max(0, alpha)));
    return true;
  });
  if (flights.length) requestAnimationFrame(draw); else { drawing = false; canvas.remove(); }
}

const VERTEX = `
attribute vec2 at;
uniform vec4 from; uniform vec3 slot; uniform vec2 view; uniform float p; uniform float reach;
varying vec3 row; varying float down; varying float toSlot; varying float lift;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
void main() {
  // It lifts off, its lower end finds the slot, and then its own weight takes it down, faster and faster.
  lift = ease(p / 0.25);
  float squeeze = ease((p - 0.04) / 0.56);
  float slide = pow(clamp((p - 0.18) / 0.82, 0.0, 1.0), 2.0);
  float inset = from.z * 0.014 * lift;
  float top = from.y + inset;
  float way = slot.z - top;
  float y = min(at.y * mix(from.w - 2.0 * inset, way, squeeze) + slide * way * 1.01, way);
  float u = clamp(y / way, 0.0, 1.0);
  float narrow = ease(u) * squeeze;
  float far = reach * lift * (1.0 - 0.7 * narrow);
  float left = mix(from.x + inset, slot.x, narrow) - far;
  float right = mix(from.x + from.z - inset, slot.y, narrow) + far;
  float x = mix(left, right, at.x);
  row = vec3(x, left, right);
  down = at.y;
  toSlot = way - y;
  gl_Position = vec4(x / view.x * 2.0 - 1.0, 1.0 - (top + y + far * 0.5 * (1.0 - u)) / view.y * 2.0, 0.0, 1.0);
}`;
const FRAGMENT = `
precision highp float; // the same as in the first program, or they do not fit together
uniform sampler2D page; uniform vec4 from; uniform float p; uniform float reach; uniform float alpha; uniform float shadow;
varying vec3 row; varying float down; varying float toSlot; varying float lift;
void main() {
  // Measured along the row for every pixel, so straight lines in the picture bend smoothly.
  float wide = row.z - row.y;
  vec2 spot = vec2((row.x - row.y) / wide, down);
  // Round corners once it is off the ground.
  float radius = (14.0 + reach) * lift + 0.01;
  vec2 corner = radius - vec2(min(row.x - row.y, row.z - row.x), min(down, 1.0 - down) * from.w);
  float inside = corner.x > 0.0 && corner.y > 0.0 ? 1.0 - smoothstep(radius - 1.0, radius, length(corner)) : 1.0;
  if (shadow > 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, shadow * inside * alpha); return; }
  // It curves away a little where it is narrow, and is in the shade where it goes in.
  float bent = lift * (1.0 - wide / from.z);
  float light = 1.0 - 0.13 * bent * pow(abs(spot.x * 2.0 - 1.0), 2.5) - 0.2 * lift * smoothstep(0.1, 0.5, p) * exp(-toSlot / 16.0);
  gl_FragColor = vec4(texture2D(page, spot).rgb * light, 1.0) * inside * alpha;
}`;

/** One canvas over the whole window, so the profile can leave its own place. Null where the computer can't draw it: then the next person simply appears. */
function createStage() {
  const canvas = document.createElement("canvas");
  canvas.className = "pointer-events-none fixed inset-0 z-20 h-full w-full";
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.genie = "";
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  // After the computer sleeps or changes graphics card, a new canvas is made for the next person.
  canvas.addEventListener("webglcontextlost", () => { flights = []; canvas.remove(); stage = undefined; coverPane(false); });

  const corners: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const [x, y, right, bottom] = [column / COLUMNS, row / ROWS, (column + 1) / COLUMNS, (row + 1) / ROWS];
      corners.push(x, y, right, y, x, bottom, right, y, right, bottom, x, bottom);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const sharper = gl.getExtension("EXT_texture_filter_anisotropic");
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [from, slot, view, p, reach, alpha, shadow] = ["from", "slot", "view", "p", "reach", "alpha", "shadow"].map(uniform);

  return {
    canvas,
    upload(picture: ImageBitmap): WebGLTexture {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      // Stays sharp and calm where it is squeezed, instead of flickering.
      gl.generateMipmap(gl.TEXTURE_2D);
      if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return texture;
    },
    free: (texture: WebGLTexture) => gl.deleteTexture(texture),
    clear(): void {
      const [width, height] = [Math.round(window.innerWidth * devicePixelRatio), Math.round(window.innerHeight * devicePixelRatio)];
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    bend(flight: Flight, progress: number, opacity: number): void {
      const rect = flight.from;
      gl.bindTexture(gl.TEXTURE_2D, flight.texture);
      gl.uniform4f(from, rect.x, rect.y, rect.width, rect.height);
      gl.uniform3f(slot, flight.slot.left, flight.slot.right, flight.slot.y);
      gl.uniform2f(view, window.innerWidth, window.innerHeight);
      gl.uniform1f(p, progress);
      gl.uniform1f(alpha, opacity);
      const layer = (size: number, dark: number) => {
        gl.uniform1f(reach, size);
        gl.uniform1f(shadow, dark);
        gl.drawArrays(gl.TRIANGLES, 0, corners.length / 2);
      };
      for (const size of SHADOW) layer(size, 0.02 * Math.min(1, progress * 5) || 0.0001);
      layer(0, 0);
    }
  };
}
