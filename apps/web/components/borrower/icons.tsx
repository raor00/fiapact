/**
 * Borrower icon set: small inline SVGs, no icon package, no network.
 *
 * Stroke-only, 24px grid, `currentColor`, decorative by default (`aria-hidden`).
 * Kept inside the borrower lane so the shared icon module stays untouched.
 */

type IconProps = { className?: string };

function base(className?: string) {
  return {
    className,
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: "false" as const,
  };
}

export function UserIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.4 3.1-5.6 7-5.6s7 2.2 7 5.6" />
    </svg>
  );
}

export function BagIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M5 8h14l-1.2 11.2H6.2L5 8Z" />
      <path d="M9 8V6.6a3 3 0 0 1 6 0V8" />
    </svg>
  );
}

export function RouteIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="18" cy="18" r="2.2" />
      <path d="M8.2 6H13a3 3 0 0 1 0 6h-2a3 3 0 0 0 0 6h4.8" />
    </svg>
  );
}

export function QrIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2v2h-2zM19 14v2M14 19h2M18 19h2v1" />
    </svg>
  );
}

export function CalendarCheckIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M4 10h16M8 4v3M16 4v3M9 15l2 2 4-4" />
    </svg>
  );
}

export function RepeatIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M4 9a5 5 0 0 1 5-5h9" />
      <path d="M20 15a5 5 0 0 1-5 5H6" />
      <path d="M15 1.8 18.2 4 15 6.2M9 17.8 5.8 20 9 22.2" />
    </svg>
  );
}

export function ArrowRightIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M4 12h15M13.5 6.5 20 12l-6.5 5.5" />
    </svg>
  );
}

export function ShieldIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M12 3.5 19 6v6c0 4-3 6.9-7 8.5-4-1.6-7-4.5-7-8.5V6l7-2.5Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </svg>
  );
}

export function ClockIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}
