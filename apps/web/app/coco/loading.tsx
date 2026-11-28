/**
 * Route-level loading state for /coco (spec 008 WU-C3).
 *
 * Shaped like a real screen: title, one money card, one action card. It
 * announces itself politely so a screen reader hears progress instead of a wall
 * of empty boxes.
 */

import styles from "../../components/coco/coco.module.css";

export default function CocoLoading() {
  return (
    <div className={styles.stack} aria-busy="true" aria-live="polite">
      <div>
        <span className="skeleton skeleton-title" style={{ width: "54%" }} />
        <span className="skeleton skeleton-line" style={{ width: "86%" }} />
      </div>
      <div className={styles.card}>
        <span className="skeleton skeleton-line" style={{ width: "42%" }} />
        <span className="skeleton" style={{ height: "2em", width: "62%", margin: "8px 0" }} />
        <span className="skeleton skeleton-line" style={{ width: "92%" }} />
      </div>
      <div className={styles.card}>
        <span className="skeleton skeleton-line" style={{ width: "48%" }} />
        <span className="skeleton skeleton-block" />
      </div>
      <p className={styles.noteText}>Cargando la vista previa de Coco…</p>
    </div>
  );
}
