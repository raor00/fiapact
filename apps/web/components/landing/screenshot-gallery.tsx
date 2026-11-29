"use client";

/**
 * "Así se ve cada pantalla" — the real screenshot gallery (spec 012 §2 S2).
 *
 * Twelve captures of the running app, never a mockup: six phone frames for the
 * person who asks, six browser frames for operations, profile and audit. The
 * filter tabs only change what is visible, through the APG tablist pattern: one
 * tab in the tab order, ArrowLeft/ArrowRight to walk them, Home/End for the ends,
 * selection following focus. A switch fades through `opacity`, and a frame opens
 * a flat dialog lightbox with `Esc`, the arrow keys and a focus trap owned by
 * Radix.
 *
 * Every image is a plain `<img>` with explicit `width`, `height`,
 * `loading="lazy"` and `decoding="async"` inside a fixed `aspect-ratio` box, so
 * the gallery costs 0 KB above the fold and never shifts the layout.
 */

import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DURATION } from "../../lib/motion/tokens";
import { PILOT } from "../../lib/honesty-labels";
import { Icon } from "../ui/icons";
import { DesktopFrame, PhoneFrame } from "./device-frames";
import styles from "./landing.module.css";
import { ScrollItem, ScrollStagger } from "./scroll-reveal";
import {
  SHOWCASE_BORROWER_COUNT,
  SHOWCASE_OPS_COUNT,
  SHOWCASE_SHOTS,
  SHOWCASE_TOTAL,
  showcaseSrc,
  type ShowcaseShot,
} from "./showcase-data";

type Filter = "core" | "borrower" | "ops" | "all";

const CORE_IDS = new Set(["01", "03", "04", "11"]);

const FILTERS: { id: Filter; label: string }[] = [
  { id: "core", label: "Principales (4)" },
  { id: "borrower", label: `App móvil (${SHOWCASE_BORROWER_COUNT})` },
  { id: "ops", label: `Web y auditoría (${SHOWCASE_OPS_COUNT})` },
  { id: "all", label: `Todas (${SHOWCASE_TOTAL})` },
];

function shotLabel(shot: ShowcaseShot): string {
  return shot.source === "devnet" ? "Devnet" : PILOT;
}

/**
 * A capture that does not exist yet renders a flat `Pendiente` panel inside the
 * same reserved box: no broken-image icon, no invented screenshot, no layout
 * shift. `onError` covers a file that disappears after the server check.
 */
function PendingFrame() {
  return (
    <span className={styles.framePending}>
      <span className={styles.framePendingLabel}>Pendiente</span>
    </span>
  );
}

function ShotFrame({ shot, available }: { shot: ShowcaseShot; available: boolean }) {
  const [failed, setFailed] = useState(false);

  const image =
    available && !failed ? (
      <img
        className={styles.shotImage}
        src={showcaseSrc(shot)}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    ) : (
      <PendingFrame />
    );

  return shot.viewport === "phone" ? (
    <PhoneFrame>{image}</PhoneFrame>
  ) : (
    <DesktopFrame route={shot.route} badge={shotLabel(shot)}>
      {image}
    </DesktopFrame>
  );
}

