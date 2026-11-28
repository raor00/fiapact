/**
 * One radio option rendered as a tappable consequence card.
 *
 * Native `input[type=radio]` inside a `label` keeps arrow-key navigation, focus
 * and screen-reader semantics without a custom roving-tabindex widget; the card
 * only adds the border, the pressed state and the consequence sentence.
 */

import type { ReactNode } from "react";

type Props = {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: string;
  children: ReactNode;
  disabled?: boolean;
};

export function ChoiceCard({ name, value, checked, onChange, title, children, disabled }: Props) {
  const id = `${name}-${value}`;
  return (
    <label
      htmlFor={id}
      style={{
        display: "flex",
        gap: "var(--space-3)",
        alignItems: "flex-start",
        padding: "var(--space-3) var(--space-4)",
        border: `1px solid ${checked ? "var(--signal)" : "var(--line)"}`,
        borderLeft: `2px solid ${checked ? "var(--signal)" : "var(--line-strong)"}`,
        borderRadius: "0 var(--radius-md) var(--radius-md) 0",
        background: checked
          ? "color-mix(in srgb, var(--signal) 7%, var(--bg-elevated))"
          : "var(--bg-elevated)",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
        transitionProperty: "border-color, background-color",
        transitionDuration: "120ms",
      }}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        style={{ width: "auto", maxWidth: "none", marginTop: 4, accentColor: "var(--signal)" }}
      />
      <span style={{ display: "block" }}>
        <span style={{ display: "block", fontWeight: 650, color: "var(--fg)", lineHeight: 1.3 }}>
          {title}
        </span>
        <span
          style={{
            display: "block",
            color: "var(--fg-muted)",
            fontSize: "var(--step--1)",
            lineHeight: 1.5,
            marginTop: 2,
          }}
        >
          {children}
        </span>
      </span>
    </label>
  );
}
