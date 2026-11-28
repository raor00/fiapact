/**
 * The toast queue (spec 009 §3 D2).
 *
 * Deliberately small and ours: three visible at a time, newest first, and every
 * entry carries the tone and the `Simulado` flag the bus already decided. The
 * bus is the source of truth; this store only holds what is on screen.
 */

import type { ToastTone } from "./copy-borrower";

export const MAX_VISIBLE_TOASTS = 3;

export type Toast = {
  id: string;
  message: string;
  tone: ToastTone;
  /** `Quien pide`, `Proveedor`, … — never a surface-specific label. */
  originLabel: string;
  simulated: boolean;
  /** Ops and audit only; the host decides whether to render the link. */
  signature?: string;
};

type Listener = () => void;

class ToastStore {
  private toasts: Toast[] = [];
  private listeners = new Set<Listener>();
  private version = 0;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = (): number => this.version;

  list = (): readonly Toast[] => this.toasts;

  push = (toast: Toast): void => {
    if (this.toasts.some((item) => item.id === toast.id)) return;
    this.toasts = [toast, ...this.toasts].slice(0, MAX_VISIBLE_TOASTS);
    this.notify();
  };

  dismiss = (id: string): void => {
    const next = this.toasts.filter((item) => item.id !== id);
    if (next.length === this.toasts.length) return;
    this.toasts = next;
    this.notify();
  };

  dismissAll = (): void => {
    if (this.toasts.length === 0) return;
    this.toasts = [];
    this.notify();
  };

  private notify(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }
}

export const toastStore = new ToastStore();
