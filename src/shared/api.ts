import type { ListId } from "./lists";
import type { AccountChange, AppState, Decision, DownloadOffer, ExportPreview, LaterDays, ProfileCheck, Settings, Suggestion, UndoChange, UpdateState, WorkbookPreview } from "./types";

/**
 * Everything the window can ask the main process to do. This is the only definition:
 * the main process must implement it and the window's client is typed from it.
 */
export interface Api {
  getState(): Promise<AppState>;
  pickExport(): Promise<ExportPreview | null>;
  previewExport(path: string): Promise<ExportPreview>;
  confirmImport(id: string): Promise<AppState>;
  getDownloadOffer(): Promise<DownloadOffer | null>;
  dismissDownload(path: string): Promise<void>;
  /** `removeFollower` goes with "remove": also remove them from your followers. */
  decide(username: string, decision: Decision, removeFollower?: boolean): Promise<AccountChange>;
  /** Leaves the decision open and asks again after that many days. */
  askLater(username: string, days: LaterDays): Promise<AccountChange>;
  setDone(username: string, done: boolean): Promise<AccountChange>;
  setUnavailable(username: string, unavailable: boolean): Promise<AccountChange>;
  /** Opens a profile that certainly exists, to tell profiles that are gone from Instagram limiting you. */
  checkInstagram(): Promise<ProfileCheck>;
  /** Makes everyone you kept or muted in a list undecided again. */
  pickAgain(list: ListId): Promise<AppState>;
  undo(): Promise<UndoChange>;
  /** What the Instagram pane shows now, as a JPEG. Only for the animation: it is not saved anywhere. */
  takePicture(): Promise<Uint8Array | null>;
  openProfile(username: string): Promise<void>;
  openFollowers(): Promise<void>;
  openExportPage(): Promise<void>;
  updateSettings(settings: Partial<Settings>): Promise<Settings>;
  pickWorkbook(): Promise<WorkbookPreview | null>;
  openEarlierWorkbook(): Promise<WorkbookPreview>;
  chooseWorkbookColumn(id: string, column: number): Promise<WorkbookPreview>;
  applyWorkbook(id: string): Promise<AppState>;
  exportWorkbook(): Promise<string | null>;
  getSuggestions(): Promise<Suggestion[]>;
  clearSuggestions(): Promise<void>;
  /** Creates the Claude extension and opens it. Returns where it was saved, in case Claude doesn't open. */
  connectClaude(): Promise<string>;
  getUpdate(): Promise<UpdateState>;
  checkForUpdate(): Promise<void>;
  /** Closes the app, installs the new version and opens it again. */
  restartToUpdate(): Promise<void>;
  openReleasePage(): Promise<void>;
}

export type ApiResult = { ok: true; value: unknown } | { ok: false; message: string };

/** The small surface that preload puts on `window`. */
export interface Bridge {
  call(method: string, args: unknown[]): Promise<ApiResult>;
  pathForFile(file: File): string;
  onDownload(listener: (offer: DownloadOffer) => void): () => void;
  /** Instagram showed its "page isn't available" message for this username. */
  onUnavailable(listener: (username: string) => void): () => void;
  onUpdate(listener: (state: UpdateState) => void): () => void;
  onShortcut(listener: (key: string) => void): () => void;
}

export const CALL_CHANNEL = "ig-unf:call";
