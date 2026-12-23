export const EXPORT_PAGE_URL = "https://accountscenter.instagram.com/info_and_permissions/dyi/";

/** First path segments that are Instagram pages, not people. */
const NOT_PROFILES = new Set(["p", "reel", "reels", "stories", "explore", "accounts", "direct", "tv", "_u"]);

function isHost(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

/** Reads `@name`, `name` or a profile link. Returns null when it is not a username. */
export function parseUsername(raw: string): string | null {
  const text = raw.trim();
  let candidate = text.replace(/^@/, "");
  if (/^(https?:\/\/|(www\.)?instagram\.com\/)/i.test(text)) {
    let url: URL;
    try {
      url = new URL(/^https?:/i.test(text) ? text : `https://${text}`);
    } catch {
      return null;
    }
    if (!isHost(url.hostname, "instagram.com")) return null;
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "_u") segments.shift();
    candidate = segments[0] ?? "";
    if (NOT_PROFILES.has(candidate.toLowerCase())) return null;
  }
  // Usernames are object keys in the library, and this one name cannot be used as a key.
  if (candidate === "__proto__") return null;
  return /^[a-z0-9._]{1,30}$/i.test(candidate) ? candidate.toLowerCase() : null;
}

/** Instagram renames deleted accounts to "__deleted__" plus random characters in its exports. */
export function isDeletedAccount(username: string): boolean {
  return username.startsWith("__deleted__");
}

export function profileUrl(username: string): string {
  return `https://www.instagram.com/${encodeURIComponent(username)}/`;
}

/** Your own followers, where Instagram lets you remove them one by one. */
export function followersUrl(owner?: string): string {
  return owner ? `${profileUrl(owner)}followers/` : "https://www.instagram.com/";
}

/** Sites the built-in Instagram pane may show: Instagram and the Meta pages used to log in and export. */
export function isAllowedInPane(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && ["instagram.com", "facebook.com", "meta.com"].some((domain) => isHost(url.hostname, domain));
  } catch {
    return false;
  }
}
