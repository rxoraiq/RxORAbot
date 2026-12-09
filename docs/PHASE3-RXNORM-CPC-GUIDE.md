# RxNorm CPC in RxORA

## What RxNorm is

RxNorm is the U.S. National Library of Medicine's normalized naming system for generic and branded medicines. It gives concepts normalized names and stable RxCUIs so software can match drug names consistently across systems.

RxNorm is a terminology / identity layer. It is not, by itself, a prescribing guideline, dosing reference, interaction checker, Iraqi registration list, local availability source, or Iraqi price database.

## Release selected for the first import

- Product: RxNorm Current Prescribable Content (CPC), not the full licensed RxNorm release.
- Release date: 2026-12-07.
- Archive: `RxNorm_full_prescribe_12072026.zip`.
- NLM-published MD5: `39d54c59bc981c02b063b8f053d0bcc4`.
- Official file page: https://www.nlm.nih.gov/research/umls/rxnorm/docs/rxnormfiles.html
- Official CPC documentation: https://www.nlm.nih.gov/research/umls/rxnorm/docs/prescribe.html
- Official release notes: https://www.nlm.nih.gov/research/umls/rxnorm/docs/2026/rxnorm_releasenotes_prescribe_12072026.html

The CPC subset is publicly downloadable without a UMLS licence and contains three RRF files: `RXNCONSO.RRF`, `RXNREL.RRF`, and `RXNSAT.RRF`. NLM requests an acknowledgement in products that use RxNorm data. The December 7 release notes report 12,140 active SCDs, 8,125 active SBDs, 5,904 active INs, 1,967 active PINs, and 240,242 distinct RxNorm NDCs; these are U.S.-scope terminology / identifier counts, not Iraqi-market counts.

## Market and content limitations

CPC approximates drugs currently marketed in the United States. It excludes drugs exclusively marketed outside the U.S. and is not an Iraqi medicine catalogue. In RxORA every imported CPC record is stamped `jurisdiction: US` and `marketMatchStatus: foreign-reference-only`.

Use it to:
- normalize generic / brand terminology and synonyms;
- retain RxCUIs and source-coded relationships;
- retain U.S. NDC / UNII identifiers as U.S.-only identifiers;
- help the assistant and prescription parser generate candidate matches for human confirmation.

Do not use it to:
- claim that a product is registered or marketed in Iraq;
- infer Iraqi manufacturer, pack, availability or retail price;
- generate a dose, route, frequency, duration or therapeutic recommendation;
- mark interactions, contraindications or other clinical checks as negative / safe.

## What the importer does

`scripts/download-rxnorm-cpc.sh` downloads the selected CPC archive in the user's Termux environment, verifies the NLM MD5, extracts the three expected RRF files, builds a provenance-preserving JSON batch, and runs a preview.

The preview is non-writing: `approvedForCommit=false`, `writesPerformed=false`, and `requiresHumanReview=true`. It does not update `medications.catalog.json`, `tgcloud/schema.js`, or any database.

## NLM acknowledgement

Keep this acknowledgement in internal source metadata and include it in product source acknowledgements where appropriate:

> This product uses publicly available data courtesy of the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.

## Refresh policy

Use monthly CPC releases. Before updating, verify the release date and checksum on NLM's official RxNorm Files page. Preserve each archive, checksum, release identifier, retrieval date, and generated batch for audit. Do not silently overwrite an earlier release.
