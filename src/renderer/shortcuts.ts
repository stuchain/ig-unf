import { showPress } from "./motion";
import { useStore } from "./state/useStore";

const SAME_KEY: Record<string, string> = { 1: "k", 2: "r", 3: "m" };

/** Handles one key, pressed in the app or passed on from the Instagram pane. */
export function handleShortcut(key: string): void {
  const { view, queue, decide, finish, skip, undo, setUnavailable, acceptSuggestion, choosingDays, chooseDays, askLater } = useStore.getState();
  // An open window has to be answered first, whether the key comes from the app or from Instagram.
  if (document.querySelector("dialog[open]")) return;
  if (key === "undo") return void undo();
  if (view !== "review") return;
  if (choosingDays) {
    // The other buttons are out of sight, so their keys wait too.
    showPress(key);
    if (key === "3") void askLater(30);
    if (key === "9") void askLater(90);
    if (key === "escape") chooseDays(false);
    return;
  }
  showPress(SAME_KEY[key] ?? key);
  if (key === "s") return void skip();
  if (queue === "unavailable") return;
  if (key === "x") return void setUnavailable(true);
  if (queue === "todo") {
    if (key === "d") void finish();
    if (key === "1" || key === "k") void decide("keep");
    if (key === "f") void decide("remove", true);
    return;
  }
  if (key === "a") return void acceptSuggestion();
  if (key === "1" || key === "k") void decide("keep");
  if (key === "2" || key === "r") void decide("remove");
  if (key === "f") void decide("remove", true);
  if (key === "l") return chooseDays(true);
  if (key === "3" || key === "m") void decide("mute");
}

export function onKeyDown(event: KeyboardEvent): void {
  if (event.repeat || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key !== "z" || event.shiftKey) return;
    event.preventDefault();
    handleShortcut("undo");
  } else {
    handleShortcut(key);
  }
}
