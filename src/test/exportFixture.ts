import fs from "node:fs/promises";
import JSZip from "jszip";

/** Made-up accounts in the exact layouts Instagram uses. Never put real exports in the repository. */
const FOLDER = "connections/followers_and_following/";
const page = (body: string) => `<html><head><title>x</title><style>a{}</style></head><body><main class="_a706" role="main">${body}</main></body></html>`;

export const followingHtml = (names: string[], date = "Dec 19, 2024 8:05 am") => page(names.map((name) =>
  `<div class="pam uiBoxWhite noborder"><h2 class="_a6-h">${name}</h2><div class="_a6-p"><div><div><a target="_blank" href="https://www.instagram.com/_u/${name}">https://www.instagram.com/_u/${name}</a></div><div>${date}</div></div></div></div>`).join(""));

export const followersHtml = (names: string[], date = "Jan 02, 2019 11:15 pm") => page(names.map((name) =>
  `<div class="pam uiBoxWhite noborder"><div class="_a6-p"><div><div><a target="_blank" href="https://www.instagram.com/${name}">${name}</a></div><div>${date}</div></div></div></div>`).join(""));

export const tableHtml = (names: string[], date = "Mar 05, 2025 12:30 am") => page(names.map((name) =>
  `<div class="pam uiBoxWhite noborder"><div class="_a6-p"><div class="pam uiBoxWhite noborder"><div class="_a6-p"><table><tr><td class="_a6_q">URL</td><td class="_a6_r"><a href="https://www.instagram.com/not_the_person">https://www.instagram.com/not_the_person</a></td></tr><tr><td class="_a6_q">Name</td><td class="_a6_r">Some Name</td></tr><tr><td class="_a6_q">Username</td><td class="_a6_r">${name}</td></tr></table></div></div></div><div class="_a6-o">${date}</div></div>`).join(""));

export interface FixtureLists {
  following: string[];
  followers: string[];
  pending?: string[];
  closeFriends?: string[];
  favorites?: string[];
}

export async function writeExportZip(filePath: string, lists: FixtureLists, exportedAt = new Date("2026-12-23T00:00:00Z")): Promise<string> {
  const zip = new JSZip();
  const add = (name: string, html: string) => zip.file(FOLDER + name, html, { date: exportedAt });
  add("following.html", followingHtml(lists.following));
  add("followers_1.html", followersHtml(lists.followers));
  if (lists.pending) add("pending_follow_requests.html", tableHtml(lists.pending));
  if (lists.closeFriends) add("close_friends.html", tableHtml(lists.closeFriends));
  if (lists.favorites) add("profiles_you've_favorited.html", tableHtml(lists.favorites));
  await fs.writeFile(filePath, await zip.generateAsync({ type: "nodebuffer" }));
  return filePath;
}
