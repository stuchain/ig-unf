import { useState } from "react";
import { useLeaving } from "../motion";
import { useStore } from "../state/useStore";
import { Button, Dialog } from "./ui";

/** The quiet line in the header: nothing, a download in progress, or a button for a version that is waiting. */
export function UpdateStatus() {
  const { update, busy, restartToUpdate, openReleasePage } = useStore();
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useLeaving(open || null);
  if (!update) return null;
  const { status, version, notes, problem, progress } = update;
  if (status === "downloading") return <span className="text-sm tabular-nums text-soft">Downloading version {version}… {progress}%</span>;
  const failedInstall = status === "failed" && problem === "install";
  if (status !== "ready" && status !== "manual" && !failedInstall) return null;
  return <>
    <Button onClick={() => setOpen(true)}>Version {version} {failedInstall ? "did not install" : "is ready"}</Button>
    {shown ? <Dialog title={failedInstall ? `Version ${version} did not install` : `Version ${version} is ready`} leaving={leaving} onClose={() => setOpen(false)}>
      {notes ? <Notes text={notes} /> : null}
      <p className="text-sm text-soft">
        {status === "ready" ? "If you choose Later, it is installed when you close the app."
          : failedInstall ? "You still have the version from before. You can download the new one and install it yourself."
          : "The app can't replace itself where it is now. Move it to Applications, or download the new version and install it yourself."}
      </p>
      <div className="flex justify-end gap-2">
        <Button look="quiet" onClick={() => setOpen(false)}>Later</Button>
        {status === "ready"
          ? <Button look="primary" disabled={busy} onClick={() => void restartToUpdate()}>Restart now</Button>
          : <Button look="primary" disabled={busy} onClick={() => void openReleasePage()}>Download</Button>}
      </div>
    </Dialog> : null}
  </>;
}

/** Release notes are a short Markdown list. Shown as plain text, so nothing in them can run or link anywhere. */
function Notes({ text }: { text: string }) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return <ul className="max-h-72 list-inside list-disc space-y-1 overflow-auto text-sm">
    {lines.map((line, i) => <li key={i}>{line.replace(/^([-*]|#+)\s+/, "").replace(/\*\*|`/g, "")}</li>)}
  </ul>;
}

export function AboutVersion() {
  const { update, checkForUpdate } = useStore();
  if (!update) return null;
  const { status, currentVersion, problem, version } = update;
  const text = status === "off" ? "Updates are only for the installed app."
    : status === "checking" ? "Looking for a new version…"
    : status === "up-to-date" ? "You have the newest version."
    : status === "downloading" ? `Downloading version ${version}…`
    : status === "ready" || status === "manual" ? `Version ${version} is ready.`
    : problem === "check" ? "Could not look for a new version. Check your connection."
    : problem === "download" ? `Version ${version} could not be downloaded. The app tries again later.`
    : problem === "install" ? `Version ${version} did not install.`
    : "New versions are found and downloaded by themselves.";
  return <section className="flex flex-wrap items-center gap-3 text-sm text-soft">
    <p>ig-unf {currentVersion}. {text}</p>
    {status === "off" ? null : <Button disabled={status === "checking" || status === "downloading"} onClick={() => void checkForUpdate()}>Check for updates</Button>}
  </section>;
}
