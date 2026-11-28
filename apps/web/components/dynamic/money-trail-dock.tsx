"use client";

/**
 * D3 — the floating money-trail dock (spec 009 §3 D3).
 *
 * A panel that survives navigation: the server page passes the facts it already
 * reads, the dock only renders and remembers. Collapsed it is a 40px pill with
 * the current stage and the amount in custody; expanded it shows the stages, the
 * release moment (D4) and how much of the Pact is repaid.
 *
 * Rules kept on purpose:
 *  - the borrower variant has three plain stops, no references, no links;
 *  - `Piloto` is the caption in fixture mode, always;
 *  - a decoded cluster read names the cluster it was read from, and the borrower
 *    variant never names localnet;
 *  - position and open state live in `sessionStorage`, so a role change keeps
 *    the panel where the presenter left it;
 *  - drag is by the header (pointer), snaps back to the nearest corner, and is
 *    off on a phone where the dock is a bottom sheet instead.
 */

import { motion, useDragControls, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatUsdc, amountAsRatio } from "../../lib/chain/format";
import { getConfig } from "../../lib/chain/cluster";
import { dataSourceLabel, PILOT } from "../../lib/honesty-labels";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { useLatestUiEvent } from "../../lib/dynamic/use-ui-events";
import { CapitalRail, type RailStop } from "../motion/primitives";
import { CustodyReleaseStrip } from "./custody-release";
import styles from "./dynamic.module.css";

type Corner = "top-right" | "top-left" | "bottom-right" | "bottom-left";

const EXPANDED_KEY = "fiapact.dock.expanded";
const CORNER_KEY = "fiapact.dock.corner";
const OPENED_KEY = "fiapact.dock.opened";

export type DockStop = { label: string; state: "done" | "current" | "pending" | "blocked" };

type Props = {
  variant: "ops" | "borrower";
  /** Short stage label under the pill, e.g. "En custodia". */
  stageLabel: string;
  amountBaseUnits: string;
  amountLabel?: string;
  repaidBaseUnits?: string;
  outstandingBaseUnits?: string;
  /** Ops: the five money-trail stages. Ignored by the borrower variant. */
  stops?: RailStop[];
  /** Borrower: three plain stops. */
  borrowerStops?: DockStop[];
  simulated: boolean;
  /** Opens itself once, on the first of these events of the session. */
  openOn?: "OrderEscrowed" | "PactFunded";
  /** Pop-out route for the recording (spec 009 §6.3); omitted when unavailable. */
  popOutHref?: string;
  /** The pop-out route renders the card directly, without the pill. */
  startExpanded?: boolean;
};

function readFlag(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeFlag(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Private mode: the dock simply forgets where it was.
  }
}

function isPhone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 639px)").matches;
}

