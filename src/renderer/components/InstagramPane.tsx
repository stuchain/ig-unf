import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { pane as shownPane } from "../genie";
import { Dot } from "./Dots";

// React drops a plain boolean here, and without the attribute links that open a new window do nothing.
const allowPopups = { allowpopups: "true" as unknown as boolean };
/** Chromium's code for a page that was left before it had loaded. The next page is already on its way. */
const ABORTED = -3;

const pathOf = (url = "") => URL.parse(url)?.pathname ?? url;

/** The colour behind the page. Instagram sets it a moment after the page is ready, so it is asked for twice. */
const GROUND = `[document.body, document.documentElement].map((e) => e && getComputedStyle(e).backgroundColor).find((c) => c && !/, 0\\)$/.test(c)) || "rgb(255, 255, 255)"`;
const GROUND_AGAIN_MS = 600;
/** The answer comes from a web page, so nothing else is taken over. */
const PLAIN_COLOUR = /^rgba?\([\d., ]+\)$/;
const isLight = (colour: string) => { const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).map(Number); return red * 0.3 + green * 0.6 + blue * 0.1 > 140; };

/** Instagram inside the app. The main process limits what this page may open. */
export function InstagramPane({ url }: { url: string }) {
  const pane = useRef<HTMLElement>(null);
  // Starts over with every page asked for, also when it is one that was here before: another may have come in since.
  const [visit, setVisit] = useState({ url, arrived: false, ready: false });
  if (visit.url !== url) setVisit({ url, arrived: false, ready: false });
  const [ground, setGround] = useState<string>();
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    // A page from before can still come in or report that it is ready after you have moved on. Only the new page counts.
    asked.current.add(pathOf(url));
    let arrived = false;
    const change = (news: { arrived?: boolean; ready?: boolean }) => setVisit((now) => (now.url === url ? { ...now, ...news } : now));
    const onArrive = (event: Event) => {
      const { isMainFrame, url: page } = event as Event & { isMainFrame?: boolean; url?: string };
      if (!isMainFrame || (pathOf(page) !== pathOf(url) && asked.current.has(pathOf(page)))) return;
      arrived = true;
      change({ arrived });
    };
    const onReady = () => { if (arrived) change({ ready: true }); };
    const onFail = (event: Event) => {
      const { errorCode, isMainFrame } = event as Event & { errorCode?: number; isMainFrame?: boolean };
      if (isMainFrame && errorCode !== ABORTED) change({ ready: true });
    };
    element.addEventListener("load-commit", onArrive);
    element.addEventListener("dom-ready", onReady);
    element.addEventListener("did-fail-load", onFail);
    return () => {
      element.removeEventListener("load-commit", onArrive);
      element.removeEventListener("dom-ready", onReady);
      element.removeEventListener("did-fail-load", onFail);
    };
  }, [url]);
  const ready = visit.url === url && visit.ready;
  useLayoutEffect(() => {
    shownPane.element = pane.current;
    shownPane.ready = ready;
    // The browser has to notice that the page is gone, or one that loads at once doesn't come in.
    if (!ready && pane.current) void getComputedStyle(pane.current).opacity;
    return () => { shownPane.element = null; shownPane.ready = false; };
  }, [ready, url]);
  useEffect(() => {
    if (!ready) return;
    const page = pane.current as (HTMLElement & { executeJavaScript(code: string): Promise<string> }) | null;
    let gone = false;
    // Left alone when the page is on its way out or failed to load.
    const look = async () => { const colour = await page?.executeJavaScript(GROUND); if (!gone && PLAIN_COLOUR.test(String(colour))) setGround(colour); };
    const lookQuietly = () => { void look().catch(() => undefined); };
    lookQuietly();
    const again = setTimeout(lookQuietly, GROUND_AGAIN_MS);
    return () => { gone = true; clearTimeout(again); };
  }, [ready, url]);
  // Web pages count on a white ground, also in the dark. Until the first one is there, nothing white is shown.
  // The previous person fades quickly and is gone while the next one loads, so their profile is never mistaken for the new one.
  // The colour behind it stays, so going through people fast in the dark doesn't flash between black and white.
  return <div className="relative h-full w-full overflow-hidden bg-paper" style={ground ? { backgroundColor: ground, color: isLight(ground) ? "#111112" : "#fff" } : undefined}>
    {ready ? null : <svg key={url} aria-hidden viewBox="0 0 41 20" fill="none" className="loading absolute left-1/2 top-1/2 h-6 -translate-x-1/2 -translate-y-1/2 overflow-visible"><Dot x={10} kind="full" /><Dot x={31} kind="ring" /></svg>}
    <webview ref={pane} src={url} partition="persist:ig-unf" {...allowPopups} className={`h-full w-full bg-white ${ready ? "settle" : visit.arrived ? "opacity-0" : "leave"}`} />
  </div>;
}
