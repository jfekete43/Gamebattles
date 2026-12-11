import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Shared class strings, so links and buttons look the same. */
export const buttonStyles = {
  base: "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 disabled:cursor-not-allowed disabled:opacity-60",
  primary: "bg-brand-500 text-ink-950 hover:bg-brand-400",
  secondary: "border border-ink-600 bg-ink-800/60 text-ink-100 hover:border-ink-500 hover:bg-ink-700/70",
  ghost: "text-ink-200 hover:bg-ink-800 hover:text-white",
  danger: "border border-loss/40 bg-loss/10 text-loss hover:border-loss/60 hover:bg-loss/20",
  xs: "h-8 px-3 text-xs",
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-base",
};

export type Variant = "primary" | "secondary" | "ghost" | "danger";
export type Size = "xs" | "sm" | "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${buttonStyles.base} ${buttonStyles[variant]} ${buttonStyles[size]} ${extra}`;
}

export function ButtonLink({
  variant,
  size,
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

export function SectionHeading({
  eyebrow,
  title,
  action,
  id,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">{eyebrow}</p>
        )}
        <h2 id={id} className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex flex-col rounded-2xl border border-ink-700 bg-ink-900/80 ${className}`}>
      <header className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
        <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
        {action}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

export function Badge({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-ink-600 bg-ink-800 px-2 py-0.5 text-xs font-medium text-ink-200 ${className}`}
    >
      {children}
    </span>
  );
}

/** Small colored square with a game's short name, used in lists. */
export function GameMark({
  shortName,
  accentColor,
  size = "md",
}: {
  shortName: string;
  accentColor: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = { sm: "size-8 text-[10px]", md: "size-10 text-xs", lg: "size-16 text-lg" };
  return (
    <span
      aria-hidden
      className={`${sizes[size]} inline-flex shrink-0 items-center justify-center rounded-lg font-display font-bold text-white shadow-inner`}
      style={{
        background: `linear-gradient(135deg, ${accentColor}, color-mix(in oklab, ${accentColor} 45%, #07090e))`,
      }}
    >
      {shortName}
    </span>
  );
}

export function TextLink({ className = "", ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={`text-sm font-semibold text-brand-400 transition-colors hover:text-brand-300 ${className}`}
    />
  );
}

/** A short line shown when a list or section has nothing in it. */
export function EmptyState({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`px-5 py-8 text-center text-sm text-ink-400 ${className}`}>{children}</p>;
}

/** Info, success or warning box for page-level messages. */
export function Notice({
  tone = "info",
  title,
  children,
  className = "",
}: {
  tone?: "info" | "success" | "warning";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-sky-400/30 bg-sky-400/10 text-sky-100",
    success: "border-win/30 bg-win/10 text-emerald-100",
    warning: "border-amber-400/30 bg-amber-400/10 text-amber-100",
  };
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-6 ${tones[tone]} ${className}`}>
      {title && <p className="font-semibold text-white">{title}</p>}
      {children}
    </div>
  );
}
