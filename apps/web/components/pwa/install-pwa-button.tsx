"use client";

/**
 * Install affordance for the landing (this lane does not edit `app/page.tsx`;
 * it exports the pieces another lane can drop in).
 *
 * Behaviour, in order:
 *  1. Already launched as an installed app → render nothing. An "install" button
 *     inside the installed app is noise, and offering it is a bug report.
 *  2. The browser fired `beforeinstallprompt` → one real button that shows the
 *     browser's own dialog. The event is not Chrome-specific, it is progressive:
 *     Safari and Firefox simply never fire it.
 *  3. No prompt (iOS Safari, Firefox, a browser that already dismissed it) →
 *     short per-device instructions, because on iPhone the install lives in the
 *     Share sheet and no page can call it.
 *
 * Copy is plain Spanish for the borrower and says nothing technical: no
 * "manifest", no "service worker", no "PWA".
 */

import { useCallback, useEffect, useState } from "react";

/** The beforeinstallprompt event, which the DOM lib does not type yet. */
type InstallPromptEvent = Event & {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type InstallStep = { device: string; steps: string };

export const INSTALL_STEPS: InstallStep[] = [
  {
    device: "Android (Chrome)",
    steps: "Abre el menú ⋮ y elige «Instalar aplicación» o «Agregar a la pantalla principal».",
  },
  {
    device: "iPhone o iPad (Safari)",
    steps: "Toca el botón Compartir y después «Agregar a pantalla de inicio».",
  },
  {
    device: "Computadora (Chrome o Edge)",
    steps: "Usa el ícono de instalar que aparece en la barra de direcciones.",
  },
];

/** True when the page is already running as the installed app. */
function isInstalledApp() {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return standalone || iosStandalone === true;
}

export function InstallPwaInstructions({ className }: { className?: string }) {
  return (
    <ul className={className}>
      {INSTALL_STEPS.map((step) => (
        <li key={step.device}>
          <strong>{step.device}:</strong> {step.steps}
        </li>
      ))}
    </ul>
  );
}

export function InstallPwaButton({
  className = "button ghost",
  label = "Agregar Fiapact a la pantalla de inicio",
}: {
  className?: string;
  label?: string;
}) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    if (isInstalledApp()) {
      setInstalled(true);
      return;
    }

    const onBeforeInstallPrompt = (event: Event) => {
      // Keep the browser's own dialog instead of the automatic mini-infobar, so
      // the button decides when it appears.
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setShowSteps(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleClick = useCallback(async () => {
    if (!promptEvent) {
      // No native prompt available: answer with the honest manual steps.
      setShowSteps((current) => !current);
      return;
    }

    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setPromptEvent(null);
  }, [promptEvent]);

  if (installed) return null;

  return (
    <div className="stack">
      <button type="button" className={className} onClick={handleClick}>
        {label}
      </button>
      {showSteps ? <InstallPwaInstructions /> : null}
      <p className="mono">
        Instalada, Fiapact abre sin la barra del navegador. Sigue siendo el piloto: dólares digitales
        de prueba, no dinero real.
      </p>
    </div>
  );
}
