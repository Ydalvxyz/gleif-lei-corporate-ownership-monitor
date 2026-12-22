import { Actor, log } from "apify";
import { fetchGleifFeed } from "./sources/gleif.js";
import { ALL_SOURCES, type ActorInput, type GleifLeiRecord, type SourceId } from "./types.js";
import { matchesFilters, safeCharge } from "./utils.js";

const PUSH_BATCH_SIZE = 25;

await Actor.init();

try {
  const input = (await Actor.getInput<ActorInput>()) ?? {};
  const requestedSources: SourceId[] =
    Array.isArray(input.sources) && input.sources.length > 0
      ? input.sources.filter((s): s is SourceId => ALL_SOURCES.includes(s))
      : ALL_SOURCES;

  const countries = Array.isArray(input.countries) ? input.countries : ["DE", "FR", "GB", "CH", "NL"];
  const leiCodes = Array.isArray(input.leiCodes) ? input.leiCodes : [];
  const entityNameQuery = input.entityNameQuery?.trim() || undefined;
  const resolveParents = input.resolveParents ?? true;
  const maxItems = Math.max(1, Math.min(1000, input.maxItems ?? 60));
  const maxItemsPerSource = Math.max(1, Math.min(200, input.maxItemsPerSource ?? 30));
  const keywords = input.keywords ?? [];
  const sinceDate = input.sinceDate?.trim() || undefined;
  const scrapedAt = new Date().toISOString();

  log.info("Starting GLEIF LEI & Corporate Ownership Compliance Monitor", {
    sources: requestedSources,
    countries,
    leiCodesCount: leiCodes.length,
    resolveParents,
    maxItems,
    maxItemsPerSource,
  });

  await safeCharge("run-start", 1);

  const seenLeis = new Set<string>();
  const collected: GleifLeiRecord[] = [];
  const sourceStats: Record<string, { fetched: number; emitted: number; parentsResolved: number; error?: string }> = {};

  for (const source of requestedSources) {
    if (collected.length >= maxItems) break;

    try {
      const { records, parentsResolved } = await fetchGleifFeed({
        source,
        countries,
        leiCodes,
        entityNameQuery,
        resolveParents,
        maxItems: maxItemsPerSource,
        scrapedAt,
      });

      let emittedForSource = 0;
      for (const rec of records) {
        if (collected.length >= maxItems || emittedForSource >= maxItemsPerSource) break;
        if (seenLeis.has(rec.lei)) continue;
        if (!matchesFilters(rec, { keywords, sinceDate })) continue;

        seenLeis.add(rec.lei);
        collected.push(rec);
        emittedForSource++;
      }

      sourceStats[source] = { fetched: records.length, emitted: emittedForSource, parentsResolved };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      sourceStats[source] = { fetched: 0, emitted: 0, parentsResolved: 0, error: message };
      log.error(`Source "${source}" failed: ${message}`);
    }
  }

  collected.sort((a, b) =>
    String(b.lastUpdateDate ?? "").localeCompare(String(a.lastUpdateDate ?? ""))
  );

  for (let i = 0; i < collected.length; i += PUSH_BATCH_SIZE) {
    const batch = collected.slice(i, i + PUSH_BATCH_SIZE);
    await Actor.pushData(batch);
    await safeCharge("lei-record", batch.length);
  }

  const summary = {
    scrapedAt,
    totalEmitted: collected.length,
    countries,
    resolveParents,
    sources: sourceStats,
  };
  await Actor.setValue("RUN_SUMMARY", summary);
  log.info("GLEIF LEI & Corporate Ownership Compliance Monitor finished", summary);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.error(`Actor failed: ${message}`);
  await Actor.fail(message);
}
