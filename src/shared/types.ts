export type Decision = "keep" | "remove" | "mute";
/** For how many days you can put a decision off. */
export type LaterDays = 30 | 90;
/** Whether Instagram shows a profile that certainly exists. "unknown" when that could not be seen. */
export type ProfileCheck = "shown" | "notShown" | "unknown";
export type Theme = "system" | "light" | "dark";
/** How much the app moves. */
export type MotionLevel = "little" | "medium" | "lots";
export type BrowserType = "embedded" | "default" | "chrome" | "brave" | "firefox" | "edge";

/** One Instagram profile. Dates are ISO strings. */
export interface Account {
  /** Lower-case username; the identity of an account everywhere in the app. */
  username: string;
  following: boolean;
  follower: boolean;
  /** You asked to follow this private account and it has not answered. */
  pending: boolean;
  followedAt?: string;
  followerSince?: string;
  requestedAt?: string;
  closeFriend?: boolean;
  favorite?: boolean;
  decision?: Decision;
  decidedAt?: string;
  /** With the decision "remove": also remove them from your own followers. */
  removeFollower?: boolean;
  /** You put the decision off until this day. Kept once the day has come, until you decide or it no longer applies. */
  askAgainAt?: string;
  /** The decided action was carried out on Instagram. */
  done?: boolean;
  doneAt?: string;
  /** When the app saw that Instagram no longer shows this profile. */
  unavailableSince?: string;
  /** Free text brought over from an Excel decision column. */
  note?: string;
}

export interface ExportEntry {
  username: string;
  date?: string;
}

/** What was read from one Instagram export. */
export interface ExportData {
  fileName: string;
  /** Owner of the export, when the file name reveals it. */
  owner?: string;
  exportedAt?: string;
  following: ExportEntry[];
  followers: ExportEntry[];
  /** Undefined when the export does not contain that list. */
  pending?: ExportEntry[];
  closeFriends?: ExportEntry[];
  favorites?: ExportEntry[];
}

export interface ImportChanges {
  newFollowers: string[];
  lostFollowers: string[];
  newFollowing: string[];
  noLongerFollowing: string[];
  /** Planned unfollows that this export shows as carried out. */
  completed: string[];
}

export type HistoryChanges = Omit<ImportChanges, "completed">;

/** Your lists at the time of one import. */
export interface HistoryEntry {
  date: string;
  followers: number;
  following: number;
  /** Compared with the entry before it. Undefined for the first one. */
  changes?: HistoryChanges;
}

export interface ImportRecord {
  fileName: string;
  owner?: string;
  importedAt: string;
  exportedAt?: string;
  counts: { following: number; followers: number; pending: number };
  /** Undefined for the first import: there is nothing to compare with. */
  changes?: ImportChanges;
}

export interface Settings {
  browser: BrowserType;
  /** Not set means the same as the computer. */
  theme?: Theme;
  /** Not set means medium. */
  motion?: MotionLevel;
  /** The list you reviewed last, so the app can offer to continue. */
  lastList?: string;
}

export interface Library {
  version: 1;
  accounts: Record<string, Account>;
  /** Newest first. */
  imports: ImportRecord[];
  settings: Settings;
  /** Downloaded exports you chose not to import. */
  dismissedDownloads: string[];
}

export interface AppState {
  accounts: Account[];
  lastImport?: ImportRecord;
  /** Oldest first. */
  history: HistoryEntry[];
  settings: Settings;
  undoLabel?: string;
  /** Workbook used by the Excel-based version of the app, if one is remembered. */
  earlierWorkbook?: string;
}

/** A decision Claude proposed. It has no effect until you approve it. */
export interface Suggestion {
  username: string;
  decision: Decision;
  reason: string;
}

export interface AccountChange {
  account: Account;
  undoLabel?: string;
}

/** What Undo put back: one account, or everyone in a list after picking again. */
export interface UndoChange {
  accounts: Account[];
  undoLabel?: string;
}

export interface ExportPreview {
  id: string;
  fileName: string;
  exportedAt?: string;
  counts: { following: number; followers: number; pending: number; notFollowingBack: number };
  changes?: ImportChanges;
  warnings: string[];
}

export interface WorkbookPreview {
  id: string;
  fileName: string;
  columns: string[];
  column: number;
  sample: { username: string; decision?: Decision; done: boolean }[];
  accounts: number;
  decisions: number;
  /** Accounts you already decided on or put off in the app; that is kept. */
  alreadyDecided: number;
  warnings: string[];
}

/** Where the app is with finding and installing a new version of itself. */
export interface UpdateState {
  /** "off" when this copy never updates; "manual" when a new version exists but can't be installed by the app. */
  status: "off" | "idle" | "checking" | "up-to-date" | "downloading" | "ready" | "manual" | "failed";
  currentVersion: string;
  /** The new version, once one is found. */
  version?: string;
  notes?: string;
  /** 0 to 100, while downloading. */
  progress?: number;
  /** What failed. */
  problem?: "check" | "download" | "install";
}

export interface DownloadOffer {
  path: string;
  fileName: string;
  modifiedAt: string;
}
