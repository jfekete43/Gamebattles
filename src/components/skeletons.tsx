import { Container } from "./ui";

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="animate-pulse rounded-2xl border border-ink-700 bg-ink-900/80">
      <div className="h-14 border-b border-ink-700" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-ink-800 px-5 py-4 last:border-0">
          <div className="size-10 rounded-lg bg-ink-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-40 rounded bg-ink-800" />
            <div className="h-4 w-64 max-w-full rounded bg-ink-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PanelSkeleton() {
  return <div aria-hidden className="h-72 animate-pulse rounded-2xl border border-ink-700 bg-ink-900/80" />;
}

export function PageSkeleton() {
  return (
    <Container className="py-10">
      <div aria-hidden className="animate-pulse">
        <div className="h-4 w-56 rounded bg-ink-800" />
        <div className="mt-6 flex items-center gap-4">
          <div className="size-16 rounded-lg bg-ink-800" />
          <div className="space-y-2">
            <div className="h-4 w-32 rounded bg-ink-800" />
            <div className="h-8 w-64 rounded bg-ink-800" />
          </div>
        </div>
        <div className="mt-12 space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-12 rounded-lg bg-ink-900" />
          ))}
        </div>
      </div>
    </Container>
  );
}
