import type { PerkTier } from "@/lib/awards";
import { MediaImage } from "./media-image";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZES: Record<AvatarSize, { box: string; text: string; pad: string }> = {
  xs: { box: "size-6", text: "text-[10px]", pad: "p-px" },
  sm: { box: "size-8", text: "text-xs", pad: "p-0.5" },
  md: { box: "size-12", text: "text-lg", pad: "p-[3px]" },
  lg: { box: "size-20", text: "text-3xl", pad: "p-1" },
  xl: { box: "size-28 sm:size-32", text: "text-4xl", pad: "p-1.5" },
};

/** Avatar frames earned with championship trophies. */
export const FRAMES: Record<PerkTier, { ring: string; label: string }> = {
  gold: {
    ring: "bg-gradient-to-br from-amber-100 via-amber-400 to-amber-700 shadow-[0_0_22px_-4px] shadow-amber-400/70",
    label: "Gold frame: championship winner",
  },
  silver: {
    ring: "bg-gradient-to-br from-white via-slate-300 to-slate-500 shadow-[0_0_18px_-6px] shadow-slate-200/60",
    label: "Silver frame: championship finalist",
  },
  bronze: {
    ring: "bg-gradient-to-br from-orange-200 via-orange-500 to-orange-900",
    label: "Bronze frame: championship semifinalist",
  },
  steel: {
    ring: "bg-gradient-to-br from-sky-200 via-slate-500 to-slate-800",
    label: "Steel frame: championship qualifier",
  },
};

function initial(name: string): string {
  const first = Array.from(name.trim()).find((ch) => /[\p{L}\p{N}]/u.test(ch));
  return (first ?? "?").toUpperCase();
}

/** A player's picture, or their initial, inside the frame their trophies earned. */
export function Avatar({
  name,
  src,
  frame = null,
  size = "md",
  className = "",
}: {
  name: string;
  src: string | null;
  frame?: PerkTier | null;
  size?: AvatarSize;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      title={frame ? FRAMES[frame].label : undefined}
      className={`inline-flex shrink-0 rounded-full ${s.box} ${frame ? `${FRAMES[frame].ring} ${s.pad}` : "bg-ink-700 p-px"} ${className}`}
    >
      <span className="block size-full overflow-hidden rounded-full bg-ink-900">
        {src ? (
          <MediaImage src={src} alt="" className="size-full object-cover" />
        ) : (
          <span
            aria-hidden
            className={`flex size-full items-center justify-center bg-gradient-to-br from-ink-700 to-ink-850 font-display font-bold text-ink-100 ${s.text}`}
          >
            {initial(name)}
          </span>
        )}
      </span>
    </span>
  );
}
