import { log } from "apify";
import type { GleifLeiRecord, SourceId } from "../types.js";
import { cleanStr, fetchJson } from "../utils.js";

const GLEIF_API_BASE = "https://api.gleif.org/api/v1/lei-records";

export interface GleifApiItem {
  id?: string;
  attributes?: {
    lei?: string;
    bic?: string[] | null;
    entity?: {
      legalName?: { name?: string };
      legalAddress?: {
        addressLines?: string[];
        city?: string;
        country?: string;
        postalCode?: string;
      };
      registeredAt?: { id?: string };
      registeredAs?: string;
      jurisdiction?: string;
      category?: string;
      legalForm?: { id?: string };
      status?: string;
    };
    registration?: {
      initialRegistrationDate?: string;
      lastUpdateDate?: string;
      status?: string;
      nextRenewalDate?: string;
      managingLou?: string;
      corroborationLevel?: string;
    };
  };
  relationships?: {
    "direct-parent"?: { links?: { related?: string } };
    "ultimate-parent"?: { links?: { related?: string } };
  };
}

interface GleifListResponse {
  data?: GleifApiItem[];
}

interface GleifSingleResponse {
  data?: GleifApiItem;
}

export function normalizeGleifItem(
  item: GleifApiItem,
  source: SourceId,
  scrapedAt: string
): GleifLeiRecord | null {
  const lei = cleanStr(item.id ?? item.attributes?.lei);
  const legalName = cleanStr(item.attributes?.entity?.legalName?.name);
  if (!lei || !legalName) return null;

  const entity = item.attributes?.entity;
  const reg = item.attributes?.registration;
  const addr = entity?.legalAddress;
  const country = cleanStr(addr?.country) ?? cleanStr(entity?.jurisdiction) ?? "UNKNOWN";
  const addressLine = Array.isArray(addr?.addressLines)
    ? cleanStr(addr.addressLines.filter(Boolean).join(", "))
    : null;
  const bicCodes = Array.isArray(item.attributes?.bic)
    ? item.attributes.bic.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
    : [];

  const hasDirectParent = Boolean(item.relationships?.["direct-parent"]?.links?.related);
  const hasUltimateParent = Boolean(item.relationships?.["ultimate-parent"]?.links?.related);

  return {
    recordId: `${source}:${lei}`,
    source,
    lei,
    legalName,
    registrationStatus: cleanStr(reg?.status) ?? "UNKNOWN",
    entityStatus: cleanStr(entity?.status) ?? "UNKNOWN",
    country,
    jurisdiction: cleanStr(entity?.jurisdiction),
    city: cleanStr(addr?.city),
    postalCode: cleanStr(addr?.postalCode),
    addressLine,
    entityCategory: cleanStr(entity?.category),
    legalFormCode: cleanStr(entity?.legalForm?.id),
    registrationAuthorityId: cleanStr(entity?.registeredAt?.id),
    commercialRegisterNumber: cleanStr(entity?.registeredAs),
    bicCodes,
    initialRegistrationDate: cleanStr(reg?.initialRegistrationDate),
    lastUpdateDate: cleanStr(reg?.lastUpdateDate),
    nextRenewalDate: cleanStr(reg?.nextRenewalDate),
    managingLou: cleanStr(reg?.managingLou),
    corroborationLevel: cleanStr(reg?.corroborationLevel),
    hasDirectParent,
    directParentLei: null,
    directParentName: null,
    hasUltimateParent,
    ultimateParentLei: null,
    ultimateParentName: null,
    url: `https://search.gleif.org/#/record/${lei}`,
    scrapedAt,
  };
}

async function resolveParentLink(url: string): Promise<{ lei: string | null; name: string | null }> {
  try {
    const res = await fetchJson<GleifSingleResponse>(url, 8000);
    return {
      lei: cleanStr(res.data?.id ?? res.data?.attributes?.lei),
      name: cleanStr(res.data?.attributes?.entity?.legalName?.name),
    };
  } catch {
    return { lei: null, name: null };
  }
}

export async function fetchGleifFeed(opts: {
  source: SourceId;
  countries: string[];
  leiCodes: string[];
  entityNameQuery?: string;
  resolveParents: boolean;
  maxItems: number;
  scrapedAt: string;
}): Promise<{ records: GleifLeiRecord[]; parentsResolved: number }> {
  const statusFilter = opts.source === "gleif-lapsed-alerts" ? "LAPSED" : "ISSUED";
  const pageSize = Math.min(100, Math.max(10, opts.maxItems));

  const params = new URLSearchParams();
  params.set("page[size]", String(pageSize));
  params.set("page[number]", "1");

  if (opts.leiCodes.length > 0) {
    params.set("filter[lei]", opts.leiCodes.map((c) => c.trim().toUpperCase()).filter(Boolean).join(","));
  } else {
    params.set("filter[registration.status]", statusFilter);
    if (opts.countries.length > 0) {
      params.set(
        "filter[entity.legalAddress.country]",
        opts.countries.map((c) => c.trim().toUpperCase()).filter(Boolean).join(",")
      );
    }
  }

  if (opts.entityNameQuery?.trim()) {
    params.set("filter[entity.legalName]", opts.entityNameQuery.trim());
  }

  const url = `${GLEIF_API_BASE}?${params.toString()}`;
  const response = await fetchJson<GleifListResponse>(url, 20000);
  const rawItems = Array.isArray(response.data) ? response.data : [];

  const records: GleifLeiRecord[] = [];
  const parentTasks: Array<() => Promise<void>> = [];
  let parentsResolved = 0;

  for (const item of rawItems) {
    if (records.length >= opts.maxItems) break;
    const rec = normalizeGleifItem(item, opts.source, opts.scrapedAt);
    if (!rec) continue;
    records.push(rec);

    if (opts.resolveParents && parentTasks.length < 15) {
      const directUrl = item.relationships?.["direct-parent"]?.links?.related;
      const ultimateUrl = item.relationships?.["ultimate-parent"]?.links?.related;
      if (directUrl || ultimateUrl) {
        parentTasks.push(async () => {
          const [direct, ultimate] = await Promise.all([
            directUrl ? resolveParentLink(directUrl) : Promise.resolve({ lei: null, name: null }),
            ultimateUrl ? resolveParentLink(ultimateUrl) : Promise.resolve({ lei: null, name: null }),
          ]);
          rec.directParentLei = direct.lei;
          rec.directParentName = direct.name;
          rec.ultimateParentLei = ultimate.lei;
          rec.ultimateParentName = ultimate.name;
          if (direct.lei || ultimate.lei) parentsResolved++;
        });
      }
    }
  }

  // Run parent lookups in small batches of 5 to be fast and polite to GLEIF API
  for (let i = 0; i < parentTasks.length; i += 5) {
    await Promise.all(parentTasks.slice(i, i + 5).map((fn) => fn()));
  }

  log.info(`Fetched ${records.length} GLEIF records for ${opts.source} (parents resolved: ${parentsResolved})`);
  return { records, parentsResolved };
}
