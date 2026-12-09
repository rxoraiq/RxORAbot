# RxORA Phase 3 - Source and Licence Assessment

Assessment date: 2026-12-09
Jurisdiction target: Iraq (IQ)
Policy: Hybrid official/open + licensed sources
Priority: Integrated medication knowledge, patient-specific safety screening, prescription extraction support, and calculation context.

## Executive decision

The project must not bulk-copy proprietary references or remove source attribution. The uploaded PDFs have been inspected for document identity, scope and reuse terms. Only source metadata is registered in the code at this stage. No clinical monograph, dosing table, interaction record, injectable instruction or price row has been imported into the production catalogue.

## Uploaded references

| Uploaded file | Findings from the file | RxORA decision |
|---|---|---|
| `Updated Antibiotic Guidelines.pdf` | bpacnz Primary Care Antibiotic Guide, ©2023 bpacnz. The document says reproduction is limited by bpacnz website terms and that the guidance is designed for New Zealand only. | Do not copy treatment tables or dosing content into a commercial Iraqi product. May inform a checklist of review topics only. Obtain permission for other reuse. |
| `Injectable drugs guide (1).pdf` | Injectable Drugs Guide, first published 2011, Pharmaceutical Press. It states all rights reserved and reproduction requires prior written permission. | Do not ingest its monographs, compatibility tables or preparation instructions. It is also too old to serve alone as current clinical evidence. Obtain licensed current injectable reference. |
| `The WHO Antibiotics Book 2022.pdf` | The uploaded item is the Web Annex / Infographics. Its notice specifies CC BY-NC-SA 3.0 IGO, non-commercial use, attribution and share-alike; commercial use requires permission. | Do not put its adapted or copied clinical content into a commercial RxORA build without written WHO permission. Use current WHO sources with appropriate terms review. |
| `ALGrawany BNF-89th March-september  2025.pdf` | Cover says BNF 89, March-September 2025. Interior imprint identifies BNF 85, ISBNs for BNF 85 and copyright ©2023 BMJ Publishing Group / Royal Pharmaceutical Society; all rights reserved, prior written permission required. | Quarantined. Do not treat it as verified BNF 89 or ingest any monographs. Obtain a legitimate licensed BNF data feed/API and resolve the file provenance. |

## Iraq-first official sources

### GUDEA - Iraq National Drug System

Official public-facing system for QR/product verification. Its public description includes product identity, manufacturer, expiry and official price. The Iraq government service page notes that not all medicines have yet been entered and records are being added progressively. The current public pages inspected do not document a supported bulk API or commercial redistribution licence. Decision: metadata and manual product verification may be referenced; automated integration requires written access and reuse confirmation. A missing result must not be treated as proof of non-registration or poor quality.

### KIMADIA awarding prices

KIMADIA publishes dated drug and awarding tables. These are procurement/award data, not automatically a retail patient price. Decision: only store as `procurement-award` with tender/award reference, date window, unit/pack basis and IQD currency. Do not show as a retail pharmacy price.

### Iraq Essential Drugs List 2023

WHO hosts an Iraq Essential Drugs List 2023 publication. It is a national list candidate, not a complete monograph or clinical rule set. Decision: use for candidate formulary mapping after confirming official currency, document rights and permitted commercial reuse.

### Iraq Pharmaceutical Country Profile 2020

The uploaded/currently accessible MOH-WHO profile says it may be freely reviewed, quoted, reproduced or translated with acknowledgment, but may not be sold or used for commercial purposes or profit. It is historical 2020 context. Decision: no content ingestion into commercial RxORA. Use only to identify current Iraqi authority contacts and then reconfirm with current MOH sources.

## Open / lower-friction international source candidates

### openFDA Structured Product Labeling

FDA's SPL data page lists the dataset licence as Public Domain and CC0 and updates weekly. The data are US product labels submitted by manufacturers. openFDA explicitly warns not to rely on the data to make medical-care decisions. Decision: candidate for identity/label metadata and evidence lookup only; not a stand-alone Iraqi clinical decision source. Preserve SPL set ID, label version/date, section identifier and source disclaimer.

### NLM RxNorm Current Prescribable Content

NLM states the Current Prescribable Content subset does not require a licence to download; NLM requests attribution. RxNorm content is US-centric and contains few, if any, Iraq-specific products. Decision: candidate terminology/ingredient/strength identity resolver only, not a local market or clinical-dose source. Do not use proprietary vocabularies from the full RxNorm dataset without checking their source restrictions.

### NLM DailyMed SPL Web Services

Provides current and archived SPL versions and a label-last-updated header. Decision: candidate versioned label lookup after terms and data-field review. Active/archived state must be stored; US labels do not establish Iraqi authorisation.

### WHO AWaRe 2025

WHO's 2025 AWaRe classification is intended for antibiotic-use monitoring and stewardship. Decision: candidate classification source after its publication-specific reuse terms are checked. Do not confuse AWaRe category with an indication-specific prescription protocol.

### WHO AWaRe Antibiotic Book 2022

The WHO publication describes choice, dose, route and duration for common infections, but also lists 2024-2025 guidelines published after the book and says it is being updated. The uploaded web annex's licence is non-commercial. Decision: no commercial ingestion without permission; not the sole current source.

## Licensed clinical decision support vendors to evaluate

- DrugBank Clinical API: vendor says commercial product use requires a separate commercial licence. Its documented regions are US, Canada and EU; confirm Iraq coverage before considering a contract.
- FDB MedKnowledge: advertises medication information, decision support, pricing and APIs. Confirm licence, Iraq formulary mapping, country-specific products, and price type in writing.
- Wolters Kluwer Medi-Span: advertises interaction, duplicate therapy, pregnancy/lactation/age and route screening APIs. Confirm regional data coverage and contractual permissions for Iraq.

No vendor has been selected or licensed.

## Pricing policy

RxORA must distinguish:

1. `official-patient-price` - official consumer price published by the relevant Iraqi authority (e.g. GUDEA if a documented record is available).
2. `procurement-award` - awarded public procurement price (e.g. KIMADIA), not a consumer retail price.
3. `tender-offer` - bid/tender offer, not an awarded or retail price.
4. `pharmacy-observed` - direct pharmacy quote with location, observation timestamp and verification method.
5. `other` - explicitly labelled source category.

Every price must include currency, pack basis, jurisdiction, date observed, source locator and verification state. Stale or missing prices become unavailable; prices do not influence treatment selection.

## Prohibited ingestion rules

- Never strip attribution, copyright or licence conditions from the internal source register.
- Never bulk-extract BNF, Injectable Drugs Guide, bpacnz or WHO NC-SA content for a commercial database without the required permissions.
- Never scrape GUDEA/KIMADIA at scale without confirming terms and approved access.
- Never use prices from tender awards as retail prices.
- Never infer clinical safety from product registration, a label, or absence of a database record.
- Never infer an Iraqi dosing protocol from US or New Zealand data.
