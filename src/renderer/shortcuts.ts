import { useStore } from "./state/useStore";

/** Handles one key, pressed in the app or passed on from the Instagram pane. */
export function handleShortcut(key: string): void {
  const { view, queue, exportPreview, workbookPreview, decide, finish, skip, undo, setUnavailable, acceptSuggestion } = useStore.getState();
  if (exportPreview || workbookPreview) return;
  if (key === "undo") return void undo();
  if (view !== "review") return;
  if (key === "s") return skip();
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
