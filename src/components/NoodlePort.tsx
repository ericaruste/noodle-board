import type { CSSProperties } from "react";
import { ArrowDown } from "lucide-react";

export type NoodlePortState = "zone" | "target" | "zone-hover" | "hover";

type NoodlePortProps = {
  /** Painted variant. Leave unset for the 8px filled dot. */
  state?: NoodlePortState;
  className?: string;
  style?: CSSProperties;
};

const sizeClass: Record<NoodlePortState, string> = {
  zone: "size-brand-scale-8",
  target: "size-brand-scale-8",
  "zone-hover": "size-brand-scale-12",
  hover: "size-brand-scale-12",
};

const paint: Record<NoodlePortState, string> = {
  zone: "bg-mapped-surface-marker [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker-light)]",
  target: "[box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker)]",
  "zone-hover":
    "text-mapped-icon-marker [box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-marker)]",
  hover: "bg-mapped-surface-marker-hover text-mapped-icon-marker-hover",
};

const drawsArrow = new Set<NoodlePortState>(["zone-hover", "hover"]);

/** Connection dot. `zone` and `target` are 8px. `zone-hover` and `hover` are 12px and draw a down arrow. */
export function NoodlePort({ state = "zone", className = "", style }: NoodlePortProps) {
  return (
    <span
      data-noodle-port=""
      data-state={state}
      style={style}
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${sizeClass[state]} ${paint[state]} ${className}`}
    >
      {drawsArrow.has(state) ? (
        <ArrowDown
          className="size-brand-scale-8 stroke-[length:var(--alias-border-width-xsm)]"
          aria-hidden
        />
      ) : null}
    </span>
  );
}

const previewStates: NoodlePortState[] = ["zone", "target", "zone-hover", "hover"];

export function NoodlePortPreview() {
  return (
    <main className="flex min-h-screen flex-col gap-brand-scale-24 bg-mapped-surface-page p-brand-scale-24">
      <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
        Noodle port
      </p>
      <div className="flex items-end gap-brand-scale-32">
        {previewStates.map((state) => (
          <div key={state} className="flex flex-col items-center gap-brand-scale-8">
            <NoodlePort state={state} />
            <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
              {state}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
