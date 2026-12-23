export type Decision = "keep" | "remove" | "mute";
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
  /** Accounts that already have a decision in the app; those are kept. */
  alreadyDecided: number;
  warnings: string[];
}

/** A newer version of the app. */
export interface AppUpdate {
  version: string;
  /** "restart" installs by itself; "drag" opens the disk image for you to drag into Applications. */
  install: "restart" | "drag";
}

export interface DownloadOffer {
  path: string;
  fileName: string;
  modifiedAt: string;
}
