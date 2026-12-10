# RxORA Medical Knowledge Layer

This is the single source-of-truth module for future server-side medication knowledge consumers. It lives under `tgcloud/lib/` so bot handlers, prescription-processing services and future medication endpoints can import the same contracts without duplicating clinical rules in the Mini App.

## Files

- `source-coverage.js`: page-level topic and medication-field coverage indexing for the five uploaded PDFs registered in central release phase-3.10.1; stores page hashes and topic signals, never raw page text.
- `source-registry.js`: source provenance, jurisdictions, access / reuse status and limitations.
- `contracts.js`: normalized query, medication-record validation, source/evidence gates, price validation and shared AI/OCR/calculation envelope.
- `index.js`: stable module exports.
- `import-pipeline.js`: preview-only local batch validation; never writes to the catalogue or database.
- `adapters/rxnorm-cpc.js`: RxNorm CPC identity parser for RXNCONSO, RXNREL and RXNSAT; it preserves raw relationship edges and U.S.-only identifiers.
- `adapters/openfda-spl.js`: narrow openFDA SPL identity metadata normalizer.
- `adapters/dailymed-spl.js`: DailyMed v2 SPL metadata-only normalizer; US-only and reuse-review gated.
- `adapters/pubchem-compound.js`: PubChem chemical-property candidate normalizer; contributor-level provenance review required and catalogue import disabled.
- `iq-product-verification-staging.js`: offline, review-only staging packet builder for manually observed GUDEA candidates.
- `iq-product-verification-review.js`: offline human-review decisions for Phase 3.8.0 GUDEA observations; never grants registration, catalogue, publication or clinical approval.
- `medications.catalog.json`: intentionally empty initial catalogue; no medicine facts have been imported.
- `medication-record.schema.json`: proposed medication/product/fact schema.
- `price-observation.schema.json`: Iraqi price observation schema with explicit price type.

## Important current state

- This module is a contract and source registry, not a connected live drug database.
- The catalogue is empty by design.
- No clinical source currently has `clinicalUseEligible: true`.
- The import pipeline is preview-only. It validates source, version, jurisdiction, locator and artifact hash format; it never commits or persists records.
- Current identity adapters are US-only reference vocabularies and must never be treated as Iraqi product registration or Iraqi clinical guidance.
- Price imports from GUDEA / KIMADIA are blocked until written reuse / integration permission is documented.
- Clinical-fact imports are blocked until a source is explicitly approved for Iraq-specific clinical decision support and pharmacist review is recorded.
- Source references and licences must be resolved before import.
- Clinical facts require an approved reviewer record and exact population / jurisdiction scope.
- It does not modify `tgcloud/schema.js` and does not create database migrations.

## Future consumers

- AI assistant: retrieve only source-backed, approved facts; include source/version/locator in model context.
- Prescription extraction: resolve names and products as candidates; never invent unreadable strength, frequency or route.
- Dose calculation: provide a confirmed product concentration / unit as input context; arithmetic remains in `calculations.js`.
- Drug safety: evaluate only the exact domain and patient/product scope supported by an approved evidence record.
- Pricing: distinguish patient retail price from procurement award, tender offer and pharmacy observation.

## Phase 3.6.1 open identity enrichment

DailyMed and PubChem adapters return metadata / chemical-identity candidates only. DailyMed label text is not downloaded; PubChem contributor-level licensing is unresolved. Both are review-only and are not enabled in the catalogue import pipeline. See `docs/PHASE3.6.1-OPEN-IDENTITY-ENRICHMENT.md`.

## RxNorm CPC download and preview

Use `bash scripts/download-rxnorm-cpc.sh` in Termux to download the NLM Current Prescribable Content release dated 2026-12-07, verify its published MD5, extract the three RRF files, build a provenance-preserving batch, and preview it. The download script stores source files outside the repository by default. See `docs/PHASE3-RXNORM-CPC-GUIDE.md`.

The CPC subset is U.S.-market focused. Imported records remain `jurisdiction: US`, `foreign-reference-only`, and `clinicalStatus: unavailable`; they are not evidence of Iraqi registration, local price, dosing or interactions.

## Uploaded PDF references

