"use client";

/**
 * /coco error boundary (spec 008 §10: never crash, always explain).
 *
 * Plain Spanish, no stack trace in front of a shopkeeper, and the two useful
 * exits: retry this screen or go back home. The technical detail stays in the
 * console for whoever is debugging, and nothing here implies money moved.
 */

import Link from "next/link";
import { useEffect } from "react";
import styles from "../../components/coco/coco.module.css";
import { ERROR_COPY } from "../../components/coco/copy";
import { PILOT_MODE } from "../../lib/honesty-labels";

export default function CocoError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[coco]", error);
  }, [error]);

  return (
    <section className={styles.card} aria-labelledby="coco-error">
      <div className={styles.cardHead}>
        <h1 className={styles.cardTitle} id="coco-error">
          No pudimos cargar esta pantalla
        </h1>
        <span className="pill pill-warn">{PILOT_MODE}</span>
      </div>
      <p className={styles.noteText}>{ERROR_COPY.MAINNET_BLOCKED_IN_PILOT}</p>
      <p className={styles.noteText}>
        No se movió dinero ni se perdió ningún dato tuyo; en el piloto nada de esto es dinero real.
      </p>
      <div className={styles.actions}>
        <button type="button" className={`button accent ${styles.cta}`} onClick={reset}>
          Intentar de nuevo
        </button>
        <Link className={`button ghost ${styles.cta}`} href="/coco">
          Volver al índice del harness
        </Link>
      </div>
    </section>
  );
}
