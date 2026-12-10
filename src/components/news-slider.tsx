"use client";

import Link from "next/link";
import { useCallback, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { formatDate, NEWS_CATEGORY_LABELS } from "@/lib/format";

export interface NewsSlide {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: Date;
}

/** How long each slide shows before the slider moves on. */
const SLIDE_MS = 7000;
const SWIPE_PX = 50;

const CATEGORY_ART: Record<string, { from: string; to: string; glyph: string }> = {
  ANNOUNCEMENT: { from: "#ff6a2b", to: "#7c1d06", glyph: "S1" },
  TOURNAMENT: { from: "#f5b301", to: "#6b3a00", glyph: "CUP" },
  LADDER: { from: "#2f7cf6", to: "#0b1f4d", glyph: "#1" },
  UPDATE: { from: "#8b5cf6", to: "#2a1163", glyph: "NEW" },
};

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    // Assume reduced motion until we know, so nothing auto-advances on the server render.
    () => true,
  );
}

export function NewsSlider({ slides }: { slides: NewsSlide[] }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const swipeStart = useRef<number | null>(null);

  const count = slides.length;
  const goTo = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  if (count === 0) return null;

  const paused = hovered || focused;
  const autoplay = count > 1 && !reducedMotion;

  function onPointerDown(event: PointerEvent) {
    swipeStart.current = event.clientX;
  }
  function onPointerUp(event: PointerEvent) {
    if (swipeStart.current === null) return;
    const distance = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(distance) > SWIPE_PX) goTo(index + (distance < 0 ? 1 : -1));
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Latest news"
      className="relative min-w-0"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div
        className="relative overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl shadow-black/40"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipeStart.current = null)}
      >
        <div
          className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, i) => {
            const art = CATEGORY_ART[slide.category] ?? CATEGORY_ART.ANNOUNCEMENT;
            const current = i === index;
            return (
              <article
                key={slide.slug}
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}`}
                aria-hidden={!current}
                inert={!current}
                className="relative flex h-[340px] w-full shrink-0 flex-col justify-end overflow-hidden p-6 select-none sm:h-[380px] sm:p-8"
              >
                <div
                  aria-hidden
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(120% 90% at 85% 10%, ${art.from} 0%, ${art.to} 55%, #07090e 100%)`,
                  }}
                />
                <div aria-hidden className="bg-stripes absolute inset-0 opacity-50" />
                <span
                  aria-hidden
                  className="absolute -top-6 right-4 font-display text-[10rem] leading-none font-bold text-white/10 sm:text-[13rem]"
                >
                  {art.glyph}
                </span>
                <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-ink-950 via-ink-950/70 to-transparent" />

                <div className="relative max-w-xl">
                  <div className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em]">
                    <span className="rounded-md bg-white/15 px-2 py-1 text-white backdrop-blur">
                      {NEWS_CATEGORY_LABELS[slide.category] ?? slide.category}
                    </span>
                    <time dateTime={new Date(slide.publishedAt).toISOString()} className="text-ink-300">
                      {formatDate(new Date(slide.publishedAt))}
                    </time>
                  </div>
                  <h3 className="font-display text-2xl leading-tight font-bold text-white sm:text-3xl">
                    <Link
                      href={`/news/${slide.slug}`}
                      draggable={false}
                      className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                    >
                      {slide.title}
                    </Link>
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink-200 sm:text-base">{slide.excerpt}</p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Progress bar: when its animation ends, the slider advances. Pausing pauses the bar. */}
        {autoplay && (
          <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-white/10">
            <div
              key={index}
              className="h-full origin-left bg-brand-500"
              style={{
                animation: `slider-progress ${SLIDE_MS}ms linear forwards`,
                animationPlayState: paused ? "paused" : "running",
              }}
              onAnimationEnd={() => goTo(index + 1)}
            />
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.slug}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show story ${i + 1}: ${slide.title}`}
                aria-current={i === index ? "true" : undefined}
                className={`h-1.5 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 ${
                  i === index ? "w-8 bg-brand-500" : "w-3 bg-ink-600 hover:bg-ink-500"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <SliderButton label="Previous story" onClick={() => goTo(index - 1)} direction="prev" />
            <SliderButton label="Next story" onClick={() => goTo(index + 1)} direction="next" />
          </div>
        </div>
      )}
    </section>
  );
}

function SliderButton({
  label,
  onClick,
  direction,
}: {
  label: string;
  onClick: () => void;
  direction: "prev" | "next";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-9 items-center justify-center rounded-full border border-ink-600 bg-ink-800 text-ink-200 transition-colors hover:border-ink-500 hover:text-white focus-visible:outline-2 focus-visible:outline-brand-400"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path
          d={direction === "prev" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
