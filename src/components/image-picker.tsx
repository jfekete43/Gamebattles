"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { MediaImage } from "./media-image";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/avif";
const MAX_MB = Math.round(MAX_UPLOAD_BYTES / 1024 / 1024);

interface Picked {
  key: number;
  file: File;
  url: string;
}

async function decode(file: File): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    // Turn phone photos the right way up before the orientation tag is lost.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    try {
      return await createImageBitmap(file);
    } catch {
      return null;
    }
  }
}

/**
 * Shrinks a picked image in the browser before it's sent, so a phone photo
 * of a scoreboard doesn't upload 8 MB. The server re-encodes it anyway; this
 * just keeps uploads small and quick.
 */
async function shrink(file: File, maxSize: number, fit: "inside" | "cover"): Promise<File> {
  const bitmap = await decode(file);
  if (!bitmap) return file;
  const { width, height } = bitmap;
  const scale = Math.min(1, maxSize / (fit === "cover" ? Math.min(width, height) : Math.max(width, height)));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return file;
  }
  context.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  let blob = await encode("image/webp");
  // Some browsers can't write WebP and hand back a PNG instead.
  if (!blob || blob.type !== "image/webp") blob = (await encode("image/jpeg")) ?? blob;
  if (!blob || (scale === 1 && blob.size >= file.size)) return file;

  const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
  const base = file.name.replace(/\.[^.]*$/, "") || "image";
  return new File([blob], `${base}.${extension}`, { type: blob.type, lastModified: Date.now() });
}

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Picks images for a form: screenshots for proof, or a logo or avatar.
 * Images can be chosen, dropped or pasted, are shrunk in the browser, and
 * go with the form as file field `name`.
 */
