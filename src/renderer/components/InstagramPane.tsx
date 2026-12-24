import { useEffect, useRef, useState } from "react";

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
  // Web pages count on a white ground, also in the dark. Until the first one is there, nothing white is shown.
  // The previous person fades while the next one loads, so their profile is never mistaken for the new one.
  return <div className="h-full w-full bg-paper">
    <webview ref={pane} src={url} partition="persist:ig-unf" {...allowPopups} className={`h-full w-full bg-white transition-opacity ${loadedUrl === url ? "" : loadedUrl ? "opacity-20" : "opacity-0"}`} />
  </div>;
}
