/**
 * FiapactLogo — elevated A2 Bucle squircle mark + geometric wordmark.
 *
 * Synthesizes the recommended A2 return-loop ("f" that pays itself back) with
 * smooth rounded squircle geometry and the V2 Solana-native + Trust Blue color
 * system: Obsidian (#0E0E10), Solana Purple (#9945FF), Trust Cyan (#19C3D6),
 * and Solana Mint (#14F195). Zero crypto jargon in accessible text so this
 * component is safe across borrower, guided, landing, and ops shells.
 */

export function FiapactMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Rounded obsidian squircle */}
      <rect width="64" height="64" rx="18" fill="#0E0E10" />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1.5" />

      {/* Return loop ("f" going out and looping back — pays itself back) */}
      <path
        d="M25 50V22C25 15.925 29.925 11 36 11C42.075 11 47 15.925 47 22V28"
        stroke="#9945FF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Return arrowhead */}
      <path
        d="M40.5 23.5L47 30L53.5 23.5"
        stroke="#9945FF"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Twin Pact bars: Cyan (custody / transparency) + Mint (repaid / growth) */}
      <rect x="14" y="27.5" width="21" height="5" rx="2.5" fill="#19C3D6" />
      <rect x="14" y="36" width="21" height="5" rx="2.5" fill="#14F195" />
    </svg>
  );
}

export function FiapactLogo({
  size = 30,
  inverted = false,
  className,
}: {
  size?: number;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <span className={`fiapact-logo${inverted ? " fiapact-logo-inverted" : ""}${className ? ` ${className}` : ""}`}>
      <FiapactMark size={size} />
      <span className="fiapact-wordmark">
        <span>fia</span>
        <span className="fiapact-wordmark-accent">pact</span>
      </span>
    </span>
  );
}
