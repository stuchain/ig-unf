import type { Api, ApiResult } from "../shared/api";

/** Runs one request from the window. Errors come back as readable messages instead of exceptions. */
export async function dispatch(service: Api, method: unknown, args: unknown): Promise<ApiResult> {
  try {
    const handler = typeof method === "string" && isApiMethod(method) ? service[method] : undefined;
    if (!handler || !Array.isArray(args)) throw new Error("Unknown request.");
    return { ok: true, value: await (handler as (...values: unknown[]) => Promise<unknown>).apply(service, args) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Spelled out so the window cannot reach anything else on the service. The type makes a missing name an error. */
const METHODS: Record<keyof Api, true> = {
  getState: true, pickExport: true, previewExport: true, confirmImport: true, getDownloadOffer: true, dismissDownload: true,
  decide: true, askLater: true, pickAgain: true, setDone: true, setUnavailable: true, checkInstagram: true, undo: true, takePicture: true, openProfile: true, openFollowers: true, openExportPage: true, updateSettings: true,
  pickWorkbook: true, openEarlierWorkbook: true, chooseWorkbookColumn: true, applyWorkbook: true, exportWorkbook: true,
  getSuggestions: true, clearSuggestions: true, connectClaude: true, getUpdate: true, checkForUpdate: true, restartToUpdate: true, openReleasePage: true
};
function isApiMethod(name: string): name is keyof Api {
  return Object.hasOwn(METHODS, name);
}
