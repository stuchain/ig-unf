const IG_HOST = "https://www.instagram.com";

/**
 * Normalizes a spreadsheet cell into an Instagram profile URL.
 * Accepts @handle, bare handle, or an existing instagram.com URL.
 */
export function buildInstagramProfileUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return `${IG_HOST}/`;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      if (!u.hostname.toLowerCase().includes("instagram.com")) {
        return trimmed;
      }
      const path = u.pathname.replace(/\/+$/, "") || "";
      const segments = path.split("/").filter(Boolean);
      let user = segments[0];
      // Mobile / export links often use /_u/<username>/ — first segment is not the handle.
      if (user === "_u" && segments.length > 1) {
        user = segments[1];
      }
      if (!user || user === "p" || user === "reel" || user === "reels" || user === "stories" || user === "_u") {
        return trimmed;
      }
      return `${IG_HOST}/${user}/`;
    } catch {
      return trimmed;
    }
  }

  const handle = trimmed.replace(/^@+/, "");
  const safe = handle.replace(/[^\w.]/g, "");
  if (!safe) return `${IG_HOST}/`;
  return `${IG_HOST}/${safe}/`;
}
