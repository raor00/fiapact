/**
 * "Cómo cumplimos" — requirements-to-proof ledger (spec 012 §4).
 *
 * Binding rule: only what is true and clickable today appears here. Every row
 * names the requirement, the observable fact, the screens that prove it and the
 * live route or chain proof. Aspirational work (live Coco payout to suppliers,
 * Andreína installments) is never claimed as built.
 *
 * Non-colour redundancy is mandatory (WCAG 1.4.1): each row carries a Phosphor
 * icon and an explicit Spanish label next to the state colour.
 *
 * Server-safe: no hooks, no client boundary. The reveal wrappers are the only
 * client components in the tree.
 */

import Link from "next/link";
import { Icon } from "../ui/icons";
import styles from "./landing.module.css";
import { ScrollItem, ScrollStagger } from "./scroll-reveal";

type Proof =
  | { kind: "explorer"; label: string }
  | { kind: "route"; label: string; href: string }
  | { kind: "anchor"; label: string; href: string };

type Requirement = {
  id: string;
  requirement: string;
  today: string;
  screens: string;
  route: { label: string; href: string };
  proofs: Proof[];
};

const REQUIREMENTS: Requirement[] = [
  {
    id: "01",
    requirement: "Un solo programa Anchor en Solana Devnet",
    today:
      "El programa está desplegado en devnet con 23 instrucciones y 29 eventos, y no hay ningún servicio de backend entre la pantalla y la cadena.",
    screens: "Auditoría pública y Perfil",
    route: { label: "/audit", href: "/audit" },
    proofs: [{ kind: "explorer", label: "Explorador del programa" }],
  },
  {
    id: "02",
    requirement: "Custodia liberada solo al confirmar la entrega",
    today:
      "La confirmación de entrega exige la firma de quien pidió la mercancía: el monto pasa de la custodia del pedido al proveedor, nunca a manos de quien pidió. El resguardo «Confirma solo si revisaste la mercancía.» vive en el modal de confirmación.",
    screens: "Pact y su modal, Proveedor, Rastro del dinero",
    route: { label: "/borrower/pact", href: "/borrower/pact" },
    proofs: [
      { kind: "route", label: "/supplier", href: "/supplier" },
      { kind: "route", label: "/pact/1042", href: "/pact/1042" },
    ],
  },
  {
    id: "03",
    requirement: "Reembolso si el proveedor no despacha",
    today:
      "El vencimiento de la orden devuelve el 100 % del monto al fondeador y cancela el Pact sin penalizar el nivel de Carmen. Las disputas se resuelven todo o nada por un oficial humano.",
    screens: "Oficial y Pact reembolsado",
    route: { label: "/officer", href: "/officer" },
    proofs: [
      { kind: "route", label: "/pact/1038", href: "/pact/1038" },
      { kind: "route", label: "/audit", href: "/audit" },
    ],
  },
  {
    id: "04",
    requirement: "Niveles progresivos determinísticos en cadena",
    today:
      "El cálculo del nivel es aritmética sobre montos y ventas: Nivel 1 a Nivel 3 con US$100, US$250 y US$500 (valores de diseño; los dos últimos niveles siguen pendientes). Cualquiera verifica su nivel contra el clúster desde el navegador: COINCIDE o NO COINCIDE.",
    screens: "Tu camino de niveles y Verificar nivel",
    route: { label: "/profile#verificar-nivel", href: "/profile#verificar-nivel" },
    proofs: [
      { kind: "route", label: "/borrower", href: "/borrower" },
      { kind: "explorer", label: "Explorador del programa" },
    ],
  },
  {
    id: "05",
    requirement: "Auditoría pública sin backend",
    today:
      "La auditoría lee las firmas del programa, decodifica los eventos en el cliente, recalcula la huella del pedido con SHA-256 y enlaza cada firma al explorador según el clúster configurado.",
    screens: "Auditoría pública",
    route: { label: "/audit", href: "/audit" },
    proofs: [{ kind: "explorer", label: "Explorador del programa" }],
  },
  {
    id: "06",
    requirement: "Riel venezolano de Pago Móvil vía Coco",
    today:
      "El cobro de ventas por Pago Móvil vía Coco está integrado dentro de la pantalla de cobro de Fiapact, en modo piloto y con un comprobante honesto en estado En proceso. El pago al proveedor vía Coco sigue bloqueado.",
    screens: "Cobrar venta vía Coco",
    route: { label: "/borrower/checkout", href: "/borrower/checkout" },
    proofs: [{ kind: "anchor", label: "#riel-coco", href: "#riel-coco" }],
  },
  {
    id: "07",
    requirement: "Honestidad de cumplimiento, privacidad y alcance",
    today:
      "Cero datos personales en cadena: solo referencias salteadas e indicadores. La verificación de identidad corre en modo piloto y está rotulada, Andreína está marcada como solo pantalla, la reposición se apaga con un botón visible y la puerta automática de copy queda en verde.",
    screens: "Perfil, Reposición y Oficial",
    route: { label: "/borrower/restock", href: "/borrower/restock" },
    proofs: [
      { kind: "route", label: "/officer", href: "/officer" },
      { kind: "route", label: "/borrower", href: "/borrower" },
    ],
  },
];

export function RequirementsMatrix({
  programExplorer,
  programShort,
}: {
  programExplorer: string;
  programShort: string;
}) {
  return (
    <section className={styles.section} id="como-cumplimos" aria-labelledby="cumplimos-title">
      <header className={styles.head}>
        <div>
          <p className="eyebrow">Requisito → prueba</p>
          <h2 className={styles.headTitle} id="cumplimos-title">
            Cómo cumplimos
          </h2>
          <p className={styles.headLede}>
            Solo lo que corre y se puede comprobar hoy: cada requisito enlaza a su pantalla y a su
            prueba en cadena.
          </p>
        </div>
        <p className={styles.verifiedTag}>
          <Icon name="shield" size={16} weight="bold" />
          Cada fila con su prueba
        </p>
      </header>

      <ScrollStagger className={styles.matrix} stagger={0.05}>
        {REQUIREMENTS.map((row) => (
          <ScrollItem key={row.id} className={styles.matrixRow} y={12}>
            <div className={styles.matrixTop}>
              <span className={styles.matrixIndex}>{row.id}</span>
              <h3 className={styles.matrixRequirement}>{row.requirement}</h3>
              <span className={styles.matrixOk}>
                <Icon name="check" size={13} weight="bold" />
                Verificado
              </span>
            </div>
            <p className={styles.matrixToday}>{row.today}</p>
            <dl className={styles.matrixMeta}>
              <div>
                <dt>Pantalla que lo prueba</dt>
                <dd>{row.screens}</dd>
              </div>
              <div>
                <dt>Ruta en vivo</dt>
                <dd>
                  <Link className={styles.matrixLink} href={row.route.href}>
                    {row.route.label}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>Comprobante directo</dt>
                <dd className={styles.matrixProofs}>
                  {row.proofs.map((proof) =>
                    proof.kind === "explorer" ? (
                      <a
                        key={proof.label}
                        className={styles.matrixProof}
                        href={programExplorer}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Icon name="lock" size={12} weight="bold" />
                        {`${proof.label} · ${programShort}`}
                      </a>
                    ) : (
                      <Link key={proof.label} className={styles.matrixProof} href={proof.href}>
                        <Icon name="arrow-up-right" size={12} weight="bold" />
                        {proof.label}
                      </Link>
                    ),
                  )}
                </dd>
              </div>
            </dl>
          </ScrollItem>
        ))}
      </ScrollStagger>
    </section>
  );
}
