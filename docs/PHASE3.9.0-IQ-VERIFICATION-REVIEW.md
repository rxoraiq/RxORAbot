# Phase 3.9.0 — GUDEA observation review audit (offline / review-only)

## Purpose

Add a second-stage human review audit packet for the Phase 3.8.0 offline staging packet. Review decisions describe only the quality of the submitted observation, transcription and attached evidence. They do not determine the legal or regulatory status of a medicine.

## Decisions

Each staged candidate may receive one decision:

- `observation-confirmed`: the reviewer accepts that the submitted observation and its transcription are adequately supported by the supplied evidence.
- `observation-rejected`: the reviewer rejects this submitted observation record as insufficient or unreliable. This does not establish a product's regulatory status.
- `follow-up-required`: the observation needs additional evidence or clarification and remains unresolved.

A missing decision remains `pending-human-review`. Decisions are keyed to an existing candidate ID, must have a unique review-record ID, role, offset-aware timestamp and a reason of at least ten characters. The reviewer role is only a supplied audit label; this module does not authenticate reviewer identity or professional credentials.

## Revalidation

Before review decisions are attached, each Phase 3.8.0 candidate is rebuilt through the Phase 3.7.0 candidate constructor. Unknown properties, tampered source terms, altered safety flags, clinical assertions, unapproved nested price fields and malformed evidence are rejected. The staging packet's source, jurisdiction, batch flags, outcome counts, duplicate/conflict arrays and rejection counts are also checked for consistency.

## Output restrictions

The resulting review packet is an offline audit artifact. It always sets:

- `approvedForCatalogImport: false`
- `catalogWritesPerformed: false`
- `publicDisplayAllowed: false`
- `clinicalActivationAllowed: false`
- `sourceReusePermissionGranted: false`
- `reviewerAuthenticationPerformed: false`
- `reviewerCredentialsVerified: false`
- `networkRequestsPerformed: false`
- `writesPerformed: false`

An `observation-confirmed` decision is not evidence that a product is registered, authentic, safe, available or clinically appropriate. It does not grant GUDEA data reuse permission. Source licence and written permission requirements remain unchanged.

## Build locally

The staging packet, decisions file and output file must be stored outside the Git repository. The CLI refuses to overwrite an existing output file and rejects input files larger than 5 MB.

```bash
node scripts/build-iq-product-verification-review.js \
  "$HOME/storage/downloads/rxora-medical-sources/gudea-review-packet.json" \
  "$HOME/storage/downloads/rxora-medical-sources/gudea-review-decisions.json" \
  "$HOME/storage/downloads/rxora-medical-sources/gudea-review-audit.json"
```

The decisions file may be a JSON array or an object containing a `decisions` array. Each decision has this shape. The example is illustrative; do not claim a professional role unless it is accurate:

```json
{
  "candidateId": "existing-candidate-id",
  "decision": "observation-confirmed",
  "reviewRecordId": "unique-local-review-id",
  "reviewerRole": "pharmacist-reviewer",
  "reviewedAt": "2026-12-10T12:00:00+03:00",
  "reason": "Source observation and transcription were checked."
}
```

Use a new local review-record ID per decision. Do not include patient identifiers or raw QR payloads.

## Validation

Run `bash scripts/validate-phase-3.9.0-termux.sh`. Tests cover confirmed, rejected, follow-up and pending outcomes; not-found semantics; unknown / duplicate decisions; timestamp and reason validation; tampered packet flags; altered candidate fields; and inconsistent summary counts.

## Not included

- No catalogue promotion or canonical product record creation.
- No GUDEA API call, scraping, QR scan, price publication or public lookup endpoint.
- No legal registration / authenticity determination.
- No clinical fact ingestion, clinical activation, database schema, deployment or TgCloud changes.
