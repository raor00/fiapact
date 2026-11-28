"use client";

/**
 * Icon set: Phosphor, re-exported through one client boundary so server
 * components can render icons without pulling the whole library into their
 * module graph.
 */

import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle,
  Cpu,
  Cube,
  Fingerprint,
  Lock,
  MagnifyingGlass,
  Receipt,
  ShieldCheck,
  Sparkle,
  Storefront,
  Wallet,
  Warning,
} from "@phosphor-icons/react";

export {
  ArrowRight,
  ArrowUpRight,
  CheckCircle,
  Cpu,
  Cube,
  Fingerprint,
  Lock,
  MagnifyingGlass,
  Receipt,
  ShieldCheck,
  Sparkle,
  Storefront,
  Wallet,
  Warning,
};

export type IconName =
  | "arrow-right"
  | "arrow-up-right"
  | "check"
  | "cpu"
  | "cube"
  | "fingerprint"
  | "lock"
  | "search"
  | "receipt"
  | "shield"
  | "sparkle"
  | "storefront"
  | "wallet"
  | "warning";

const REGISTRY = {
  "arrow-right": ArrowRight,
  "arrow-up-right": ArrowUpRight,
  check: CheckCircle,
  cpu: Cpu,
  cube: Cube,
  fingerprint: Fingerprint,
  lock: Lock,
  search: MagnifyingGlass,
  receipt: Receipt,
  shield: ShieldCheck,
  sparkle: Sparkle,
  storefront: Storefront,
  wallet: Wallet,
  warning: Warning,
} as const;

/** `<Icon name="shield" />` for callers that prefer a string. */
export function Icon({ name, size = 18, weight = "regular" }: { name: IconName; size?: number; weight?: "regular" | "bold" | "duotone" }) {
  const Component = REGISTRY[name];
  return <Component size={size} weight={weight} aria-hidden="true" focusable="false" />;
}
