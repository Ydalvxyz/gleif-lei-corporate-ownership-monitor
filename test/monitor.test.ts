import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import Ajv from "ajv";
import { normalizeGleifItem, type GleifApiItem } from "../src/sources/gleif.js";
import { matchesFilters } from "../src/utils.js";

const datasetSchemaFile = JSON.parse(
  readFileSync(new URL("../.actor/dataset_schema.json", import.meta.url), "utf8")
);
const ajv = new Ajv({ allErrors: true });
const validateRecord = ajv.compile(datasetSchemaFile.fields);

test("normalizeGleifItem normalizes GLEIF API v1 record and passes AJV dataset schema", () => {
  const sample: GleifApiItem = {
    id: "391200VZN3FWOYMC5023",
    attributes: {
      lei: "391200VZN3FWOYMC5023",
      bic: ["DEUTDEFFXXX"],
      entity: {
        legalName: { name: "Example Holdings GmbH" },
        legalAddress: {
          addressLines: ["Mainzer Landstrasse 10"],
          city: "Frankfurt am Main",
          country: "DE",
          postalCode: "60325",
        },
        registeredAt: { id: "RA000217" },
        registeredAs: "HRB 205072B",
        jurisdiction: "DE",
        category: "GENERAL",
        legalForm: { id: "63KS" },
        status: "ACTIVE",
      },
      registration: {
        initialRegistrationDate: "2026-12-22T06:41:15Z",
        lastUpdateDate: "2026-12-22T06:41:15Z",
        status: "ISSUED",
        nextRenewalDate: "2027-12-22T06:41:15Z",
        managingLou: "39120001KULK7200U106",
        corroborationLevel: "FULLY_CORROBORATED",
      },
    },
    relationships: {
      "direct-parent": { links: { related: "https://api.gleif.org/api/v1/lei-records/391200VZN3FWOYMC5023/direct-parent" } },
    },
  };

  const rec = normalizeGleifItem(sample, "gleif-issued-recent", "2026-12-22T20:30:00.000Z");
  assert.ok(rec);
  assert.equal(rec.lei, "391200VZN3FWOYMC5023");
  assert.equal(rec.country, "DE");
  assert.equal(rec.hasDirectParent, true);
  assert.equal(rec.hasUltimateParent, false);
  assert.deepEqual(rec.bicCodes, ["DEUTDEFFXXX"]);

  const valid = validateRecord(rec);
  assert.equal(valid, true, JSON.stringify(validateRecord.errors));
});

test("matchesFilters filters by keywords and sinceDate", () => {
  const sample: GleifApiItem = {
    id: "5493001KJTIIGC8Y1R12",
    attributes: {
      entity: {
        legalName: { name: "Nordic Clearing AB" },
        legalAddress: { city: "Stockholm", country: "SE" },
        status: "ACTIVE",
      },
      registration: {
        lastUpdateDate: "2026-12-20T10:00:00Z",
        status: "LAPSED",
      },
    },
  };
  const rec = normalizeGleifItem(sample, "gleif-lapsed-alerts", "2026-12-22T20:30:00.000Z")!;
  assert.equal(matchesFilters(rec, { keywords: ["clearing"], sinceDate: "2026-12-19" }), true);
  assert.equal(matchesFilters(rec, { keywords: ["banking"] }), false);
  assert.equal(matchesFilters(rec, { sinceDate: "2026-12-21" }), false);
});
