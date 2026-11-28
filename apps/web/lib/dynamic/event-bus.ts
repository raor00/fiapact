/**
 * The single source of truth for every dynamic element (spec 009 §3 D1).
 *
 * One module-level store, three jobs:
 *  1. Hold the last 20 UI events so a screen mounted late can still read them.
 *  2. Fan out each new event to every subscriber (toasts, dock, steppers).
 *  3. Refuse to broadcast a fact it cannot prove:
 *     - a local feedback key is only accepted with `source: "simulated"`;
 *     - a `chain` event must carry the id of the decoded log (`sig:index`).
 *
 * Nothing here reads RPC. Live decoding arrives from `live-poller.ts`; fixture
 * feedback arrives from `ActionButton` through `emitSimulatedResult`.
 */

import { isCanonicalEvent, isLocalFeedbackKey, type UiEvent } from "./events";

/**
 * Kill switch (spec 009 §3 D1): `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` renders the
 * pre-009 behaviour. Read as a literal so Next inlines it in the client bundle.
 */
export const DYNAMIC_ENABLED =
  (process.env.NEXT_PUBLIC_FIAPACT_DYNAMIC ?? "").trim().toLowerCase() !== "off";

const RECENT_CAP = 20;

export type UiEventInput = Omit<UiEvent, "id" | "at"> & { id?: string; at?: number };

type Listener = (event: UiEvent) => void;

class UiEventBus {
  private recentEvents: UiEvent[] = [];
  private listeners = new Set<Listener>();
  private version = 0;
  private counter = 0;

  /** Bound arrow so `useSyncExternalStore` gets a stable identity. */
  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = (): number => this.version;

  recent = (limit: number = RECENT_CAP): readonly UiEvent[] =>
    this.recentEvents.slice(0, Math.max(0, limit));

  latest = (name: UiEvent["name"] | UiEvent["name"][]): UiEvent | null => {
    const names = Array.isArray(name) ? name : [name];
    return this.recentEvents.find((event) => names.includes(event.name)) ?? null;
  };

  emit = (input: UiEventInput): UiEvent | null => {
    if (!DYNAMIC_ENABLED) return null;

    // Honesty guard: a name the program cannot emit is never a chain fact, and a
    // name that is not a declared local key is not representable at all.
    if (!isCanonicalEvent(input.name)) {
      if (!isLocalFeedbackKey(input.name)) return null;
      if (input.source !== "simulated") return null;
    }

    let id = input.id;
    if (!id) {
      // A decoded event always knows its log position; a simulated one gets a
      // local counter. Never invent an id for something claiming to be on chain.
      if (input.source === "chain") return null;
      this.counter += 1;
      id = `sim:${this.counter}`;
    }

    // De-duplicate inside the retained window; the audit page owns long history.
    if (this.recentEvents.some((event) => event.id === id)) return null;

    const event: UiEvent = { ...input, id, at: input.at ?? Date.now() };
    this.recentEvents = [event, ...this.recentEvents].slice(0, RECENT_CAP);
    this.version += 1;
    for (const listener of this.listeners) listener(event);
    return event;
  };

  /** Tests and the mode switch: forget everything, keep the subscribers. */
  reset = (): void => {
    this.recentEvents = [];
    this.counter = 0;
    this.version += 1;
  };
}

export const uiEventBus = new UiEventBus();