export function ImagePicker({
  name,
  label,
  hint,
  max = 1,
  maxSize = 2048,
  fit = "inside",
  error,
  current,
  buttonLabel,
}: {
  name: string;
  label: string;
  hint?: ReactNode;
  /** How many images can be picked. */
  max?: number;
  /** Longest side in pixels (shortest side for `cover`). */
  maxSize?: number;
  fit?: "inside" | "cover";
  error?: string;
  /** The image already saved, shown until a new one is picked. */
  current?: { url: string; alt: string; round?: boolean } | null;
  buttonLabel?: string;
}) {
  const id = useId();
  const pickerRef = useRef<HTMLInputElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);
  const urls = useRef(new Set<string>());
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // The hidden field is what the form sends.
  useEffect(() => {
    if (!fieldRef.current) return;
    const transfer = new DataTransfer();
    for (const p of picked) transfer.items.add(p.file);
    fieldRef.current.files = transfer.files;
  }, [picked]);

  // Start over when the form is reset after a successful submit.
  useEffect(() => {
    const form = fieldRef.current?.form;
    if (!form) return;
    const onReset = () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current.clear();
      setPicked([]);
      setProblem(null);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  useEffect(() => {
    const created = urls.current;
    return () => {
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, []);

  function release(item: Picked) {
    URL.revokeObjectURL(item.url);
    urls.current.delete(item.url);
  }

  async function add(files: File[]) {
    setProblem(null);
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (images.length === 0) {
      if (files.length > 0) setProblem("Only images can go here: PNG, JPG, WebP or GIF.");
      return;
    }
    const room = max === 1 ? 1 : max - picked.length;
    if (room <= 0) {
      setProblem(`You can add up to ${max} images at a time.`);
      return;
    }
    const chosen = images.slice(0, room);
    setBusy(true);
    pickerRef.current?.setCustomValidity("Still getting your images ready. Try again in a moment.");
    try {
      const shrunk = await Promise.all(chosen.map((file) => shrink(file, maxSize, fit)));
      const tooBig = shrunk.find((file) => file.size > MAX_UPLOAD_BYTES);
      const ok = shrunk.filter((file) => file.size <= MAX_UPLOAD_BYTES);
      const items = ok.map((file) => {
        const url = URL.createObjectURL(file);
        urls.current.add(url);
        return { key: nextKey.current++, file, url };
      });
      setPicked((list) => {
        if (max === 1) {
          list.forEach(release);
          return items.slice(0, 1);
        }
        return [...list, ...items].slice(0, max);
      });
      if (tooBig) setProblem(`${tooBig.name} is too big. Images can be up to ${MAX_MB} MB.`);
      else if (images.length > chosen.length) setProblem(`Only the first ${max} images were added.`);
    } finally {
      setBusy(false);
      pickerRef.current?.setCustomValidity("");
    }
  }

  function remove(key: number) {
    setPicked((list) => {
      const item = list.find((p) => p.key === key);
      if (item) release(item);
      return list.filter((p) => p.key !== key);
    });
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void add(Array.from(event.dataTransfer.files));
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    const files = Array.from(event.clipboardData.files);
    if (files.length === 0) return;
    event.preventDefault();
    void add(files);
  }

  const message = problem ?? error;
  const full = max > 1 && picked.length >= max;
  return (
    <div>
      <p id={`${id}-label`} className="block text-sm font-medium text-ink-200">
        {label}
      </p>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onPaste={onPaste}
        className={`mt-1.5 rounded-xl border border-dashed p-3 transition-colors ${
          dragging ? "border-brand-400 bg-brand-500/10" : message ? "border-loss/60" : "border-ink-600 bg-ink-950/50"
        }`}
      >
        {picked.length > 0 ? (
          <ul className={`mb-3 grid gap-2 ${max > 1 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1"}`}>
            {picked.map((item) => (
              <li
                key={item.key}
                className={`relative overflow-hidden rounded-lg border border-ink-700 bg-ink-950 ${max > 1 ? "aspect-video" : "size-28"}`}
              >
                <MediaImage src={item.url} alt={`Preview of ${item.file.name}`} className="size-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 truncate bg-ink-950/80 px-1.5 py-0.5 text-[10px] text-ink-300">
                  {sizeLabel(item.file.size)}
                </span>
                <button
                  type="button"
                  onClick={() => remove(item.key)}
                  aria-label={`Remove ${item.file.name}`}
                  className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-ink-950/90 text-sm text-ink-100 hover:bg-loss hover:text-ink-950"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          current && (
            <div className="mb-3 flex items-center gap-3">
              <MediaImage
                src={current.url}
                alt={current.alt}
                className={`size-16 border border-ink-700 bg-ink-950 object-cover ${current.round ? "rounded-full" : "rounded-lg"}`}
              />
              <span className="text-xs text-ink-400">Current image</span>
            </div>
          )
        )}
        {!full && (
          <label
            htmlFor={`${id}-picker`}
            className="flex cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2.5 text-sm font-semibold text-ink-100 hover:border-ink-500 has-focus-visible:outline-2 has-focus-visible:outline-brand-400"
          >
            <input
              ref={pickerRef}
              id={`${id}-picker`}
              type="file"
              accept={ACCEPT}
              multiple={max > 1}
              aria-labelledby={`${id}-label`}
              aria-describedby={message ? `${id}-error` : hint ? `${id}-hint` : undefined}
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                void add(files);
              }}
            />
            <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className="size-4 text-brand-400">
              <path d="M10 2.5 5.5 7h3v6h3V7h3zM3 14v3.5h14V14h-2v1.5H5V14z" />
            </svg>
            {busy ? "Getting images ready…" : (buttonLabel ?? (max > 1 ? "Add screenshots" : picked.length || current ? "Choose another image" : "Choose an image"))}
            <span className="font-normal text-ink-500">or drop{max > 1 ? " or paste" : ""} here</span>
          </label>
        )}
      </div>
      <input ref={fieldRef} type="file" name={name} multiple={max > 1} hidden tabIndex={-1} />
      {message ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-loss">
          {message}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs leading-5 text-ink-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
