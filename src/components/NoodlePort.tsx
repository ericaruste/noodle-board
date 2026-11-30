import type { CSSProperties } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, type LucideIcon } from "lucide-react";
import type { SideId } from "../lib/attachment";

export type NoodlePortState = "zone" | "target" | "zone-hover" | "hover";

/** `sm` is the default: 8px dots and 12px hovers. `md` is 12 and 16. `lg` is 16 and 20. */
export type NoodlePortSize = "sm" | "md" | "lg";

type NoodlePortProps = {
  /** Painted variant. Leave unset for the filled dot. */
  state?: NoodlePortState;
  /** Which side of the element this port sits on. The arrow points that way. Leave unset for the bottom. */
  side?: SideId;
  /** Leave unset for `sm`. */
  size?: NoodlePortSize;
  className?: string;
  style?: CSSProperties;
};

const circleClass: Record<NoodlePortSize, Record<"dot" | "hover", string>> = {
  sm: { dot: "size-brand-scale-8", hover: "size-brand-scale-12" },
  md: { dot: "size-brand-scale-12", hover: "size-brand-scale-16" },
  lg: { dot: "size-brand-scale-16", hover: "size-brand-scale-20" },
};

/** Lucide chevron, 4px smaller than the hover circle. A chevron is balanced, so it sits in the middle without a nudge. */
const arrowClass: Record<NoodlePortSize, string> = {
  sm: "size-brand-scale-8",
  md: "size-brand-scale-12",
  lg: "size-brand-scale-16",
};

const paint: Record<NoodlePortState, string> = {
  zone: "bg-mapped-surface-marker [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker-light)]",
  target:
    "bg-mapped-surface-marker-light [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker)]",
  "zone-hover":
    "bg-mapped-surface-marker-light text-mapped-icon-marker [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker)]",
  hover: "bg-mapped-surface-marker-hover text-mapped-icon-marker-hover",
};

const arrowForSide: Record<SideId, LucideIcon> = {
  top: ChevronUp,
  right: ChevronRight,
  bottom: ChevronDown,
  left: ChevronLeft,
};

const drawsArrow = new Set<NoodlePortState>(["zone-hover", "hover"]);

function circleKind(state: NoodlePortState): "dot" | "hover" {
  return drawsArrow.has(state) ? "hover" : "dot";
}

/** Connection dot. The circle follows `size` and `state`. `zone-hover` and `hover` draw the arrow for `side`. */
export function NoodlePort({
  state = "zone",
  side = "bottom",
  size = "sm",
  className = "",
  style,
}: NoodlePortProps) {
  const Arrow = arrowForSide[side];
  return (
    <span
      data-noodle-port=""
      data-state={state}
      data-side={side}
      data-size={size}
      style={style}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${circleClass[size][circleKind(state)]} ${paint[state]} ${className}`}
    >
      {drawsArrow.has(state) ? (
        <Arrow className={`block shrink-0 ${arrowClass[size]}`} strokeWidth={2} aria-hidden />
      ) : null}
    </span>
  );
}

const previewStates: NoodlePortState[] = ["zone", "target", "zone-hover", "hover"];
const previewSizes: NoodlePortSize[] = ["sm", "md", "lg"];
const previewSides: SideId[] = ["top", "right", "bottom", "left"];

export function NoodlePortPreview() {
  return (
    <main className="flex min-h-screen flex-col gap-brand-scale-24 bg-mapped-surface-page p-brand-scale-24">
      <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
        Noodle port
      </p>
      {previewSizes.map((size) => (
        <div key={size} className="flex flex-col gap-brand-scale-8">
          <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
            {size}
          </p>
          <div className="flex items-end gap-brand-scale-32">
            {previewStates.map((state) => (
              <div key={state} className="flex flex-col items-center gap-brand-scale-8">
                <NoodlePort state={state} size={size} />
                <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
                  {state}
                </p>
              </div>
            ))}
          </div>
        </div>
      ))}
      {previewSides.map((side) => (
        <div key={side} className="flex flex-col gap-brand-scale-8">
          <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
            {side}
          </p>
          <div className="flex items-end gap-brand-scale-32">
            {(["zone-hover", "hover"] as const).map((state) => (
              <div key={state} className="flex flex-col items-center gap-brand-scale-8">
                <NoodlePort state={state} side={side} />
                <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
                  {state}
                </p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </main>
  );
}
