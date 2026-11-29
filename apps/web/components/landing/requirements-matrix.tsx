/**
 * "Cómo cumplimos" — requirements-to-proof ledger (spec 012 §4).
 *
 * Binding rule: only what is true and clickable today appears here, and every
 * limit is written next to the claim. The layout is compressed on purpose: one
 * short line of truth per requirement, then its live route and its chain proof.
 * The screenshots already carry the visual argument.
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
  | { kind: "route"; label: string; href: string };

type Requirement = {
  id: string;
  requirement: string;
  today: string;
  route: { label: string; href: string };
  proofs: Proof[];
};

const REQUIREMENTS: Requirement[] = [
  {
    id: "01",
    requirement: "Un programa Anchor en devnet",
    today:
      "23 instrucciones y 29 eventos; sin backend para custodia y auditoría en Solana, y 3 rutas API livianas: pago y webhook del sandbox de Bolívar Connect, y el feed de eventos.",
    route: { label: "/audit", href: "/audit" },
    proofs: [{ kind: "explorer", label: "Explorador" }],
  },
  {
    id: "02",
    requirement: "Custodia liberada al confirmar",
    today:
      "El monto va de la custodia al proveedor cuando la persona confirma que llegó bien, nunca antes.",
    route: { label: "/borrower/pact", href: "/borrower/pact" },
    proofs: [
      { kind: "route", label: "/supplier", href: "/supplier" },
      { kind: "route", label: "/pact/1042", href: "/pact/1042" },
    ],
  },
  {
    id: "03",
    requirement: "Reembolso si no despacha",
    today: "El vencimiento devuelve el 100 % al fondeador y no penaliza el nivel.",
    route: { label: "/officer", href: "/officer" },
    proofs: [{ kind: "route", label: "/pact/1038", href: "/pact/1038" }],
  },
  {
    id: "04",
    requirement: "Niveles determinísticos en cadena",
    today:
      "Nivel 1 a 3 con US$100, US$250 y US$500: se verifica contra el clúster (COINCIDE o NO COINCIDE).",
    route: { label: "/profile#verificar-nivel", href: "/profile#verificar-nivel" },
    proofs: [{ kind: "explorer", label: "Explorador" }],
  },
  {
    id: "05",
    requirement: "Auditoría pública sin servidor",
    today:
      "Firmas leídas, eventos decodificados y huella SHA-256 recalculada en el navegador.",
    route: { label: "/audit", href: "/audit" },
    proofs: [{ kind: "explorer", label: "Explorador" }],
  },
  {
    id: "06",
    requirement: "Riel de Pago Móvil vía Coco",
    today:
      "Cobro al cliente dentro de la pantalla; pago al proveedor por Bolívar Connect API en sandbox.",
    route: { label: "/borrower/checkout", href: "/borrower/checkout" },
    proofs: [{ kind: "route", label: "#riel-coco", href: "/#riel-coco" }],
  },
  {
    id: "07",
    requirement: "Privacidad y alcance honesto",
    today:
      "Cero datos personales en cadena; identidad en piloto rotulada; Andreína solo pantalla.",
    route: { label: "/borrower/restock", href: "/borrower/restock" },
    proofs: [{ kind: "route", label: "/officer", href: "/officer" }],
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
            Solo lo que corre y se puede comprobar hoy, con su prueba en cadena.
          </p>
        </div>
        <p className={styles.verifiedTag}>
          <Icon name="shield" size={16} weight="bold" />
          Con su prueba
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
                <dt>Ruta</dt>
                <dd>
                  <Link className={styles.matrixLink} href={row.route.href}>
                    {row.route.label}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>Prueba</dt>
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
