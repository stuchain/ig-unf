// React drops a plain boolean here, and without the attribute links that open a new window do nothing.
const allowPopups = { allowpopups: "true" as unknown as boolean };

/** Instagram inside the app. The main process limits what this page may open. */
export function InstagramPane({ url }: { url: string }) {
  return <webview src={url} partition="persist:ig-unf" {...allowPopups} className="h-full w-full bg-white" />;
}
