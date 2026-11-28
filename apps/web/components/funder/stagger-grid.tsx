"use client";

/**
 * Staggered entrance wrapper for server-rendered card grids.
 *
 * The page keeps rendering cards on the server; this boundary only supplies the
 * motion container so each card settles in with a small offset. Under
 * `prefers-reduced-motion` every variant collapses to "no movement" (the shared
 * primitives own that decision, this component never overrides it).
 */

import { Children, type ReactNode } from "react";
import { Stagger, StaggerItem } from "../motion/primitives";
import s from "../audit/observatory.module.css";

export function StaggerGrid({
  children,
  stagger = 0.07,
  className,
}: {
  children: ReactNode;
  stagger?: number;
  className?: string;
}) {
  return (
    <Stagger className={className ?? s.funderGrid} stagger={stagger}>
      {Children.toArray(children).map((child, index) => (
        <StaggerItem key={index} className={s.gridItem}>
          {child}
        </StaggerItem>
      ))}
    </Stagger>
  );
}