See `docs/PHASE3-UPLOADED-SOURCES-REVIEW.md` for the actual identity, scope and reuse review of the four uploaded PDFs. Source attribution and restrictions remain in the internal source registry.

## Local import preview

Run `node scripts/medical-knowledge-import-preview.js path/to/batch.json` to validate a normalized local batch. See `docs/PHASE3-MEDICAL-IMPORT-PIPELINE.md`. The command prints a preview only; it does not fetch remote data, change JSON catalogues, or write to a database.

Do not import this module into the Mini App bundle with licensed source data or API keys. Client UI should later call a server-side, authenticated read endpoint.

## RxNorm CPC parser quality gate

The CPC parser handles both CUI-to-CUI and AUI-to-AUI RXNREL rows. For AUI endpoints, it resolves RXAUI values through the RXNCONSO RXAUI-to-RXCUI index and preserves the original identifiers, endpoint types, relationship code, RELA, source vocabulary and NLM direction (`RXCUI2_TO_RXCUI1`). Unresolved or ambiguous AUIs are counted separately from structurally malformed rows. It also retains `RXN_AVAILABLE_STRENGTH` and `RXTERM_FORM` as identity/UI metadata only; these are not clinical dose facts. The import preview blocks a non-empty relationship source if zero edges were retained; inspect builder diagnostics before attempting to stage the batch.

## Phase 3.8.0 verification staging

The local staging builder revalidates Phase 3.7.0 GUDEA observations and produces an offline human-review packet. It collapses identical candidate IDs and quarantines conflicting payloads, but does not perform fuzzy matching or canonical product merging. Run `node scripts/build-iq-product-verification-staging.js <input.json> <output.json>` with the output outside the Git repository. The generated packet is not the medication catalogue and cannot be imported or published. See `docs/PHASE3.8.0-IQ-VERIFICATION-STAGING.md`.

## Phase 3.9.0 observation review audit

The local review builder attaches human decisions to the validated Phase 3.8.0 staging packet. Decisions concern only transcription / evidence quality, not registration, authenticity, safety or clinical suitability. The generated audit packet remains offline and cannot be imported, published or used for clinical activation. Run `node scripts/build-iq-product-verification-review.js <staging-packet.json> <decisions.json> <output.json>` with all files outside the repository. See `docs/PHASE3.9.0-IQ-VERIFICATION-REVIEW.md`.


## Phase 3.10 uploaded source coverage

The local source coverage builder scans every page of the five uploaded PDFs and creates a page-numbered manifest with source/page SHA-256 digests, word counts, topic tags and medication-field signals. It does not retain or copy page text, proprietary tables, doses, injectable instructions or infographics. All results remain review-only and blocked from catalogue import. Run `node scripts/build-uploaded-source-coverage.js <bpac.pdf> <injectable.pdf> <who-annex.pdf> <bnf85.pdf> <bnfc.pdf> <output.json>`. See `docs/PHASE3.10-UPLOADED-SOURCE-COVERAGE.md`.


## Phase 3.10.1 — central five-source alignment

Coverage now uses the canonical source IDs and SHA-256 fingerprints from the central rxoraiq/RxORA-Medical-Sources phase-3.10.1 release. Legacy WHO and BNF identifiers remain accepted. BNF 85 provenance remains quarantined, and the BNFC 2022–2023 source is indexed as paediatric reference metadata only. Expected coverage is 4,352 pages across five PDFs; this remains a review inventory, not a clinical catalogue.

## Phase 3.11.1 — local pinned central-source release

The private central repository remains the authoring source of truth. A local build step reads its authenticated Git checkout and generates tgcloud/lib/medical-knowledge/central-source-release.js with the pinned manifest, intentionally empty catalog and five metadata-only source records. The bot validates this static bundle locally and does not request GitHub during a user interaction. No PDFs, extracted text, monographs, doses or clinical facts are bundled. Clinical activation and catalogue import remain disabled. Run node scripts/build-central-source-release.mjs <central-repository-path> to regenerate the bundle, then run bash scripts/validate-phase-3.11-termux.sh. See docs/PHASE3.11-CENTRAL-SOURCE-SYNC.md.
