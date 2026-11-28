"use client";

/**
 * "Pago Móvil vía Coco, sin salir de Fiapact" (spec 012 §5).
 *
 * Two spines, never one:
 *  1. Solana Devnet is the only column for custody, credit and public audit. It
 *     is drawn in Trust Blue because that is what the reader has to trust.
 *  2. Coco is the Venezuelan edge inside `/borrower/checkout`: the shop's
 *     customer pays with Pago Móvil without leaving the screen.
 *
 * The third fact is the honest one: the supplier payout in bolívares through
 * Coco is blocked until Coco confirms a business disbursement mechanism, so it
 * is drawn dashed and labelled, never implied.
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

const COCO_CARDS = [
  {
    title: "Solana sostiene la custodia",
    body: "El fondeo nominativo, la custodia de entrega, los abonos por venta, el cierre del día y la auditoría pública viven en el programa. Coco no reemplaza esa custodia.",
  },
  {
    title: "Coco cobra en el borde venezolano",
    body: "El cliente del comercio paga con Pago Móvil vía Coco dentro de la pantalla de cobro: sin redirigir a otra aplicación y sin sacar a Carmen de la suya.",
  },
  {
    title: "Piloto, sin finalidad inventada",
    body: "El cobro corre en modo piloto y el comprobante queda En proceso, pendiente de confirmación final. El pago en bolívares al proveedor está bloqueado hasta que Coco confirme un mecanismo empresarial.",
  },
];

export function CocoRailSection() {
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
            Solana sostiene la custodia, el crédito y la auditoría pública. Coco entra en el cobro
            venezolano por Pago Móvil dentro de la misma pantalla del comercio.
          </p>

          <ScrollStagger className={styles.cocoCards} stagger={0.05}>
            {COCO_CARDS.map((card) => (
              <ScrollItem key={card.title} className={styles.cocoCard} y={12}>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
              </ScrollItem>
            ))}
          </ScrollStagger>

          <div className={styles.spineWrap}>
            <svg className={styles.spineSvg} viewBox="0 0 360 190" role="img">
              <title>Dos columnas: Solana sostiene la custodia y la auditoría, Coco cobra en el borde venezolano</title>

              <text className={styles.spineKickerTrust} x="16" y="14">
                SOLANA DEVNET
              </text>
              <text className={styles.spineSub} x="16" y="28">
                custodia, crédito y auditoría en una sola columna
              </text>

              <motion.path className={styles.spineTrust} d="M16 54 H344" {...draw(0)} />
              <circle className={styles.spineNodeTrust} cx="64" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="152" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="244" cy="54" r="3.6" />
              <circle className={styles.spineNodeTrust} cx="322" cy="54" r="3.6" />
              <text className={styles.spineLabel} x="64" y="70" textAnchor="middle">
                fondeo
              </text>
              <text className={styles.spineLabel} x="64" y="80" textAnchor="middle">
                nominativo
              </text>
              <text className={styles.spineLabel} x="152" y="70" textAnchor="middle">
                orden en
              </text>
              <text className={styles.spineLabel} x="152" y="80" textAnchor="middle">
                custodia
              </text>
              <text className={styles.spineLabel} x="244" y="70" textAnchor="middle">
                abonos y
              </text>
              <text className={styles.spineLabel} x="244" y="80" textAnchor="middle">
                cierre del día
              </text>
              <text className={styles.spineLabel} x="322" y="70" textAnchor="middle">
                auditoría
              </text>
              <text className={styles.spineLabel} x="322" y="80" textAnchor="middle">
                pública
              </text>

              <motion.path className={styles.spineJoin} d="M8 54 V150" {...draw(0.2)} />
              <text className={styles.spineNote} x="16" y="104">
                el pedido viaja con su custodia
              </text>
              <text className={styles.spineNote} x="16" y="114">
                y el comprobante queda en la cadena
              </text>

              <text className={styles.spineKickerSignal} x="16" y="138">
                PAGO MÓVIL VÍA COCO · DENTRO DEL COBRO
              </text>

              <motion.path className={styles.spineSignal} d="M16 150 H214" {...draw(0.35)} />
              <motion.path className={styles.spineBlocked} d="M214 150 H332" {...draw(0.55)} />
              <circle className={styles.spineNodeSignal} cx="96" cy="150" r="3.6" />
              <circle className={styles.spineNodeSignal} cx="214" cy="150" r="3.6" />
              <circle className={styles.spineNodeBlocked} cx="332" cy="150" r="3.6" />
              <text className={styles.spineLabel} x="96" y="166" textAnchor="middle">
                cobro cliente
              </text>
              <text className={styles.spineLabel} x="96" y="176" textAnchor="middle">
                → comercio
              </text>
              <text className={styles.spineLabel} x="214" y="166" textAnchor="middle">
                comprobante
              </text>
              <text className={styles.spineLabel} x="214" y="176" textAnchor="middle">
                en piloto
              </text>
              <text className={styles.spineBlockedLabel} x="344" y="166" textAnchor="end">
                pago a proveedor
              </text>
              <text className={styles.spineBlockedLabel} x="344" y="176" textAnchor="end">
                en bolívares: bloqueado
              </text>
            </svg>
          </div>

          <p className={styles.cocoChip}>
            {`${PILOT} · Cobro cliente → comercio integrado · Pago a proveedor bloqueado`}
          </p>

          <Link className="button accent" href="/borrower/checkout">
            Abrir cobro con Coco
            <Icon name="arrow-right" size={16} weight="bold" />
          </Link>
        </div>

        <ScrollReveal className={styles.cocoVisual} y={18}>
          <span className={styles.cocoPhone}>
            <PhoneFrame>
              {checkout ? (
                <img
                  className={styles.shotImage}
                  src={showcaseSrc(checkout)}
                  alt={checkout.alt}
                  width={checkout.width}
                  height={checkout.height}
                  loading="lazy"
                  decoding="async"
                />
              ) : null}
            </PhoneFrame>
          </span>
          <p className={styles.note}>
            {`Cobrar venta · Pago Móvil vía Coco dentro de Fiapact. ${PILOT}.`}
          </p>
        </ScrollReveal>
      </div>
    </section>
  );
}
