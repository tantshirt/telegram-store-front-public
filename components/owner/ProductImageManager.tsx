"use client";

import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { uploadToConvex, validateImage } from "@/lib/upload";

export type ImageRef = { id: string; url: string };
export type ImageValue = { cover: ImageRef | null; gallery: ImageRef[] };

/**
 * Cover + gallery image manager for the product editor. Uploads land in Convex
 * File Storage immediately (eager upload, instant local preview via object URLs);
 * every freshly-uploaded storage id is reported through `onSessionUpload` so the
 * editor can garbage-collect blobs that get removed or cancelled before save.
 */
export function ProductImageManager({
  token,
  value,
  onChange,
  onSessionUpload,
}: {
  token: string;
  value: ImageValue;
  onChange: (next: ImageValue) => void;
  onSessionUpload: (storageId: string) => void;
}) {
  const generateUploadUrl = useMutation(api.owner.generateProductUploadUrl);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File): Promise<ImageRef | null> {
    const invalid = validateImage(file);
    if (invalid) {
      setError(invalid);
      return null;
    }
    const url = await generateUploadUrl({ token });
    const storageId = await uploadToConvex(url, file, (f) => setProgress(f));
    onSessionUpload(storageId);
    return { id: storageId, url: URL.createObjectURL(file) };
  }

  async function runUpload(files: FileList | File[], target: "cover" | "gallery") {
    setError(null);
    setBusy(true);
    setProgress(0);
    try {
      const list = Array.from(files);
      if (target === "cover") {
        const ref = await upload(list[0]);
        if (ref) onChange({ ...value, cover: ref });
      } else {
        const refs: ImageRef[] = [];
        for (const f of list) {
          const ref = await upload(f);
          if (ref) refs.push(ref);
        }
        onChange({ ...value, gallery: [...value.gallery, ...refs] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  function removeCover() {
    onChange({ ...value, cover: null });
  }
  function removeGallery(id: string) {
    onChange({ ...value, gallery: value.gallery.filter((g) => g.id !== id) });
  }
  /** Promote a gallery image to cover; the old cover (if any) falls back into the gallery. */
  function makeCover(ref: ImageRef) {
    const nextGallery = value.gallery.filter((g) => g.id !== ref.id);
    if (value.cover) nextGallery.unshift(value.cover);
    onChange({ cover: ref, gallery: nextGallery });
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <div className="flex items-baseline justify-between">
        <span className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
          Photos
        </span>
        {busy && progress !== null && (
          <span className="tnum text-[length:var(--text-2xs)] font-semibold text-[color:var(--muted)]">
            Uploading… {Math.round(progress * 100)}%
          </span>
        )}
      </div>

      {/* Cover */}
      <Dropzone
        label="Cover photo"
        hint="Shown on the storefront card. Drag an image or tap to choose."
        busy={busy}
        onFiles={(files) => runUpload(files, "cover")}
        className="aspect-[4/5] sm:aspect-[3/2]"
      >
        {value.cover && (
          <Filled url={value.cover.url} onRemove={removeCover} badge="Cover" />
        )}
      </Dropzone>

      {/* Gallery */}
      <div>
        <div className="mb-[var(--spacing-xs)] text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
          Gallery
        </div>
        <div className="grid grid-cols-3 gap-[var(--spacing-xs)] sm:grid-cols-4">
          {value.gallery.map((g) => (
            <div key={g.id} className="group relative aspect-square overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.url} alt="" className="h-full w-full object-cover" />
              <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1 opacity-0 transition group-hover:opacity-100">
                <button
                  type="button"
                  onClick={() => makeCover(g)}
                  className="rounded-[var(--radius-full)] bg-[color:var(--bg)]/80 px-2 py-0.5 text-[length:var(--text-3xs)] font-bold backdrop-blur-md"
                >
                  Cover
                </button>
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => removeGallery(g.id)}
                  className="grid h-5 w-5 place-items-center rounded-[var(--radius-full)] bg-[color:var(--danger-soft)] text-[color:var(--danger)] backdrop-blur-md"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <Dropzone
            label="Add"
            multiple
            busy={busy}
            onFiles={(files) => runUpload(files, "gallery")}
            className="aspect-square"
          >
            <div className="grid h-full w-full place-items-center text-[length:var(--text-xl)] text-[color:var(--faint)]">+</div>
          </Dropzone>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

function Dropzone({
  label,
  hint,
  multiple,
  busy,
  onFiles,
  className,
  children,
}: {
  label: string;
  hint?: string;
  multiple?: boolean;
  busy: boolean;
  onFiles: (files: FileList | File[]) => void;
  className?: string;
  children?: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const filled = Boolean(children);

  return (
    <div
      onClick={() => !busy && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
      }}
      className={[
        "relative cursor-pointer overflow-hidden rounded-[var(--radius-lg)] border-2 border-dashed transition",
        over ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)]" : "border-[color:var(--border)] bg-[color:var(--surface-2)]",
        busy ? "opacity-60" : "active:scale-[0.99]",
        className ?? "",
      ].join(" ")}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {filled ? (
        children
      ) : (
        <div className="grid h-full place-items-center p-[var(--spacing-md)] text-center">
          <div>
            <div className="text-[length:var(--text-sm)] font-bold text-[color:var(--ink)]">{label}</div>
            {hint && <div className="mt-0.5 text-[length:var(--text-2xs)] text-[color:var(--muted)]">{hint}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Filled({ url, onRemove, badge }: { url: string; onRemove: () => void; badge?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-full w-full object-cover" />
      {badge && (
        <span className="absolute left-2 top-2 rounded-[var(--radius-full)] bg-[color:var(--bg)]/80 px-2 py-0.5 text-[length:var(--text-3xs)] font-bold uppercase tracking-wide backdrop-blur-md">
          {badge}
        </span>
      )}
      <button
        type="button"
        aria-label="Remove cover"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-[var(--radius-full)] bg-[color:var(--bg)]/80 text-[color:var(--danger)] backdrop-blur-md"
      >
        ×
      </button>
    </>
  );
}
