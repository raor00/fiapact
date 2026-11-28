"use client";

/**
 * Live deadline countdown.
 *
 * The server renders the value for its own clock, so the first paint is correct
 * with no hydration mismatch; after mount the component ticks off real elapsed
 * time from that anchor. Under a minute it shows seconds, because the pilot
 * windows are two minutes long and "1 min" hides the interesting part.
 */

import { useEffect, useState } from "react";
import { formatCountdown } from "../../lib/chain/format";

export function Countdown({
  deadlineUnix,
  nowUnix,
  endedLabel = "venció",
}: {
  deadlineUnix: number;
  /** Server-side reference clock for the first render. */
  nowUnix: number;
  endedLabel?: string;
}) {
  const [now, setNow] = useState(nowUnix);

  useEffect(() => {
    const anchor = Date.now();
    const tick = () => setNow(nowUnix + Math.floor((Date.now() - anchor) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [nowUnix]);

  const remaining = deadlineUnix - now;
  const label =
    remaining <= 0
      ? endedLabel
      : remaining < 60
        ? `${remaining} s`
        : formatCountdown(deadlineUnix, now);

  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{label}</span>;
}
