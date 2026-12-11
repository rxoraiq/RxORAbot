# Phase 3.13.9-B2 — Provider Identity and Fingerprint Primitives

Status: Implementation foundation; no production secret configured and no production data changed.

## Scope

This change introduces pure, testable primitives for credential and provider-principal fingerprints and canonical ProviderConnection/ProviderPrincipal record creation. It does not connect provider credentials to live owner routes, deduplicate stored connections, migrate Registry v2, change Worker bindings, or alter routing.

## Dedicated fingerprint keyring

The future Worker secret is named `PROVIDER_FINGERPRINT_KEYRING`. It is separate from `VAULT_ENCRYPTION_KEY` and has this JSON structure:

```json
{
  "activeKeyVersion": "v1",
  "keys": {
    "v1": "BASE64_ENCODED_32_BYTE_KEY"
  }
}
```

The parser rejects an invalid/oversized keyring, missing active version, non-32-byte keys, duplicate key material across versions, and any HMAC key equal to the decoded vault encryption key. It returns an opaque frozen handle; raw key bytes remain in a module-private WeakMap and are not enumerable or JSON-serializable. Callers receive only the algorithm, active version, and version list. The keyring secret is not added to `wrangler.jsonc`, the repository, GitHub Actions, or production secrets in this phase.

## Domain separation

HMAC-SHA-256 messages use a structured tuple containing the fixed RxORA fingerprint namespace, schema version, purpose, provider, optional principal scope type, and input value. Credential and principal fingerprints therefore cannot collide merely because their input strings happen to match. Provider IDs and principal scope types are included in the signed context.

The fingerprint field persists only the tuple `{ algorithm, keyVersion, value }`. ProviderConnection separately retains only the existing AES-256-GCM encrypted credential envelope; plaintext credentials and raw provider account/organization/project identifiers are not included in returned records.

## Rotation behavior

The active key version creates new fingerprints. Candidate helpers also calculate fingerprints for every retained key version so a later lookup/re-index operation can still find records created under an older key. Old keys MUST remain in the keyring until all applicable canonical records and indexes have been re-indexed and independently verified. These helpers do not themselves perform that re-indexing or retire old keys.

## Record boundaries

- ProviderConnection represents one credential/API-key and contains its encrypted credential, one credential fingerprint, verification metadata, and zero or more verified principal references.
- ProviderPrincipal represents one verified provider-side scope. Its raw identifier is converted to a keyed fingerprint and is not stored in the record. The current accepted `identitySource` values are `provider_api`, `owner_verified`, and `validated_metadata`.
- Linking requires matching provider IDs and adds only an opaque principal record ID. It does not infer a shared principal from provider name alone. Different API keys remain separate ProviderConnections even when they link to the same verified ProviderPrincipal. A matching credential fingerprint is not, by itself, permission to merge records; any future deduplication must also establish compatible connection context.

## Explicit non-goals and release gates

No provider live-verification API, account discovery, model catalog, entitlement classification, quota observation, reservation lifecycle, public Worker route, or UI integration is added here. No new secret is provisioned. No Worker deployment, Durable Object migration, production storage write, data snapshot, or traffic change is performed.

The next implementation step must wire these primitives into a server-only owner workflow and test duplicate/near-duplicate credentials, separate account principals, concurrency, and key-rotation re-indexing before any production migration is considered. Production migration remains subject to the separate backup, logical inventory, PITR bookmark, staging restore, rollback, and explicit authorization gates.
