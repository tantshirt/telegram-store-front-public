/**
 * Client-side image upload to Convex File Storage.
 *
 * Flow (per convex/_generated/ai/guidelines.md §File storage):
 *   1. owner mints a one-shot upload URL  (api.owner.generateProductUploadUrl)
 *   2. client POSTs the raw file bytes to that URL
 *   3. Convex responds with { storageId } — the id we persist on the product
 *
 * We use XMLHttpRequest (not fetch) because fetch can't report upload progress,
 * and dropping a large product photo should show a real progress bar.
 */

export type UploadProgress = (fraction: number) => void;

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB — generous for product photography
const ACCEPTED = /^image\//;

export function validateImage(file: File): string | null {
  if (!ACCEPTED.test(file.type)) return "That file isn't an image.";
  if (file.size > MAX_BYTES) return "Image is larger than 10 MB.";
  return null;
}

/** POST a file to a freshly-minted Convex upload URL; resolves to the storage id. */
export function uploadToConvex(
  uploadUrl: string,
  file: File,
  onProgress?: UploadProgress,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", file.type);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const { storageId } = JSON.parse(xhr.responseText) as { storageId: string };
          if (!storageId) return reject(new Error("Upload didn't return a storage id."));
          resolve(storageId);
        } catch {
          reject(new Error("Upload response wasn't valid JSON."));
        }
      } else {
        reject(new Error(`Upload failed (${xhr.status}). The link may have expired — try again.`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(file);
  });
}
