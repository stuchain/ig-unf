import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { pane as shownPane } from "../genie";
import { Dot } from "./Dots";

// React drops a plain boolean here, and without the attribute links that open a new window do nothing.
const allowPopups = { allowpopups: "true" as unknown as boolean };
/** Chromium's code for a page that was left before it had loaded. The next page is already on its way. */
const ABORTED = -3;

/** Instagram inside the app. The main process limits what this page may open. */
export function InstagramPane({ url }: { url: string }) {
  const pane = useRef<HTMLElement>(null);
  const [loadedUrl, setLoadedUrl] = useState<string>();
  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    const onReady = () => setLoadedUrl(url);
    const onFail = (event: Event) => { if ((event as Event & { errorCode?: number }).errorCode !== ABORTED) onReady(); };
    element.addEventListener("dom-ready", onReady);
    element.addEventListener("did-fail-load", onFail);
    return () => { element.removeEventListener("dom-ready", onReady); element.removeEventListener("did-fail-load", onFail); };
  }, [url]);
  const ready = loadedUrl === url;
  useLayoutEffect(() => {
    shownPane.element = pane.current;
    shownPane.ready = ready;
    return () => { shownPane.element = null; shownPane.ready = false; };
  }, [ready]);
  // Web pages count on a white ground, also in the dark. Until the first one is there, nothing white is shown.
  // The previous person is gone while the next one loads, so their profile is never mistaken for the new one.
  return <div className="relative h-full w-full overflow-hidden bg-paper">
    {ready ? null : <svg key={url} aria-hidden viewBox="0 0 41 20" fill="none" className="loading absolute left-1/2 top-1/2 h-6 -translate-x-1/2 -translate-y-1/2 overflow-visible"><Dot x={10} kind="full" /><Dot x={31} kind="ring" /></svg>}
    <webview ref={pane} src={url} partition="persist:ig-unf" {...allowPopups} className={`h-full w-full bg-white ${ready ? "settle" : "opacity-0"}`} />
  </div>;
}
