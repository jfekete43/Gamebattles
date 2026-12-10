import Link from "next/link";
import { site } from "@/lib/site";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="logo-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a55" />
          <stop offset="1" stopColor="#ec4f0e" />
        </linearGradient>
      </defs>
      <path d="M16 1.5 29 7.5v9.2C29 24 23.6 29 16 30.5 8.4 29 3 24 3 16.7V7.5Z" fill="url(#logo-fill)" />
      <path d="m10.5 10 11 12.5M21.5 10l-11 12.5" stroke="#0c1018" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-brand-400">
      <LogoMark className="size-7 sm:size-8" />
      <span className="font-display text-lg font-bold uppercase tracking-wide text-white sm:text-xl">{site.name}</span>
    </Link>
  );
}
