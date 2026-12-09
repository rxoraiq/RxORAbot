# Phase 3.7.0 — Iraq product verification intake (review-only)

## Purpose

Add a deterministic local validator for a human-entered observation made through the official Iraqi GUDEA product-verification service. This is an intake and audit envelope only. It is not a GUDEA integration and does not create an Iraqi medicine catalogue.

## What it accepts

- A caller-supplied candidate ID.
- One explicit lookup outcome: `found`, `not-found-in-lookup`, or `inconclusive`.
- An HTTPS locator on `gudea.gov.iq` or one of its subdomains.
- Observation date/time, manual verification method, reviewer role, and optional SHA-256 hashes for a saved evidence artifact or QR payload.
- When the outcome is `found`, a narrowly structured set of product identity fields and an optional IQD patient-price observation with pack basis.

Raw QR payloads are not stored. Only a SHA-256 digest may be supplied. The module does not fetch a URL, scrape a page, scan a QR code, or persist the candidate.

## Safety semantics

- `found` means only that a human observed a result in the stated lookup; it is not an independent regulatory or clinical conclusion.
- `not-found-in-lookup` does not mean unregistered, counterfeit, unsafe, poor quality, or unavailable.
- Price observations are always tagged `official-patient-price`, IQD, and pack-basis-specific; they are not published or imported.
- All candidates remain `pending-human-review`, `candidateOnly`, `catalogImportAllowed: false`, `publicDisplayAllowed: false`, `clinicalUseEligible: false`, and `writesPerformed: false`.
- Commercial reuse, caching, redistribution, and automated access remain blocked pending written permission from the service operator.
- No database schema, production catalogue, clinical rule, API, or deployment changes are included.

## Validation

Run `node --test tests/iq-product-verification.test.js`, then the full repository test suite and production build. Passing tests validate the software contract only, not the accuracy of a manual lookup or the legal right to reuse source content.
