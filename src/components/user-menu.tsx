"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { logout } from "@/lib/auth/actions";

/** Avatar button with the account menu. Shows a dot when something needs the user's attention. */
export function UserMenu({ username, isAdmin, count }: { username: string; isAdmin: boolean; count: number }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  const item = "block rounded-md px-3 py-2 text-sm text-ink-200 hover:bg-ink-800 hover:text-white";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${username}${count > 0 ? `, ${count} waiting` : ""}`}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm font-medium text-ink-100 hover:bg-ink-800"
      >
        <span className="relative">
          <span
            aria-hidden
            className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 font-display text-sm font-bold text-ink-950"
          >
            {username.charAt(0).toUpperCase()}
          </span>
          {count > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brand-500 ring-2 ring-ink-950" />}
        </span>
        <span className="hidden max-w-32 truncate sm:inline">{username}</span>
        <span aria-hidden className="text-ink-500">
          ▾
        </span>
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl shadow-black/40"
        >
          <p className="px-3 pt-1.5 pb-2 text-xs text-ink-500">
            Signed in as <span className="font-semibold text-ink-300">{username}</span>
          </p>
          <Link href="/dashboard" onClick={close} className={`${item} flex items-center justify-between`}>
            Dashboard
            {count > 0 && (
              <span className="rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-ink-950">{count > 9 ? "9+" : count}</span>
            )}
          </Link>
          <Link href={`/players/${encodeURIComponent(username)}`} onClick={close} className={item}>
            Your profile
          </Link>
          <Link href="/free-agents" onClick={close} className={item}>
            Free agents
          </Link>
          <Link href="/teams/new" onClick={close} className={item}>
            Start a team
          </Link>
          {isAdmin && (
            <Link href="/admin" onClick={close} className={item}>
              Admin
            </Link>
          )}
          <form action={logout} className="mt-1 border-t border-ink-800 pt-1">
            <button type="submit" className={`${item} w-full text-left`}>
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
