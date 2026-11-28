/**
 * Provenance bar (spec 004 §6 honesty rule, spec 006 H2).
 *
 * Renders where each surface's numbers came from. In fixture mode it is one calm
 * line; in live mode it names every surface that fell back to the fixture and why,
 * so a fallback can never pass itself off as chain truth.
 */

import { getChainAdapter } from "../lib/chain/adapter";
import { summarizeProvenance } from "../lib/chain/live/provenance";
import { getConfig } from "../lib/chain/cluster";

export async function ProvenanceBar() {
  const mode = getConfig().mode;
  const adapter = getChainAdapter();
  let entries: Awaited<ReturnType<typeof adapter.getProvenance>> = [];
  let error: string | null = null;
  try {
    entries = await adapter.getProvenance();
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }

  const fallbacks = entries.filter((entry) => entry.source === "fixture");

  return (
    <aside className="provenance" aria-label="Procedencia de los datos">
      <p className="tiny">
        <strong>Procedencia:</strong>{" "}
        {mode === "fixture" ? (
          <>
            fixture etiquetado, sin lectura de clúster. Las acciones de esta vista no se envían.
          </>
        ) : (
          <>lecturas del clúster configurado; las acciones se preparan sin firma y no se envían.</>
        )}{" "}
        {entries.length > 0 ? <span className="muted">{summarizeProvenance(entries)}.</span> : null}
      </p>
      {error ? <p className="tiny muted">Sin registro de procedencia: {error}</p> : null}
      {mode === "live" && fallbacks.length > 0 ? (
        <ul className="tiny">
          {fallbacks.map((entry) => (
            <li key={entry.surface}>
              <span className="pill pill-warn">{entry.surface}</span> {entry.detail}
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}
