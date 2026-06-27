/** Strict URL normalization for buyer-facing links stored by owner mutations. */

export function normalizeHttpsUrl(value: string | null | undefined, fieldName: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${fieldName} must be a valid HTTPS URL.`);
  }

  if (parsed.protocol !== "https:") {
    throw new Error(`${fieldName} must use https://.`);
  }

  return parsed.toString();
}
