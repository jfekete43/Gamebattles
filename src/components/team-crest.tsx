import type { CrestInfo } from "@/lib/data/entries";
import { textOn } from "@/lib/colors";
import { MediaImage } from "./media-image";

export type CrestSize = "xs" | "sm" | "md" | "lg" | "xl";

const BOX: Record<CrestSize, string> = {
  xs: "size-6",
  sm: "size-9",
  md: "size-12",
  lg: "size-20",
  xl: "size-28 sm:size-36",
};

const TEXT: Record<CrestSize, string> = {
  xs: "text-[7px]",
  sm: "text-[9px]",
  md: "text-[11px]",
  lg: "text-lg",
  xl: "text-2xl sm:text-3xl",
};

/** Five-letter tags step down a size so they stay inside the shield. */
const LONG_TEXT: Record<CrestSize, string> = {
  xs: "text-[5.5px]",
  sm: "text-[7px]",
  md: "text-[9px]",
  lg: "text-sm",
  xl: "text-xl sm:text-2xl",
};

function tracking(tag: string): string {
  return tag.length >= 5 ? "tracking-tight" : tag.length === 4 ? "tracking-normal" : "tracking-wide";
}

const SHIELD = "polygon(50% 0, 100% 11%, 100% 58%, 50% 100%, 0 58%, 0 11%)";

/**
 * A team's crest: its logo, or a shield in its colors with its tag. Large
 * crests carry a star for every championship the team has won.
 */
export function TeamCrest({
  crest,
  size = "md",
  titles = 0,
  className = "",
}: {
  crest: CrestInfo;
  size?: CrestSize;
  titles?: number;
  className?: string;
}) {
  const showStars = titles > 0 && (size === "lg" || size === "xl");
  return (
    <span className={`inline-flex shrink-0 flex-col items-center ${className}`}>
      {showStars && <TitleStars count={titles} />}
      {crest.logoUrl ? (
        <span
          className={`${BOX[size]} block overflow-hidden rounded-[22%] bg-ink-950`}
          style={{ boxShadow: `0 0 0 ${size === "xl" || size === "lg" ? 3 : 2}px ${crest.primaryColor}` }}
        >
          <MediaImage src={crest.logoUrl} alt="" className="size-full object-contain" />
        </span>
      ) : (
        <span
          aria-hidden
          className={`${BOX[size]} ${crest.tag.length >= 5 ? LONG_TEXT[size] : TEXT[size]} ${tracking(crest.tag)} flex items-center justify-center font-display font-bold`}
          style={{
            clipPath: SHIELD,
            color: textOn(crest.primaryColor),
            background: `linear-gradient(160deg, ${crest.primaryColor} 0%, ${crest.primaryColor} 60%, ${crest.secondaryColor} 60.5%, ${crest.secondaryColor} 100%)`,
          }}
        >
          <span className="-mt-[14%] leading-none">{crest.tag}</span>
        </span>
      )}
    </span>
  );
}

export function TitleStars({ count, className = "" }: { count: number; className?: string }) {
  const shown = Math.min(count, 5);
  const label = `${count} championship title${count === 1 ? "" : "s"}`;
  return (
    <span role="img" aria-label={label} title={label} className={`mb-1 flex items-center gap-0.5 text-amber-300 ${className}`}>
      {Array.from({ length: shown }, (_, i) => (
        <StarIcon key={i} className="size-3 drop-shadow-[0_0_4px_rgb(251_191_36/0.6)]" />
      ))}
      {count > shown && <span className="ml-0.5 text-[10px] font-bold">×{count}</span>}
    </span>
  );
}

export function StarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={className}>
      <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
    </svg>
  );
}

/** A name with the team's small crest in front, for lists. */
export function CrestName({
  name,
  crest,
  size = "xs",
}: {
  name: string;
  crest: CrestInfo | null;
  size?: Extract<CrestSize, "xs" | "sm">;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {crest && <TeamCrest crest={crest} size={size} />}
      <span className="truncate">{name}</span>
    </span>
  );
}
