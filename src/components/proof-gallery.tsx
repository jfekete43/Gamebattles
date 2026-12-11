import type { ProofRow } from "@/lib/data/matches";
import { LocalTime } from "./local-time";
import { MediaImage } from "./media-image";

function host(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** One side's screenshots and clip links. Only the two sides and staff get to see these. */
export function ProofGallery({ proofs, empty = "No proof yet." }: { proofs: ProofRow[]; empty?: string }) {
  const images = proofs.filter((p) => p.imageUrl);
  const links = proofs.filter((p) => p.url);
  if (images.length === 0 && links.length === 0) return <p className="text-sm text-ink-500">{empty}</p>;
  return (
    <div className="space-y-3">
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((proof) => (
            <li key={proof.id}>
              <a
                href={proof.imageUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="group block overflow-hidden rounded-lg border border-ink-700 bg-ink-950 hover:border-brand-500/60"
              >
                <MediaImage
                  src={proof.imageUrl!}
                  alt={`Screenshot from ${proof.submittedBy}`}
                  width={proof.width ?? undefined}
                  height={proof.height ?? undefined}
                  className="aspect-video w-full object-cover transition-transform group-hover:scale-[1.03]"
                />
                <span className="block truncate px-2 py-1 text-[11px] text-ink-400">
                  {proof.submittedBy} · <LocalTime date={proof.createdAt} mode="relative" />
                  <span className="sr-only"> (opens full size in a new tab)</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <ul className="space-y-1.5">
          {links.map((proof) => (
            <li key={proof.id} className="flex min-w-0 items-center gap-2 text-sm">
              <a
                href={proof.url!}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="inline-flex min-w-0 items-center gap-1 font-semibold text-brand-400 hover:text-brand-300"
              >
                <span className="truncate">{host(proof.url!)}</span> ↗<span className="sr-only"> (opens in a new tab)</span>
              </a>
              <span className="shrink-0 text-xs text-ink-500">
                {proof.submittedBy} · <LocalTime date={proof.createdAt} mode="relative" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
