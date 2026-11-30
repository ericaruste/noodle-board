import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

/** `sm` sits on the noodle. `md` matches the element port. */
export type NoodleHandlerSize = "sm" | "md";

/** `target` is the resting ring. `default` is the filled dot for hover and press. */
export type NoodleHandlerState = "default" | "target";

type NoodleHandlerProps = {
  /** Leave unset for `md`, the same size as the element port. */
  size?: NoodleHandlerSize;
  className?: string;
  style?: CSSProperties;
  onPointerEnter?: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerLeave?: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerDown?: (event: ReactPointerEvent<HTMLSpanElement>) => void;
};

const circleClass: Record<NoodleHandlerSize, string> = {
  sm: "size-brand-scale-8",
  md: "size-brand-scale-12",
};

const paint: Record<NoodleHandlerState, string> = {
  default:
    "bg-mapped-surface-marker [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker-light)]",
  target:
    "bg-mapped-surface-marker-light [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker)]",
};

/** Handle on a selected noodle. The ring is at rest. The filled dot is hover and press. */
export function NoodleHandler({
  size = "md",
  className = "",
  style,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
}: NoodleHandlerProps) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [pressed]);
  const state: NoodleHandlerState = hovered || pressed ? "default" : "target";
  return (
    <span
      data-noodle-handler=""
      data-state={state}
      data-size={size}
      style={style}
      className={`relative inline-flex shrink-0 rounded-full ${circleClass[size]} ${paint[state]} ${className}`}
      onPointerEnter={(event) => {
        setHovered(true);
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        setHovered(false);
        onPointerLeave?.(event);
      }}
      onPointerDown={(event) => {
        if (event.button === 0) setPressed(true);
        onPointerDown?.(event);
      }}
    />
  );
}
