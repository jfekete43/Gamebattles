import type { ReactNode } from "react";
import { LogoMark } from "./logo";

export function AuthShell({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div aria-hidden className="absolute -top-40 left-1/2 h-96 w-[640px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-3xl" />
      <div className="relative mx-auto w-full max-w-md px-4 py-16 sm:py-20">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="size-12" />
          <h1 className="mt-5 font-display text-3xl font-bold text-white">{title}</h1>
        </div>
        <div className="mt-8 rounded-2xl border border-ink-700 bg-ink-900/90 p-6 shadow-2xl shadow-black/40 sm:p-8">
          {children}
        </div>
        <p className="mt-6 text-center text-sm text-ink-400">{footer}</p>
      </div>
    </div>
  );
}

export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div aria-hidden className="animate-pulse space-y-5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <div className="h-4 w-24 rounded bg-ink-800" />
          <div className="mt-2 h-11 rounded-lg bg-ink-800" />
        </div>
      ))}
      <div className="h-12 rounded-lg bg-ink-700" />
    </div>
  );
}
