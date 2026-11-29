"use client";

/**
 * "Pago Móvil vía Coco, sin salir de Fiapact" (spec 012 §5, corrected by 014a).
 *
 * Two spines, never one:
 *  1. Solana Devnet is the only column for custody, credit and public audit. It
 *     is drawn in Trust Blue because that is what the reader has to trust.
 *  2. Coco is the Venezuelan edge inside `/borrower/checkout`: the shop's
 *     customer pays with Pago Móvil without leaving the screen.
 *
 * The supplier side in bolívares is the third fact and it stays qualified: the
 * payout goes through `Bolívar Connect API (operado por Coco)` and only runs in
 * the provider's sandbox, so it is drawn dashed and labelled `Piloto · sandbox`.
 * The landing never claims a production rail, never claims a single legal
 * company behind both rails, and never claims the payout is a judging track.
 *
 * The connector paths draw once when the diagram reaches the viewport; under
 * reduced motion or `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` they are simply drawn, and
 * the whole diagram is legible without JavaScript.
 */

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { DURATION, EASE, viewportOnce } from "../../lib/motion/tokens";
import { PILOT } from "../../lib/honesty-labels";
import { Icon } from "../ui/icons";
import { PhoneFrame } from "./device-frames";
import styles from "./landing.module.css";
import { ScrollItem, ScrollReveal, ScrollStagger } from "./scroll-reveal";
import { shotById, showcaseSrc } from "./showcase-data";

/** Loose tuple, so the value can travel inside a variant object as well. */
const EASE_CURVE: [number, number, number, number] = [EASE[0], EASE[1], EASE[2], EASE[3]];

/** The supplier payout label: sandbox only, never a production rail. */
const PAYOUT_LABEL = "Piloto · sandbox";

const COCO_CARDS = [
  {
    title: "Solana sostiene la custodia",
    body: "Fondeo, custodia, abonos, cierre y auditoría viven en el programa.",
  },
  {
    title: "Coco cobra en el borde",
    body: "El cliente paga con Pago Móvil sin salir de Fiapact.",
  },
  {
    title: "Pago al proveedor",
    body: "En bolívares por Bolívar Connect API (operado por Coco).",
    tag: PAYOUT_LABEL,
  },
];

export function CocoRailSection({ checkoutAvailable }: { checkoutAvailable: boolean }) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const checkout = shotById("04");

  useEffect(() => {
    setMounted(true);
  }, []);

  const drawable = mounted && reduced === false && DYNAMIC_ENABLED;

  const draw = (delay: number) =>
    drawable
      ? {
          initial: { pathLength: 0 },
          whileInView: { pathLength: 1 },
          viewport: viewportOnce,
          transition: { duration: DURATION.draw, ease: EASE_CURVE, delay },
        }
      : {};

  return (
    <section className={styles.section} id="riel-coco" aria-labelledby="coco-title">
      <div className={styles.cocoSplit}>
        <div className={styles.cocoCopy}>
          <p className="eyebrow">{`Riel venezolano · ${PILOT}`}</p>
          <h2 className={styles.headTitle} id="coco-title">
            Pago Móvil vía Coco, sin salir de Fiapact
          </h2>
          <p className={styles.headLede}>
            Solana sostiene la custodia, el crédito y la auditoría. Coco cobra en Pago Móvil dentro
            de la misma pantalla.
          </p>

          <ScrollStagger className={styles.cocoCards} stagger={0.05}>
            {COCO_CARDS.map((card) => (
              <ScrollItem key={card.title} className={styles.cocoCard} y={12}>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
                {card.tag ? <span className={styles.cocoCardTag}>{card.tag}</span> : null}
              </ScrollItem>
            ))}
          </ScrollStagger>

          <div className={styles.spineWrap}>
            <svg
              className={styles.spineSvg}
              viewBox="0 0 360 190"
              role="img"
              aria-label="Solana sostiene la custodia y la auditoría; Coco cobra el Pago Móvil; el pago al proveedor en bolívares pasa por Bolívar Connect en sandbox"
            >
              <text className={styles.spineKickerTrust} x="16" y="14">
                SOLANA DEVNET
              </text>
              <text className={styles.spineSub} x="16" y="28">
                custodia y auditoría
              </text>

              <motion.path className={styles.spineTrust} d="M16 54 H344" {...draw(0)} />
              <circle className={styles.spineNodeTrust} cx="64" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="152" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="244" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="322" cy="54" r="3.6" />
              <text className={styles.spineLabel} x="64" y="72" textAnchor="middle">
                fondeo
              </text>
              <text className={styles.spineLabel} x="152" y="72" textAnchor="middle">
                custodia
              </text>
              <text className={styles.spineLabel} x="244" y="72" textAnchor="middle">
                abonos
              </text>
              <text className={styles.spineLabel} x="322" y="72" textAnchor="middle">
                auditoría
              </text>

              <motion.path className={styles.spineJoin} d="M8 54 V150" {...draw(0.2)} />
              <text className={styles.spineNote} x="16" y="112">
                el pedido viaja con su custodia
              </text>

              <text className={styles.spineKickerSignal} x="16" y="138">
                PAGO MÓVIL VÍA COCO
              </text>

              <motion.path className={styles.spineSignal} d="M16 150 H200" {...draw(0.35)} />
              <motion.path className={styles.spineBlocked} d="M200 150 H332" {...draw(0.55)} />
              <circle className={styles.spineNodeSignal} cx="96" cy="150" r="3.6" />
              <circle className={styles.spineNodeSignal} cx="200" cy="150" r="3.6" />
              <circle className={styles.spineNodeBlocked} cx="332" cy="150" r="3.6" />
              <text className={styles.spineLabel} x="96" y="168" textAnchor="middle">
                cobro
              </text>
              <text className={styles.spineLabel} x="200" y="168" textAnchor="middle">
                comprobante
              </text>
              <text className={styles.spineBlockedLabel} x="344" y="168" textAnchor="end">
                Bolívar Connect API
              </text>
              <text className={styles.spineBlockedLabel} x="344" y="180" textAnchor="end">
                {PAYOUT_LABEL}
              </text>
            </svg>
          </div>

          <Link className="button accent" href="/borrower/checkout">
            Abrir cobro con Coco
            <Icon name="arrow-right" size={16} weight="bold" />
          </Link>
        </div>

        <ScrollReveal className={styles.cocoVisual} y={18}>
          <span className={styles.cocoPhone}>
            <PhoneFrame>
              {checkout && checkoutAvailable ? (
                <img
                  className={styles.shotImage}
                  src={showcaseSrc(checkout)}
                  alt={checkout.alt}
                  width={checkout.width}
                  height={checkout.height}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className={styles.framePending}>
                  <span className={styles.framePendingLabel}>Pendiente</span>
                </span>
              )}
            </PhoneFrame>
          </span>
          <p className={styles.note}>{`Cobro con Pago Móvil vía Coco · ${PILOT}.`}</p>
        </ScrollReveal>
      </div>
    </section>
  );
}
