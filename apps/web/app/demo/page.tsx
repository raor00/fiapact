import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { getConfig } from "../../lib/chain/cluster";
import { explorerAddressUrl } from "../../lib/chain/explorer";

export const metadata = {
  title: "Video demo (1:40) — Fiapact",
  description:
    "Recorrido completo narrado de Fiapact: inicio inmersivo, Login con Privy, tarjeta 3D, cotización PDF sellada en cadena, transacciones reales en Solana Devnet y flujo en Bolívares.",
};

export default function DemoVideoPage() {
  const config = getConfig();
  const programExplorer = explorerAddressUrl(config.programId, config.cluster, config.rpcUrl);

  return (
    <OpsShell subtitle="Video demo · 1:40" showProvenance={false}>
      <section className="pwa-hero-card" aria-labelledby="demo-video-title">
        <div className="pwa-hero-top">
          <span className="pwa-hero-badge">Demo oficial · 1:40 · Voz + Subtítulos</span>
          <span className="pwa-hero-sub">Solana Devnet · En vivo</span>
        </div>

        <h1
          id="demo-video-title"
          style={{ color: "#ffffff", marginBottom: "10px", fontSize: "clamp(1.6rem, 1.2rem + 1.8vw, 2.4rem)" }}
        >
          Fiapact en acción: transacciones reales en Solana Devnet
        </h1>
        <p className="pwa-hero-caption" style={{ maxWidth: "66ch" }}>
          Grabado directamente desde esta aplicación con transacciones reales en Solana Devnet:
          header flotante, tarjeta 3D, cotización PDF con sello SHA-256, custodia programable,
          flujo de bolívares (Pago Móvil + Bolívar Connect) y verificación abierta sin servidor.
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
            poster="/demo/poster.webp?v=3"
            style={{ display: "block", width: "100%", height: "auto", aspectRatio: "16 / 9" }}
          >
            <source src="/demo/fiapact-demo-master.mp4?v=3" type="video/mp4" />
            Tu navegador no soporta video HTML5. Puedes descargar el archivo MP4 abajo.
          </video>
        </div>

        <div className="pwa-hero-actions">
          <Link className="pwa-hero-btn pwa-hero-btn-primary" href="/app">
            Abrir App en vivo
          </Link>
          <Link className="pwa-hero-btn pwa-hero-btn-secondary" href="/profile#verificar-nivel">
            Verificar nivel en Devnet
          </Link>
          <a
            className="pwa-hero-btn pwa-hero-btn-secondary"
            href="/demo/fiapact-demo-master.mp4"
            download="fiapact-demo-master.mp4"
          >
            Descargar MP4 (5.4 MB)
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
