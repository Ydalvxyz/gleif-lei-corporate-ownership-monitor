import { Actor, log } from "apify";
import type { GleifLeiRecord } from "./types.js";

const DEFAULT_HEADERS = {
  Accept: "application/vnd.api+json, application/json",
  "User-Agent": "OrbitGuardLabs-GLEIF-Monitor/0.1 (+https://github.com/Ydalvxyz)",
};

export async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: DEFAULT_HEADERS, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function cleanStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function matchesFilters(
  rec: GleifLeiRecord,
  opts: { keywords?: string[]; sinceDate?: string }
): boolean {
  if (opts.sinceDate) {
    const datePart = rec.lastUpdateDate?.slice(0, 10) ?? "";
    if (!datePart || datePart < opts.sinceDate) return false;
  }
  if (opts.keywords && opts.keywords.length > 0) {
    const haystack = [
      rec.lei,
      rec.legalName,
      rec.city,
      rec.country,
      rec.commercialRegisterNumber,
      rec.directParentName,
      rec.ultimateParentName,
      ...rec.bicCodes,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const matched = opts.keywords.some((kw) => haystack.includes(kw.toLowerCase().trim()));
    if (!matched) return false;
  }
  return true;
}

export async function safeCharge(eventName: string, count: number): Promise<void> {
  if (count <= 0) return;
  try {
    await Actor.charge({ eventName, count });
  } catch (err) {
    log.debug(`Charge skipped/local for "${eventName}" (count=${count}): ${err instanceof Error ? err.message : String(err)}`);
  }
}
