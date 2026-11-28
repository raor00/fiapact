/**
 * Intent persistence for the demo (spec 014 §3): "in memory or a small JSON file
 * under the OS temp dir for the demo (no database, no PII on Solana)".
 *
 * A file, not a database, because the route and the webhook are two different
 * request contexts in the same process tree and the demo has to survive a
 * recompile. The file lives in `os.tmpdir()/fiapact-bolivar/intents.json`, holds
 * only masked destinations, and is written through a temporary file plus a rename
 * so a half-written JSON is never read back.
 *
 * Nothing here is imported by a client component: the file system stays on the
 * server, and the browser gets the intent as JSON from the route.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { cloneIntent, type BolivarIntentStore } from "./intents";
import type { BolivarPayoutIntent } from "./types";

/** Default demo location. Overridable so a test never touches the real demo file. */
export function defaultIntentDirectory(): string {
  return join(tmpdir(), "fiapact-bolivar");
}

type PersistedShape = { version: 1; intents: BolivarPayoutIntent[] };

function readFile(path: string): BolivarPayoutIntent[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (typeof parsed !== "object" || parsed === null) return [];
    const intents = (parsed as PersistedShape).intents;
    if (!Array.isArray(intents)) return [];
    return intents.filter(
      (intent): intent is BolivarPayoutIntent =>
        typeof intent === "object" && intent !== null && typeof intent.orderRef === "string",
    );
  } catch {
    return [];
  }
}

/**
 * File-backed store. Reads are served from the in-process map and the map is
 * reloaded on write, so a webhook that lands in the same process sees a payout the
 * route just recorded.
 */
export function createFileIntentStore(directory: string = defaultIntentDirectory()): BolivarIntentStore {
  const path = join(directory, "intents.json");
  let cache: Map<string, BolivarPayoutIntent> | null = null;

  const load = (): Map<string, BolivarPayoutIntent> => {
    if (cache) return cache;
    cache = new Map(readFile(path).map((intent) => [intent.orderRef, intent]));
    return cache;
  };

  const flush = (): void => {
    const map = load();
    const payload: PersistedShape = { version: 1, intents: [...map.values()] };
    try {
      mkdirSync(directory, { recursive: true });
      const temporary = `${path}.${process.pid}.tmp`;
      // Masked values only (the intent stores no raw phone or document), written
      // 0600 so another local user cannot read even the masked trail.
      writeFileSync(temporary, JSON.stringify(payload, null, 2), { encoding: "utf8", mode: 0o600 });
      renameSync(temporary, path);
    } catch {
      // A demo without a writable temp dir still works for the request that wrote
      // the intent: the map is the source of truth in-process.
    }
  };

  return {
    get(orderRef) {
      const found = load().get(orderRef);
      return found ? cloneIntent(found) : null;
    },
    findByPaymentId(paymentId) {
      for (const intent of load().values()) {
        if (intent.paymentId === paymentId) return cloneIntent(intent);
      }
      return null;
    },
    put(intent) {
      load().set(intent.orderRef, cloneIntent(intent));
      flush();
    },
    list() {
      return [...load().values()].map(cloneIntent);
    },
  };
}
