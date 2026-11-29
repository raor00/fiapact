"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useFiapactAuth } from "../../components/auth/fiapact-auth-provider";
import type { DevnetExecutionResult, DevnetStepId } from "../../lib/devnet/server-executor";
import styles from "../../components/auth/auth.module.css";

export type DevnetSnapshot = {
  cluster: string;
  rpcUrl: string;
  programId: string;
  usdcMint: string;
  executorReady: boolean;
  config: {
    authority: string;
    globalPactCapUsd: number;
    platformFeeBps: number;
    levelLimitsUsd: number[];
  } | null;
  carmen: {
    address: string;
    level: number;
    limitUsd: number;
    poCount: number;
    onTimePayments: number;
    confirmedDeliveries: number;
    frozen: boolean;
  } | null;
  listing: {
    address: string;
    sku: string;
    unitPriceUsd: number;
    qtyAvailable: number;
    minOrderQty: number;
    version: number;
  } | null;
  pacts: Array<{
    pactId: number;
    address: string;
    state: string;
    amountUsd: number;
    repaidUsd: number;
  }>;
  recentTransactions: Array<{
    signature: string;
    slot: number;
    blockTime: number | null;
    ok: boolean;
    explorerUrl: string;
  }>;
};

type StepSpec = {
  id: DevnetStepId;
  num: string;
  title: string;
  role: string;
  desc: string;
  cta: string;
};

const STEPS: StepSpec[] = [
  {
    id: "create-and-order",
    num: "01",
    title: "Pedir mercancía al proveedor",
    role: "Comercio",
    desc: "Crea una solicitud de 10 forros de silicona con Distribuidora Aurora por US$20,00.",
    cta: "Pedir mercancía",
  },
  {
    id: "confirm-terms",
    num: "02",
    title: "Aprobar condiciones del pedido",
    role: "Verificación",
    desc: "Confirma que el pedido y el proveedor coinciden antes de abrir el fondeo.",
    cta: "Aprobar pedido",
  },
  {
    id: "fund-and-escrow",
    num: "03",
    title: "Fondear y retener en custodia",
    role: "Fondeador",
    desc: "Deposita US$20,00 protegidos en custodia del programa hasta que llegue la mercancía.",
    cta: "Fondear en custodia",
  },
  {
    id: "mark-shipped",
    num: "04",
    title: "Despachar mercancía",
    role: "Proveedor",
    desc: "Distribuidora Aurora registra el envío dentro del plazo acordado.",
    cta: "Marcar enviado",
  },
  {
    id: "confirm-delivery",
    num: "05",
    title: "Confirmar entrega y pagar",
    role: "Comercio",
    desc: "Al confirmar que la mercancía llegó bien, el pago se libera automáticamente al proveedor.",
    cta: "Confirmar entrega",
  },
  {
    id: "daily-close",
    num: "06",
    title: "Cobrar en Bs y cerrar el día",
    role: "Bolívares · Caracas",
    desc: "Registra US$10,00 cobrados por Pago Móvil y liquida el cierre diario en hora de Caracas.",
    cta: "Cerrar día en Bs",
  },
  {
    id: "repay-split",
    num: "07",
    title: "Liquidar saldo con tus ventas",
    role: "Abono automático",
    desc: "Cada venta divide el 8% al fondeador y el resto al comercio hasta completar el Pact.",
    cta: "Liquidar saldo",
  },
  {
    id: "evaluate-pact",
    num: "08",
    title: "Actualizar nivel y tope",
    role: "Reputación",
    desc: "Verifica el cumplimiento puntual y actualiza tu nivel verificable en Solana Devnet.",
    cta: "Actualizar nivel",
  },
];

