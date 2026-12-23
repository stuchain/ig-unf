import type { Api, Bridge } from "../shared/api";

export function bridge(): Bridge {
  if (!window.igUnf) throw new Error("Open the desktop app. This page does not work in a web browser.");
  return window.igUnf;
}

/** Calls the main process with the types from the shared Api definition. */
export const api = new Proxy({} as Api, {
  get: (_target, method: string) => async (...args: unknown[]) => {
    const result = await bridge().call(method, args);
    if (!result.ok) throw new Error(result.message);
    return result.value;
  }
});
