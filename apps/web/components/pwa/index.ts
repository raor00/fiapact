/**
 * Installable-shell pieces, exported from one place so a landing screen imports
 * `components/pwa` instead of reaching into individual files.
 *
 * `ServiceWorkerRegistration` is already mounted in the root layout; a page only
 * needs `InstallPwaButton` (self-contained) or `InstallPwaInstructions` (the
 * per-device steps alone, for a custom layout).
 */

export { ServiceWorkerRegistration } from "./register-service-worker";
export { InstallPwaButton, InstallPwaInstructions, INSTALL_STEPS } from "./install-pwa-button";