export function LiveDevnetRunner({ compact = false }: { compact?: boolean }) {
  const auth = useFiapactAuth();
  const [snapshot, setSnapshot] = useState<DevnetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePactId, setActivePactId] = useState<number | null>(null);
  const [activePoIndex, setActivePoIndex] = useState<number | null>(null);
  const [results, setResults] = useState<Partial<Record<DevnetStepId, DevnetExecutionResult>>>({});
  const [runningStep, setRunningStep] = useState<DevnetStepId | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Real user-configurable order inputs (sent directly to Solana Devnet, zero mocks!)
  const [productName, setProductName] = useState("Forros de silicona iPhone 13");
  const [sku, setSku] = useState("FRS-IP13-SIL");
  const [qty, setQty] = useState(12);
  const [unitPriceUsd, setUnitPriceUsd] = useState(2.5);
  const [termDays, setTermDays] = useState(30);
  const [repayBps, setRepayBps] = useState(800);
  const [saleUsd, setSaleUsd] = useState(10);
  const [quoteFile, setQuoteFile] = useState<{
    name: string;
    sizeKb: number;
    sha256Hex: string;
  } | null>(null);

  async function hashPdfBytes(bytes: ArrayBuffer, fileName: string) {
    const digest = await window.crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    setQuoteFile({
      name: fileName,
      sizeKb: Math.max(1, Math.round(bytes.byteLength / 1024)),
      sha256Hex: hex,
    });
  }

  async function handlePdfUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setError("Por favor selecciona un archivo PDF de cotización o factura.");
      return;
    }
    setError(null);
    const buffer = await file.arrayBuffer();
    await hashPdfBytes(buffer, file.name);
  }

  async function loadSampleQuotePdf() {
    setError(null);
    const pdfText = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj
% Fiapact Cotizacion Proveedor: Distribuidora Aurora | ${productName} (${sku}) | ${qty} x US$${unitPriceUsd} = US$${orderTotalUsd.toFixed(2)}
%%EOF`;
    const bytes = new TextEncoder().encode(pdfText);
    await hashPdfBytes(bytes.buffer, `cotizacion-${(sku || "pedido").toLowerCase()}.pdf`);
  }

  const [bolivarResult, setBolivarResult] = useState<{
    mode: string;
    status: string;
    reference?: string;
    message?: string;
  } | null>(null);
  const [bolivarBusy, setBolivarBusy] = useState(false);

  const orderTotalUsd = Math.max(0, (Number(qty) || 0) * (Number(unitPriceUsd) || 0));
  const maxCapUsd = snapshot?.carmen?.limitUsd ?? 500;
  const exceedsCap = orderTotalUsd > maxCapUsd || orderTotalUsd <= 0;

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/devnet/state", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as DevnetSnapshot;
      setSnapshot(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const completedCount = Object.keys(results).length;
  const progressPct = Math.round((completedCount / STEPS.length) * 100);

  async function runStep(
    step: DevnetStepId,
    overridePactId?: number,
    overridePoIndex?: number,
  ): Promise<DevnetExecutionResult> {
    setRunningStep(step);
    setError(null);
    try {
      const res = await fetch("/api/devnet/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step,
          pactId: overridePactId ?? activePactId ?? undefined,
          poIndex: overridePoIndex ?? activePoIndex ?? undefined,
          productName,
          sku,
          qty: Number(qty) || 1,
          unitPriceUsd: Number(unitPriceUsd) || 1,
          termDays: Number(termDays) || 30,
          repayBps: Number(repayBps) || 800,
          saleUsd: Number(saleUsd) || 10,
          quotePdfHashHex: quoteFile?.sha256Hex,
          quoteFileName: quoteFile?.name,
        }),
      });
      const data = (await res.json()) as DevnetExecutionResult & { error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `No se pudo completar el paso`);
      }
      setResults((prev) => ({ ...prev, [step]: data }));
      if (step === "create-and-order") {
        setActivePactId(data.pactId);
        setActivePoIndex(data.poIndex);
      }
      await loadSnapshot();
      return data;
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setError(msg);
      throw cause;
    } finally {
      setRunningStep(null);
    }
  }

  async function runFullLifecycle() {
    setRunningAll(true);
    setResults({});
    setError(null);
    try {
      const r1 = await runStep("create-and-order");
      const pid = r1.pactId;
      const poIdx = r1.poIndex;
      setActivePactId(pid);
      setActivePoIndex(poIdx);
      await runStep("confirm-terms", pid, poIdx);
      await runStep("fund-and-escrow", pid, poIdx);
      await runStep("mark-shipped", pid, poIdx);
      await runStep("confirm-delivery", pid, poIdx);
      await runStep("daily-close", pid, poIdx);
      await runStep("repay-split", pid, poIdx);
      await runStep("evaluate-pact", pid, poIdx);
    } finally {
      setRunningAll(false);
    }
  }

  async function triggerBolivarSandboxPayout() {
    setBolivarBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bolivar/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activePactId ? `PO-DEVNET-${activePactId}` : "PO-DEVNET-LIVE",
          amountUsdCents: 2000,
          supplierLabel: "Distribuidora Aurora",
        }),
      });
      const data = (await res.json()) as {
        mode?: string;
        status?: string;
        reference?: string;
        payoutId?: string;
        message?: string;
        error?: string;
      };
      setBolivarResult({
        mode: data.mode ?? (res.ok ? "sandbox" : "error"),
        status: data.status ?? (res.ok ? "submitted" : "rejected"),
        reference: data.payoutId ?? data.reference,
        message: data.message ?? data.error ?? "Solicitud enviada a Bolívar Connect.",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBolivarBusy(false);
    }
  }

  return (
    <div className="stack">
      <motion.section
        className={styles.liveHero}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className={styles.liveHeroInner}>
          <div className={styles.badgeRow}>
            <span className={styles.devnetBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              Operación en vivo · Solana Devnet
            </span>
            {activePactId ? (
              <span className={styles.privyBadge}>Pact activo #{activePactId}</span>
            ) : null}
          </div>

          <h2 className={styles.heroTitle}>
            {compact ? "Tu crédito paso a paso" : "Tu Pact en vivo, de principio a fin"}
          </h2>
          <p className={styles.heroSub}>
            Cada acción ejecuta una transacción real en Solana Devnet y genera su comprobante
            verificable en el explorador.
          </p>

          <div className={styles.statsGrid}>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Nivel actual</span>
              <span className={`${styles.statVal} ${styles.statValMint}`}>
                {loading ? "Leyendo…" : `Nivel ${snapshot?.carmen?.level ?? 2}`}
              </span>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Tope disponible</span>
              <span className={styles.statVal}>
                {loading ? "…" : `US$${(snapshot?.carmen?.limitUsd ?? 250).toFixed(2)}`}
              </span>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Pedidos registrados</span>
              <span className={`${styles.statVal} ${styles.statValCyan}`}>
                {loading ? "…" : `${snapshot?.carmen?.poCount ?? 0} pedidos`}
              </span>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Entregas confirmadas</span>
              <span className={`${styles.statVal} ${styles.statValMint}`}>
                {loading ? "…" : `${snapshot?.carmen?.confirmedDeliveries ?? 0} verificadas`}
              </span>
            </div>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.82rem",
                color: "#cbd5e1",
                fontWeight: 600,
              }}
            >
              <span>Avance del ciclo</span>
              <strong>
                {completedCount}/{STEPS.length} completados ({progressPct}%)
              </strong>
            </div>
            <div
              style={{
                height: 8,
                borderRadius: 999,
                background: "rgba(255,255,255,0.12)",
                overflow: "hidden",
              }}
            >
              <motion.div
                style={{
                  height: "100%",
                  borderRadius: 999,
                  background: "linear-gradient(90deg, #9945FF 0%, #19C3D6 55%, #14F195 100%)",
                }}
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 20 }}
              />
            </div>
          </div>

          <div className="row" style={{ gap: 10 }}>
            <button
              type="button"
              className={styles.mintBtn}
              disabled={runningAll || runningStep !== null || !snapshot?.executorReady}
              onClick={() => void runFullLifecycle()}
            >
              {runningAll ? "Procesando ciclo completo…" : "Probar ciclo completo automático"}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={bolivarBusy}
              onClick={() => void triggerBolivarSandboxPayout()}
            >
              {bolivarBusy ? "Solicitando pago en Bs…" : "Cobrar en Bolívares (Bs)"}
            </button>
            {!auth.authenticated ? (
              <Link href="/app" className={styles.primaryBtn}>
                Abrir App →
              </Link>
            ) : null}
          </div>
        </div>
      </motion.section>

      <AnimatePresence>
        {error ? (
          <motion.p
            className="notice notice-alert"
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>

      {bolivarResult ? (
        <motion.section
          className="card"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="card-head">
            <h3>Liquidación en Bolívares (Bolívar Connect)</h3>
            <span className="pill pill-ok">{bolivarResult.mode}</span>
          </div>
          <p style={{ margin: 0 }}>
            <strong>Estado:</strong> {bolivarResult.status}
            {bolivarResult.reference ? ` · Ref: ${bolivarResult.reference}` : ""} —{" "}
            {bolivarResult.message}
          </p>
        </motion.section>
      ) : null}

      {/* Real user-configurable order builder (writes exact SKU, qty & price on-chain!) */}
      <section className="card stack" aria-labelledby="order-builder-title">
        <div className="card-head" style={{ marginBottom: 4 }}>
          <div>
            <h3 id="order-builder-title" style={{ margin: 0 }}>
              Configura tu pedido de mercancía
            </h3>
            <p className="tiny muted" style={{ margin: "4px 0 0" }}>
              Lo que escribas aquí (producto, cantidad, precio y condiciones) se registra directo en
              el contrato de Solana Devnet.
            </p>
          </div>
          <span className={exceedsCap ? "pill pill-alert" : "pill pill-ok"}>
            Total: US${orderTotalUsd.toFixed(2)} / Tope US${maxCapUsd.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-3" style={{ gap: 12 }}>
          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-product">
              Mercancía / Producto
            </label>
            <input
              id="order-product"
              type="text"
              value={productName}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Ej: Harina de maíz 1kg"
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-sku">
              Código / SKU (en cadena)
            </label>
            <input
              id="order-sku"
              type="text"
              value={sku}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setSku(e.target.value.toUpperCase().slice(0, 16))}
              placeholder="HARINA-1KG"
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-supplier">
              Proveedor verificado
            </label>
            <input id="order-supplier" type="text" value="Distribuidora Aurora" readOnly />
          </div>
        </div>

        <div className="grid grid-4" style={{ gap: 12 }}>
          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-qty">
              Cantidad (unidades)
            </label>
            <input
              id="order-qty"
              type="number"
              min={1}
              max={500}
              value={qty}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-price">
              Precio unitario (US$)
            </label>
            <input
              id="order-price"
              type="number"
              min={0.5}
              max={250}
              step={0.5}
              value={unitPriceUsd}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setUnitPriceUsd(Math.max(0.1, Number(e.target.value) || 0.5))}
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-term">
              Plazo (días)
            </label>
            <select
              id="order-term"
              value={termDays}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setTermDays(Number(e.target.value))}
            >
              <option value={15}>15 días</option>
              <option value={30}>30 días</option>
              <option value={45}>45 días</option>
            </select>
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label className="label" htmlFor="order-repay">
              Abono por cada venta
            </label>
            <select
              id="order-repay"
              value={repayBps}
              disabled={Boolean(results["create-and-order"])}
              onChange={(e) => setRepayBps(Number(e.target.value))}
            >
              <option value={800}>8% de cada venta</option>
              <option value={1000}>10% de cada venta</option>
              <option value={1200}>12% de cada venta</option>
            </select>
          </div>
        </div>

        {/* PDF Quote Upload with real client-side SHA-256 hashing (zero PII on-chain) */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 16px",
            borderRadius: 18,
            border: quoteFile ? "1px solid rgba(5, 150, 105, 0.45)" : "1px dashed var(--line-strong)",
            background: quoteFile ? "var(--ok-bg)" : "var(--surface-2)",
          }}
        >
          <div style={{ display: "grid", gap: 4 }}>
            <strong style={{ fontSize: "0.9rem" }}>
              Cotización o factura del proveedor (PDF)
            </strong>
            {quoteFile ? (
              <span style={{ fontSize: "0.8rem", color: "var(--ok-text)", fontWeight: 600 }}>
                ✓ {quoteFile.name} ({quoteFile.sizeKb} KB) · Huella SHA-256:{" "}
                <span className="mono">
                  {quoteFile.sha256Hex.slice(0, 12)}…{quoteFile.sha256Hex.slice(-8)}
                </span>{" "}
                (solo la huella va a Solana Devnet, nunca tus datos personales)
              </span>
            ) : (
              <span className="tiny muted">
                Sube el PDF de tu proveedor para sellar su huella criptográfica SHA-256 directo en
                el Pact.
              </span>
            )}
          </div>

          <div className="row" style={{ gap: 8 }}>
            <label
              className={styles.secondaryBtn}
              style={{ minHeight: 38, padding: "0 14px", fontSize: "0.82rem", cursor: "pointer" }}
            >
              {quoteFile ? "Cambiar PDF" : "Subir cotización PDF"}
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={Boolean(results["create-and-order"])}
                onChange={(e) => void handlePdfUpload(e)}
                style={{ display: "none" }}
              />
            </label>
            {!quoteFile && !results["create-and-order"] ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ minHeight: 38, padding: "0 14px", fontSize: "0.82rem" }}
                onClick={() => void loadSampleQuotePdf()}
              >
                Generar PDF cotización
              </button>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 10,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
            <span style={{ fontSize: "0.9rem", fontWeight: 700 }}>
              Pedido: {qty} × {productName || "Mercancía"} ={" "}
              <strong style={{ color: "var(--brand-deep)" }}>US${orderTotalUsd.toFixed(2)}</strong>
            </span>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}>
              <span className="muted">Cierre diario en Bs (US$):</span>
              <input
                type="number"
                min={1}
                max={200}
                value={saleUsd}
                onChange={(e) => setSaleUsd(Math.max(1, Number(e.target.value) || 1))}
                style={{ width: 72, padding: "4px 8px" }}
              />
            </label>
          </div>

          {results["create-and-order"] ? (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setResults({});
                setActivePactId(null);
                setActivePoIndex(null);
              }}
            >
              Crear otro pedido nuevo
            </button>
          ) : (
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={exceedsCap || runningStep !== null || runningAll || !snapshot?.executorReady}
              onClick={() => void runStep("create-and-order")}
            >
              {runningStep === "create-and-order"
                ? "Registrando en Devnet…"
                : `Solicitar pedido (US$${orderTotalUsd.toFixed(2)})`}
            </button>
          )}
        </div>
      </section>

      <section className={styles.stepList} aria-label="Pasos del crédito en vivo">
        {STEPS.map((step, index) => {
          const done = results[step.id];
          const isRunning = runningStep === step.id;
          const prevDone = index === 0 || Boolean(results[STEPS[index - 1].id]);
          const disabled =
            runningAll ||
            runningStep !== null ||
            !snapshot?.executorReady ||
            Boolean(done) ||
            !prevDone ||
            (index === 0 && exceedsCap);

          const liveDesc =
            step.id === "create-and-order"
              ? `Crea tu pedido real de ${qty} × ${productName || "mercancía"} (${sku || "SKU"}) a US$${Number(unitPriceUsd).toFixed(2)} = US$${orderTotalUsd.toFixed(2)}.`
              : step.id === "fund-and-escrow"
                ? `Deposita US$${orderTotalUsd.toFixed(2)} protegidos en custodia del programa hasta que llegue tu mercancía.`
                : step.id === "daily-close"
                  ? `Registra US$${Number(saleUsd).toFixed(2)} cobrados por Pago Móvil y liquida el cierre diario en hora de Caracas.`
                  : step.desc;

          return (
            <motion.article
              key={step.id}
              className={`${styles.stepCard} ${done ? styles.stepCardDone : ""} ${
                isRunning || (!done && prevDone) ? styles.stepCardActive : ""
              }`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
            >
              <div className={styles.stepNum}>{done ? "✓" : step.num}</div>
              <div>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                  <span className="pill">{step.role}</span>
                </div>
                <p className={styles.stepDesc}>{done ? done.summary : liveDesc}</p>
                {done ? (
                  <div className={styles.stepTxRow}>
                    <a
                      href={done.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.txChip}
                    >
                      Confirmado · Slot #{done.slot} · Ver comprobante ↗
                    </a>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                className={done ? styles.secondaryBtn : styles.primaryBtn}
                disabled={disabled}
                onClick={() => void runStep(step.id)}
              >
                {isRunning ? "Procesando…" : done ? "Listo ✓" : step.cta}
              </button>
            </motion.article>
          );
        })}
      </section>

      {snapshot && snapshot.recentTransactions.length > 0 ? (
        <section className="card">
          <div className="card-head">
            <h3>Actividad verificada en Solana Devnet</h3>
            <a
              href={`https://explorer.solana.com/address/${snapshot.programId}?cluster=devnet`}
              target="_blank"
              rel="noreferrer"
              className="pill pill-ok"
            >
              Solana Explorer ↗
            </a>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Comprobante</th>
                  <th>Bloque</th>
                  <th>Estado</th>
                  <th>Ver</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.recentTransactions.slice(0, 6).map((tx) => (
                  <tr key={tx.signature}>
                    <td className="mono">
                      {tx.signature.slice(0, 12)}…{tx.signature.slice(-8)}
                    </td>
                    <td className="num">{tx.slot}</td>
                    <td>
                      <span className={tx.ok ? "pill pill-ok" : "pill pill-alert"}>
                        {tx.ok ? "Confirmada" : "Error"}
                      </span>
                    </td>
                    <td>
                      <a href={tx.explorerUrl} target="_blank" rel="noreferrer">
                        Explorer ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
