# RxORA Phase 3 — Medical Knowledge Import Pipeline (Preview-Only)

## Purpose

This pipeline accepts normalized local data batches, validates source provenance / reuse permission / jurisdiction, and creates a review preview. It does not fetch remote sources, write the catalogue, change a database, or activate clinical facts.

## Current supported reference adapters

The NLM Current Prescribable Content subset contains active RxNorm normalized names, codes and relationships, is US-market oriented, and is offered without licensing restrictions for that subset. RxNorm's full monthly release has different UMLS / third-party vocabulary conditions. See https://www.nlm.nih.gov/research/umls/rxnorm/docs/prescribe.html and https://www.nlm.nih.gov/research/umls/rxnorm/docs/rxnormfiles.html.

openFDA SPL is listed as Public Domain / CC0 and updated weekly, but the FDA warns not to rely on openFDA for medical-care decisions. See https://open.fda.gov/data/spl/ and https://open.fda.gov/terms/. The adapter therefore imports only limited product identity metadata, not clinical advice.

### NLM RxNorm Current Prescribable Content

- Parse `RXNCONSO.RRF`, `RXNREL.RRF` and `RXNSAT.RRF` from the Current Prescribable Content subset.
- Retain `SAB` (`RXNORM` / `MTHSPL`), `TTY`, `RXCUI`, source code, preferred term and synonyms.
- Preserve source-coded relationship edges without guessing their clinical meaning.
- Retain NDC / UNII attributes only as U.S.-jurisdiction identity identifiers.
- Imported records remain US terminology references only.
- Never infer Iraqi registration, product availability, local brand equivalence, clinical dosing or interaction evidence.
- Do not use the full RxNorm distribution without its UMLS terms and source-vocabulary restrictions review.

### openFDA SPL

- Normalize narrow identity metadata only: SPL set ID, brand/generic names, ingredients, manufacturer, product type, dosage form, route and NDC identifiers.
- Do not import full label text or use FDA label content as Iraqi clinical rules.
- The FDA states openFDA data is generally CC0/public domain unless a specific item carries a third-party rights warning, and explicitly warns users not to rely on openFDA for medical-care decisions.

## Blocked until permission / validation

GUDEA is an Iraqi Ministry of Health service for checking medicine prices and product quality / authenticity through product QR codes; the public portal describes the service, but no bulk API or commercial reuse interface is documented in the reviewed public material. See https://ur.gov.iq/index/show-eservice/51116/10035/cat.

KIMADIA publicly posts medicine awarding tables with defined award windows. Those are procurement-award prices, not automatically patient retail prices. Its public category page includes 2026 award windows; see https://kimadia.gov.iq/en/category/medicines/awarding-prices-for-medicines/.

- GUDEA automated or bulk ingestion: request formal confirmation of an integration API, caching and commercial reuse rights. Use manual verification only under its published user flow until then.
- KIMADIA price ingestion: public awarding notices may be reviewed manually, but bulk ingestion and redistribution terms must be confirmed. Keep procurement award prices separate from patient retail prices.
- Iraqi essential medicines list, INAG, WHO AWaRe and all uploaded books: source-specific licence, currency and jurisdiction reviews must pass before structured content is imported.
- Clinical facts: completely blocked. No currently registered source is approved for Iraq-specific clinical decision support in this registry.

## Batch format

```json
{
  "batchId": "rxnorm-cpc-YYYYMMDD",
  "sourceId": "NLM-RXNORM-CURRENT-PRESCRIBABLE",
  "sourceVersion": "exact-release-label",
  "sourceLocator": "RXNCONSO.RRF",
  "sourceArtifactSha256": "64-character-lowercase-sha256-hex-digest",
  "retrievedAt": "YYYY-MM-DD",
  "stream": "identity-reference",
  "jurisdiction": "US",
  "records": [
    {
      "externalId": "RXCUI:12345",
      "displayName": "Example term",
      "locator": "RXNCONSO.RRF|RXCUI=12345|TTY=IN",
      "synonyms": ["Example synonym"],
      "jurisdiction": "US",
      "sourceKind": "rxnorm-current-prescribable-identity"
    }
  ]
}
```

This is a format example only; do not populate it with invented drug facts.

## Download and build an RxNorm CPC identity batch

The repository includes a Termux downloader for the NLM CPC archive dated 2026-12-07. It verifies the MD5 published by NLM, extracts the three CPC RRF files, builds a provenance-preserving batch, and runs a preview:

```bash
bash scripts/download-rxnorm-cpc.sh
```

The default download location is outside the Git repository under `$HOME/storage/downloads/rxora-medical-sources/`. The batch has `jurisdiction: US`; it is a terminology reference only, not an Iraqi product registration or clinical reference.

The builder can also be run manually after extracting the three files:

```bash
node scripts/medical-knowledge-build-rxnorm-batch.js \
  /path/to/extracted-cpc-directory \
  2026-12-07 \
  /tmp/rxnorm-cpc-2026-12-07.json \
  /path/to/RxNorm_full_prescribe_12072026.zip
```

## Run preview

```bash
node scripts/medical-knowledge-import-preview.js /tmp/rxnorm-cpc-20261207.json
```

The preview command prints a report only. The batch-preparation command writes a standalone JSON batch to the path you specify, but neither command writes to `medications.catalog.json` or any database.

## Status meanings

- `ready-for-review`: syntax, source and stream gates passed; not approved for publication.
- `needs-correction`: one or more records require correction.
- `blocked`: source terms, jurisdiction, or clinical activation gate failed.
- `invalid-batch`: batch header or source reference is incomplete.

`approvedForCommit` is always false and `writesPerformed` is always false in this release.

## Promotion requirements

A future promotion workflow must be separately approved and must include: an authorized source adapter, immutable source snapshot SHA-256, exact source version and retrieval time, record-level source locator, duplicate/conflict report, pharmacist reviewer record for clinical facts, and a rollback plan. The preview validates the SHA-256 format; the operator remains responsible for computing it from the exact source artifact. No production table or deployment is changed by this patch.
