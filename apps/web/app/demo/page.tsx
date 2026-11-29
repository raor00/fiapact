import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { getConfig } from "../../lib/chain/cluster";
import { explorerAddressUrl } from "../../lib/chain/explorer";

export const metadata = {
  title: "Video demo (2:04) — Fiapact",
  description:
    "Recorrido completo de Fiapact en 2 minutos: pedido con propósito, custodia en Solana Devnet, confirmación de entrega, Pago Móvil vía Coco y verificación.",
};

export default function DemoVideoPage() {
  const config = getConfig();
  const programExplorer = explorerAddressUrl(config.programId, config.cluster, config.rpcUrl);

  return (
    <OpsShell subtitle="Video demo · 2:04" showProvenance={false}>
      <section className="pwa-hero-card" aria-labelledby="demo-video-title">
        <div className="pwa-hero-top">
          <span className="pwa-hero-badge">Demo oficial · 2:04 · Subtitulado</span>
          <span className="pwa-hero-sub">Solana Devnet · Piloto</span>
        </div>

        <h1
          id="demo-video-title"
          style={{ color: "#ffffff", marginBottom: "10px", fontSize: "clamp(1.6rem, 1.2rem + 1.8vw, 2.4rem)" }}
        >
          Fiapact en acción: el fiado que se paga solo
        </h1>
        <p className="pwa-hero-caption" style={{ maxWidth: "66ch" }}>
          Grabado directamente desde esta aplicación en vivo: pedido en custodia, confirmación de
          entrega, cobro con Pago Móvil vía Coco, cierre del día y verificación del nivel.
        </p>

        <div
          style={{
            borderRadius: "20px",
            overflow: "hidden",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            background: "#000000",
            marginBottom: "20px",
          }}
        >
          <video
            controls
            playsInline
            preload="metadata"
            poster="/demo/poster.webp"
            style={{ display: "block", width: "100%", height: "auto", aspectRatio: "16 / 9" }}
          >
            <source src="/demo/fiapact-demo-master.mp4" type="video/mp4" />
            Tu navegador no soporta video HTML5. Puedes descargar el archivo MP4 abajo.
          </video>
        </div>

        <div className="pwa-hero-actions">
          <Link className="pwa-hero-btn pwa-hero-btn-primary" href="/borrower">
            Probar App PWA
          </Link>
          <Link className="pwa-hero-btn pwa-hero-btn-secondary" href="/profile#verificar-nivel">
            Verificar nivel en Devnet
          </Link>
          <a
            className="pwa-hero-btn pwa-hero-btn-secondary"
            href="/demo/fiapact-demo-master.mp4"
            download="fiapact-demo-master.mp4"
          >
            Descargar MP4 (4.5 MB)
          </a>
          <a
            className="pwa-hero-btn pwa-hero-btn-secondary"
            href={programExplorer}
            target="_blank"
            rel="noreferrer"
          >
            Ver programa en Explorer
          </a>
        </div>
      </section>
    </OpsShell>
  );
}
