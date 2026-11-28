"use client";

/**
 * React bindings for the event bus (spec 009 §3 D1).
 *
 * `useSyncExternalStore` keeps the server snapshot empty, so nothing dynamic is
 * required for the first paint to be readable (spec 009 §6.3 hydration rule).
 */

import { useMemo, useSyncExternalStore } from "react";
import { uiEventBus } from "./event-bus";
import type { UiEvent, UiEventName } from "./events";

const SERVER_VERSION = 0;

export function useRecentUiEvents(limit = 20): readonly UiEvent[] {
  const version = useSyncExternalStore(uiEventBus.subscribe, uiEventBus.getVersion, () =>
    SERVER_VERSION,
  );
  return useMemo(() => uiEventBus.recent(limit), [version, limit]);
}

/** The newest event with one of these names, or null. */
export function useLatestUiEvent(name: UiEventName | UiEventName[]): UiEvent | null {
  const names = useMemo(() => (Array.isArray(name) ? name : [name]), [name]);
  const version = useSyncExternalStore(uiEventBus.subscribe, uiEventBus.getVersion, () =>
    SERVER_VERSION,
  );
  return useMemo(() => uiEventBus.latest(names), [version, names]);
}