export function MoneyTrailDock({
  variant,
  stageLabel,
  amountBaseUnits,
  amountLabel,
  repaidBaseUnits = "0",
  outstandingBaseUnits = "0",
  stops = [],
  borrowerStops = [],
  simulated,
  openOn = "OrderEscrowed",
  popOutHref,
  startExpanded = false,
}: Props) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(startExpanded);
  const [corner, setCorner] = useState<Corner>("top-right");
  const [canDrag, setCanDrag] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  /** Set when the presenter collapses the dock, so the pill takes focus back. */
  const returnFocus = useRef(false);
  const controls = useDragControls();
  const escrow = useLatestUiEvent(openOn);
  const cluster = getConfig().cluster;

  // Restore what the presenter left behind, after hydration.
  useEffect(() => {
    if (startExpanded) return;
    setExpanded(readFlag(EXPANDED_KEY) === "open");
    const saved = readFlag(CORNER_KEY);
    if (saved === "top-right" || saved === "top-left" || saved === "bottom-right" || saved === "bottom-left") {
      setCorner(saved);
    }
    setCanDrag(!isPhone() && !reduced);
  }, [reduced, startExpanded]);

  const open = useCallback(() => {
    setExpanded(true);
    writeFlag(EXPANDED_KEY, "open");
  }, []);

  const collapse = useCallback(() => {
    returnFocus.current = true;
    setExpanded(false);
    writeFlag(EXPANDED_KEY, "closed");
  }, []);

  // Collapsing removes the button that had focus; hand it back to the pill so a
  // keyboard user keeps their place instead of landing on the document.
  useEffect(() => {
    if (expanded || !returnFocus.current) return;
    returnFocus.current = false;
    pillRef.current?.focus();
  }, [expanded]);

  // Opens itself once, on the first escrow of the session, then respects the choice.
  useEffect(() => {
    if (!escrow) return;
    if (readFlag(OPENED_KEY) === "1") return;
    writeFlag(OPENED_KEY, "1");
    open();
  }, [escrow, open]);

  // `Esc` collapses; the pill advertises it with aria-keyshortcuts.
  useEffect(() => {
    if (!expanded) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") collapse();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, collapse]);

  const snapToNearestCorner = useCallback(() => {
    const node = cardRef.current;
    if (!node || typeof window === "undefined") return;
    const rect = node.getBoundingClientRect();
    const horizontal = rect.left + rect.width / 2 < window.innerWidth / 2 ? "left" : "right";
    const vertical = rect.top + rect.height / 2 < window.innerHeight / 2 ? "top" : "bottom";
    const next = `${vertical}-${horizontal}` as Corner;
    setCorner(next);
    writeFlag(CORNER_KEY, next);
  }, []);

  const repaidRatio = amountAsRatio(repaidBaseUnits, String(BigInt(repaidBaseUnits) + BigInt(outstandingBaseUnits)));
  const total = amountLabel ?? formatUsdc(amountBaseUnits);

  // Kill switch (spec 009 §3 D1): with the layer off the page renders exactly
  // as it did before 009 — no pill, no panel, no session position.
  if (!DYNAMIC_ENABLED) return null;

  return (
    <motion.div
      ref={cardRef}
      className={styles.dockHost}
      data-corner={corner}
      data-variant={variant}
      drag={canDrag && expanded}
      dragControls={controls}
      dragListener={false}
      dragSnapToOrigin
      dragMomentum={false}
      dragElastic={0.08}
      onDragEnd={snapToNearestCorner}
    >
      {expanded ? (
        <div className={styles.dockCard}>
          <div
            className={styles.dockHeader}
            onPointerDown={(event) => {
              if (canDrag) controls.start(event);
            }}
          >
            <div>
              <h2 className={styles.dockTitle}>
                {variant === "borrower" ? "Dónde está tu dinero" : "Rastro del dinero"}
              </h2>
              <p className={styles.dockStage} style={{ margin: 0 }}>
                {stageLabel} · {total}
              </p>
            </div>
            <button
              type="button"
              className={styles.toastClose}
              onClick={collapse}
              aria-label="Cerrar el rastro del dinero"
            >
              ×
            </button>
          </div>

          <div style={{ marginTop: "var(--space-3)" }}>
            {variant === "borrower" ? (
              <ol className={styles.dockStops}>
                {borrowerStops.map((stop) => (
                  <li key={stop.label} className={styles.dockStop} data-state={stop.state}>
                    <span className={styles.dockStopDot} aria-hidden="true" />
                    <span>{stop.label}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <CapitalRail stops={stops} />
            )}
          </div>

          <div style={{ marginTop: "var(--space-3)" }}>
            <CustodyReleaseStrip
              amountBaseUnits={amountBaseUnits}
              borrower={variant === "borrower"}
            />
          </div>

          {variant === "ops" ? (
            <div style={{ marginTop: "var(--space-3)" }}>
              <div
                className={styles.dockProgress}
                role="img"
                aria-label={`Devuelto ${Math.round(repaidRatio * 100)} % del Pact`}
              >
                <span style={{ transform: `scaleX(${repaidRatio})` }} />
              </div>
              <p className={styles.dockStage} style={{ margin: "var(--space-1) 0 0" }}>
                Devuelto {formatUsdc(repaidBaseUnits)} · pendiente {formatUsdc(outstandingBaseUnits)}
              </p>
            </div>
          ) : null}

          <p className={styles.dockStage} style={{ margin: "var(--space-3) 0 0" }}>
            {simulated
              ? PILOT
              : `${dataSourceLabel("live", cluster, variant)} · leído del programa`}
          </p>

          {popOutHref ? (
            <p style={{ margin: "var(--space-2) 0 0" }}>
              <button
                type="button"
                className={styles.toastProof}
                style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit" }}
                onClick={() => {
                  window.open(popOutHref, "fiapact-trail", "popup,width=420,height=680");
                }}
              >
                Abrir en ventana aparte
              </button>
            </p>
          ) : null}
        </div>
      ) : (
        <button
          ref={pillRef}
          type="button"
          className={styles.dockPill}
          aria-expanded={false}
          aria-keyshortcuts="Escape"
          onClick={open}
        >
          <span className={styles.toastDot} aria-hidden="true" data-tone={simulated ? "warn" : "ok"} />
          {stageLabel} · {total}
          <span className={styles.srOnly}>Abrir el rastro del dinero</span>
        </button>
      )}
    </motion.div>
  );
}