export function ScreenshotGallery({ available }: { available: Record<string, boolean> }) {
  const [filter, setFilter] = useState<Filter>("core");
  const [mounted, setMounted] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const tabRefs = useRef<Record<Filter, HTMLButtonElement | null>>({
    core: null,
    borrower: null,
    ops: null,
    all: null,
  });

  const visible = SHOWCASE_SHOTS.filter((shot) => {
    if (filter === "core") return CORE_IDS.has(shot.id);
    if (filter === "all") return true;
    return shot.group === filter;
  });
  const captured = (shot: ShowcaseShot) => available[shot.id] !== false;
  const active = openIndex === null ? null : (SHOWCASE_SHOTS[openIndex] ?? null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const step = useCallback((delta: number) => {
    setOpenIndex((current) => {
      if (current === null) return current;
      const next = (current + delta + SHOWCASE_SHOTS.length) % SHOWCASE_SHOTS.length;
      return next;
    });
  }, []);

  // The fade on a tab switch is a remount with `initial: false` before the first
  // client render, so the server HTML never ships a transparent grid.
  const fade = mounted
    ? { initial: { opacity: 0 }, animate: { opacity: 1 } }
    : { initial: false as const };

  // APG tablist, automatic activation: one tab is in the tab order, the arrows
  // move focus and selection together, Home and End jump to the ends. The mouse
  // path is unchanged; every tab still selects on click.
  function focusFilter(next: Filter) {
    setFilter(next);
    tabRefs.current[next]?.focus();
  }

  function moveFilter(delta: number) {
    const index = FILTERS.findIndex((entry) => entry.id === filter);
    const next = FILTERS[(index + delta + FILTERS.length) % FILTERS.length];
    focusFilter(next.id);
  }

  return (
    <section className={styles.section} id="pantallas" aria-labelledby="pantallas-title">
      <header className={styles.head}>
        <div>
          <p className="eyebrow">App real en vivo</p>
          <h2 className={styles.headTitle} id="pantallas-title">
            Lo esencial en cuatro pantallas
          </h2>
          <p className={styles.headLede}>
            Nivel, custodia al confirmar entrega, cobro por Pago Móvil y verificación directa en
            Solana Devnet.
          </p>
        </div>
        <p className={styles.note}>Personas y comercios ficticios.</p>
      </header>

      <div className={styles.filters} role="tablist" aria-label="Filtrar capturas">
        {FILTERS.map((entry) => (
          <button
            key={entry.id}
            ref={(node) => {
              tabRefs.current[entry.id] = node;
            }}
            type="button"
            role="tab"
            id={`filtro-${entry.id}`}
            aria-selected={filter === entry.id}
            aria-controls="galeria-pantallas"
            tabIndex={filter === entry.id ? 0 : -1}
            className={styles.filterTab}
            onClick={() => setFilter(entry.id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                moveFilter(1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveFilter(-1);
              } else if (event.key === "Home") {
                event.preventDefault();
                focusFilter(FILTERS[0].id);
              } else if (event.key === "End") {
                event.preventDefault();
                focusFilter(FILTERS[FILTERS.length - 1].id);
              }
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <motion.div
        key={filter}
        id="galeria-pantallas"
        role="tabpanel"
        aria-labelledby={`filtro-${filter}`}
        transition={{ duration: DURATION.fast }}
        {...fade}
      >
        <ScrollStagger className={styles.galleryGrid} stagger={0.06}>
          {visible.map((shot) => (
            <ScrollItem
              key={shot.id}
              className={shot.viewport === "desktop" ? styles.frameCardWide : styles.frameCard}
            >
              <div className={styles.frameHead}>
                <span className={styles.frameIndex}>{shot.id}</span>
                <h3 className={styles.frameTitle}>{shot.title}</h3>
                <span className={styles.chipPilot}>{shotLabel(shot)}</span>
              </div>

              {captured(shot) ? (
                <button
                  type="button"
                  className={styles.frameButton}
                  onClick={() =>
                    setOpenIndex(SHOWCASE_SHOTS.findIndex((entry) => entry.id === shot.id))
                  }
                  aria-label={`Ampliar la captura: ${shot.title}`}
                >
                  <ShotFrame shot={shot} available />
                </button>
              ) : (
                <div className={styles.frameSlot}>
                  <ShotFrame shot={shot} available={false} />
                </div>
              )}

              <div className={styles.frameFoot}>
                <span className={styles.frameRoute}>{shot.route}</span>
                <Link className={styles.frameLink} href={shot.route}>
                  Abrir
                  <Icon name="arrow-up-right" size={12} weight="bold" />
                </Link>
              </div>
            </ScrollItem>
          ))}
        </ScrollStagger>
      </motion.div>

      <Dialog.Root
        open={active !== null}
        onOpenChange={(next) => {
          if (!next) setOpenIndex(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={styles.lightboxOverlay} />
          {active ? (
            <Dialog.Content
              className={styles.lightbox}
              aria-describedby={undefined}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  step(1);
                }
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  step(-1);
                }
              }}
            >
              <div className={styles.lightboxHead}>
                <div>
                  <Dialog.Title className={styles.lightboxTitle}>{active.title}</Dialog.Title>
                  <p className={styles.lightboxMeta}>
                    {`${active.id} · ${active.route} · ${shotLabel(active)}`}
                  </p>
                </div>
                <Dialog.Close asChild>
                  <button type="button" className={styles.lightboxClose}>
                    Cerrar
                  </button>
                </Dialog.Close>
              </div>

              <div className={styles.lightboxShot}>
                <ShotFrame shot={active} available={captured(active)} />
              </div>

              <p className={styles.lightboxAlt}>{active.alt}</p>

              <div className={styles.lightboxNav}>
                <button type="button" className={styles.lightboxNavButton} onClick={() => step(-1)}>
                  Anterior
                </button>
                <span className={styles.lightboxCount}>
                  {`${SHOWCASE_SHOTS.findIndex((entry) => entry.id === active.id) + 1} / ${SHOWCASE_TOTAL}`}
                </span>
                <button type="button" className={styles.lightboxNavButton} onClick={() => step(1)}>
                  Siguiente
                </button>
              </div>
            </Dialog.Content>
          ) : null}
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
