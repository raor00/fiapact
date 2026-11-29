/**
 * FiapactLogo — elevated animated A2 Bucle squircle mark + commercial wordmark.
 *
 * Synthesizes the recommended A2 return-loop ("f" that pays itself back) with
 * smooth rounded squircle geometry, animated return-flow loop + orbital spin on
 * mount/hover, and the V2 Solana-native + Trust Blue color system: Obsidian
 * (#0E0E10), Solana Purple (#9945FF), Trust Cyan (#19C3D6), and Solana Mint
 * (#14F195). Zero crypto jargon in accessible text so this component is safe
 * across borrower, guided, landing, and ops shells.
 */

export function FiapactMark({
  size = 32,
  animated = true,
  spinOnMount = false,
  className,
}: {
  size?: number;
  animated?: boolean;
  spinOnMount?: boolean;
  className?: string;
}) {
  const classes = [
    "fiapact-mark",
    animated ? "fiapact-mark-animated" : "",
    spinOnMount ? "fiapact-mark-spin-in" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={classes}
    >
      {/* Rounded obsidian squircle */}
      <rect width="64" height="64" rx="18" fill="#0E0E10" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="17.25"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />

      {/* Base return loop ("f" going out and looping back — pays itself back) */}
      <path
        d="M25 50V22C25 15.925 29.925 11 36 11C42.075 11 47 15.925 47 22V28"
        stroke="#9945FF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fiapact-loop-track"
      />
      {/* Traveling light pulse along the return loop */}
      {animated ? (
        <path
          d="M25 50V22C25 15.925 29.925 11 36 11C42.075 11 47 15.925 47 22V28"
          stroke="#14F195"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="fiapact-loop-flow"
        />
      ) : null}

      {/* Return arrowhead */}
      <path
        d="M40.5 23.5L47 30L53.5 23.5"
        stroke="#9945FF"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Twin Pact bars: Cyan (custody / transparency) + Mint (repaid / growth) */}
      <rect x="14" y="27.5" width="21" height="5" rx="2.5" fill="#19C3D6" className="fiapact-bar-top" />
      <rect x="14" y="36" width="21" height="5" rx="2.5" fill="#14F195" className="fiapact-bar-bottom" />
    </svg>
  );
}

export function FiapactLogo({
  size = 30,
  inverted = false,
  animated = true,
  spinOnMount = false,
  className,
}: {
  size?: number;
  inverted?: boolean;
  animated?: boolean;
  spinOnMount?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`fiapact-logo${inverted ? " fiapact-logo-inverted" : ""}${className ? ` ${className}` : ""}`}
    >
      <FiapactMark size={size} animated={animated} spinOnMount={spinOnMount} />
      <span className="fiapact-wordmark">
        <span>fia</span>
        <span className="fiapact-wordmark-accent">pact</span>
      </span>
    </span>
  );
}
