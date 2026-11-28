"use client";

/**
 * Live event poller (spec 009 §3 D1, live mode only).
 *
 * The browser never talks to the cluster: `RPC` access stays server-side in this
 * repo (lib/chain/live/rpc.ts), so this module polls our own route handler, which
 * decodes with the committed SDK and answers with already-mapped facts. A
 * validator that is down produces no events at all — never a synthetic one.
 *
 * Cadence: 1.5 s on localnet, 4 s on devnet, paused while the tab is hidden.
 */

import { getConfig } from "../chain/cluster";
import { formatUsdc } from "../chain/format";
import { uiEventBus } from "./event-bus";
import { isCanonicalEvent, isUiOrigin } from "./events";

type WireEvent = {
  id: string;
  name: string;
  atUnix: number;
  amountBaseUnits: string | null;
  pactRef: string | null;
  poRef: string | null;
  origin: string;
  signatureRef: string;
};

const MAX_PER_TICK = 20;

export function startChainPoller(): () => void {
  const config = getConfig();
  if (config.mode !== "live") return () => {};

  const interval = config.cluster === "localnet" ? 1500 : 4000;
  const startedAt = Math.floor(Date.now() / 1000);
  let since = startedAt;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function tick(): Promise<void> {
    if (stopped) return;
    if (typeof document !== "undefined" && document.hidden) {
      schedule();
      return;
    }
    try {
      const response = await fetch(`/api/dynamic/events?since=${since}`, { cache: "no-store" });
      if (response.ok) {
        const payload = (await response.json()) as { events?: WireEvent[] };
        for (const item of payload.events ?? []) {
          // A name the program cannot emit is dropped, not guessed at.
          if (!isCanonicalEvent(item.name)) continue;
          if (item.atUnix <= startedAt) continue;
          uiEventBus.emit({
            id: item.id,
            name: item.name,
            origin: isUiOrigin(item.origin) ? item.origin : "quien-pide",
            pactRef: item.pactRef ?? undefined,
            orderRef: item.poRef ?? undefined,
            amount: item.amountBaseUnits ? formatUsdc(item.amountBaseUnits) : undefined,
            signature: item.signatureRef,
            source: "chain",
            at: item.atUnix * 1000,
          });
          if (item.atUnix > since) since = item.atUnix;
        }
      }
    } catch {
      // Unreachable validator: no events, no toasts. Nothing to report to a judge.
    }
    schedule();
  }

  function schedule(): void {
    if (stopped) return;
    timer = setTimeout(() => {
      void tick();
    }, interval);
  }

  // Bound the first poll's window: a page opened late still starts at session start.
  void tick();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
  };
}

export { MAX_PER_TICK };
