import { api } from "./api";
import { playIcon } from "./components/ActionIcon";
import { animate, motionLevel } from "./motion";

/**
 * The profile is poured into the button you pressed, and comes back out of it on Undo.
 * It is a picture of the Instagram page, bent on the graphics card. The page itself is not touched.
 */

/** Long enough for a slow computer. After that the next person is worth more than the movement. */
const PICTURE_MS = 350;
const HOLD_MS = 2500;
const FADE_MS = 180;
/** On the way back the button is done long before the profile is. */
const LETS_GO_MS = 300;
const LOOKS = { medium: { ms: 460, ripple: 2.5 }, lots: { ms: 680, ripple: 9 } };
const COLUMNS = 24;
const ROWS = 160;
/** How far each layer of the shadow reaches, in pixels. */
const SHADOW = [2, 4, 7, 11, 16, 22, 29];

interface Flight {
  texture: WebGLTexture;
  from: DOMRect;
  to: { x: number; y: number };
  ripple: number;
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
let stage: ReturnType<typeof createStage> | undefined;

/** Takes a picture of the profile before it is replaced. The result pours it into the button with that shortcut. */
export async function takePicture(username: string): Promise<(shortcut: string) => void> {
  const { element, ready } = pane;
  const onlyIcon = (shortcut: string) => playIcon(findButton(shortcut));
  if (!element || !ready || motionLevel() === "little") return onlyIcon;
  const timeout = new Promise<null>((resolve) => { setTimeout(() => resolve(null), PICTURE_MS); });
  const taken = api.takePicture().then((jpeg) => (jpeg ? createImageBitmap(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" })) : null)).catch(() => null);
  const picture = await Promise.race([taken, timeout]);
  if (!picture) return onlyIcon;
  return (shortcut) => {
    last?.picture.close();
    last = { username, picture, from: element.getBoundingClientRect(), shortcut };
    if (!fly(false)) onlyIcon(shortcut);
  };
}

/** Undo: the same profile comes back out of the button, and stays until the page itself is there again. */
export function bringBack(username: string): void {
  if (last?.username !== username) return;
  if (pane.element) last.from = pane.element.getBoundingClientRect();
  fly(true);
}

/** Someone else is on screen now, so a profile that came back must not stay in front of them. */
export function letGo(): void {
  for (const flight of flights) if (flight.back) flight.fading ??= performance.now();
  coverPane(false);
}

/** The page itself waits out of sight while its picture comes back. Only clipped, so it keeps the keyboard. */
function coverPane(covered: boolean): void {
  if (pane.element) pane.element.style.clipPath = covered ? "inset(100%)" : "";
}

export function stopGenie(): void {
  for (const { texture } of flights) stage?.free(texture);
  flights = [];
}

const findButton = (shortcut: string) => document.querySelector(`[data-shortcut="${shortcut}"]`) ?? document.querySelector('[role="group"] button');

/** False when there is nothing to show it with. */
function fly(back: boolean): boolean {
  const level = motionLevel();
  if (!last || level === "little" || !last.from.width) return false;
  const button = findButton(last.shortcut);
  if (!button) return false;
  if (stage === undefined) stage = createStage();
  if (!stage) return false;
  // Into the icon, where the button has one, and into the open top of the trash can.
  const target = (button.querySelector("svg") ?? button).getBoundingClientRect();
  const { ms, ripple } = LOOKS[level];
  document.body.append(stage.canvas);
  if (!flights.length) requestAnimationFrame(draw);
  flights.push({
    texture: stage.upload(last.picture), from: last.from, to: { x: target.x + target.width / 2, y: target.y + target.height * (button.querySelector('[data-action-icon="unfollow"]') ? 0.38 : 0.5) },
    ripple, clock: stage.canvas.animate([], { duration: ms, fill: "forwards" }), button, back
  });
  playIcon(button, back ? LETS_GO_MS : ms);
  if (back) { gulp(button); coverPane(true); }
  return true;
}

/** The button swallows, or lets go. */
function gulp(button: Element): void {
  animate(button, [{ transform: "scale(1)", easing: "ease-out" }, { transform: "scale(1.08, 1.14)", offset: 0.14 }, { transform: "scale(1)" }]);
  // The icons that play along have their own answer.
  animate(button.querySelector("svg:not([data-action-icon])"), [{ transform: "scale(1)", easing: "ease-out" }, { transform: "scale(1.5)", offset: 0.14 }, { transform: "scale(1)" }]);
}

function draw(now: number): void {
  if (!stage) return;
  const { canvas, clear, bend, free } = stage;
  clear();
  flights = flights.filter((flight) => {
    const { clock, back, button, texture } = flight;
    const passed = clock.effect?.getComputedTiming().progress ?? 1;
    if (passed === 1) {
      if (!back) gulp(button);
      flight.arrived ??= now;
      if (!back || pane.ready || now - flight.arrived > HOLD_MS) {
        flight.fading ??= now;
        if (back) coverPane(false);
      }
    }
    const alpha = flight.fading === undefined ? 1 : 1 - (now - flight.fading) / FADE_MS;
    if ((passed === 1 && !back) || alpha <= 0) { free(texture); return false; }
    bend(flight, back ? 1 - passed : passed, Math.min(1, alpha));
    return true;
  });
  if (flights.length) requestAnimationFrame(draw); else canvas.remove();
}

const VERTEX = `
attribute vec2 at;
uniform vec4 from; uniform vec2 to; uniform vec2 view; uniform float p; uniform float ripple; uniform float reach;
varying vec3 row; varying float down; varying float narrow;
void main() {
  float squeeze = clamp(p / 0.5, 0.0, 1.0);
  squeeze = squeeze * squeeze * (3.0 - 2.0 * squeeze);
  float slide = pow(clamp((p - 0.16) / 0.84, 0.0, 1.0), 1.8);
  float way = to.y - from.y;
  // First the bottom reaches for the button, then the whole page follows it down the funnel.
  float y = min(at.y * mix(from.w, way, squeeze) + slide * way * 1.02, way);
  float u = clamp(y / way, 0.0, 1.0);
  narrow = pow(u * u * (3.0 - 2.0 * u), 1.1) * squeeze;
  float wave = sin(y / 85.0 - p * 15.0) * ripple * squeeze * (1.0 - u) * (1.0 - slide);
  float far = reach * (1.0 - 0.75 * narrow);
  float left = mix(from.x, to.x - 3.5, narrow) + wave - far;
  float right = mix(from.x + from.z, to.x + 3.5, narrow) + wave * 0.6 + far;
  float x = mix(left, right, at.x);
  row = vec3(x, left, right);
  down = at.y;
  gl_Position = vec4(x / view.x * 2.0 - 1.0, 1.0 - (from.y + y + reach * 0.4 * (1.0 - u)) / view.y * 2.0, 0.0, 1.0);
}`;
const FRAGMENT = `
precision highp float; // the same as in the first program, or they do not fit together
uniform sampler2D page; uniform float alpha; uniform float shadow; uniform float p;
varying vec3 row; varying float down; varying float narrow;
void main() {
  if (shadow > 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, shadow * alpha); return; }
  // Measured along the row for every pixel, so straight lines in the picture bend smoothly.
  vec2 spot = vec2((row.x - row.y) / (row.z - row.y), down);
  // Rounder where it is narrow: darker along the edges, with a soft light to the left of the middle.
  float across = spot.x * 2.0 - 1.0;
  float bent = min(1.0, p * 5.0) * (0.25 + 0.75 * narrow);
  vec3 color = texture2D(page, spot).rgb * (1.0 - 0.34 * bent * pow(abs(across), 3.0));
  color += 0.16 * bent * (1.0 - smoothstep(0.0, 0.35, abs(across + 0.4)));
  gl_FragColor = vec4(min(color, 1.0) * alpha, alpha);
}`;

/** One canvas over the whole window, so the profile can leave its own place. Null where the computer can't draw it: then the next person simply appears. */
function createStage() {
  const canvas = document.createElement("canvas");
  canvas.className = "pointer-events-none fixed inset-0 z-20 h-full w-full";
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.genie = "";
  const gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: true });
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
  canvas.addEventListener("webglcontextlost", () => { flights = []; canvas.remove(); stage = undefined; });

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
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [from, to, view, p, ripple, reach, alpha, shadow] = ["from", "to", "view", "p", "ripple", "reach", "alpha", "shadow"].map(uniform);

  return {
    canvas,
    upload(picture: ImageBitmap): WebGLTexture {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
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
      gl.uniform2f(to, flight.to.x, flight.to.y);
      gl.uniform2f(view, window.innerWidth, window.innerHeight);
      gl.uniform1f(p, progress);
      gl.uniform1f(ripple, flight.ripple);
      gl.uniform1f(alpha, opacity);
      const layer = (size: number, dark: number) => {
        gl.uniform1f(reach, size);
        gl.uniform1f(shadow, dark);
        gl.drawArrays(gl.TRIANGLES, 0, corners.length / 2);
      };
      for (const size of SHADOW) layer(size, 0.028 * Math.min(1, progress * 6) || 0.0001);
      layer(0, 0);
    }
  };
}
