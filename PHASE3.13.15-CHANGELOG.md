# Phase 3.13.15 — Together owner catalog controls

## Added
- Add owner Mini App controls to save an encrypted Together ProviderConnection.
- Add a selector for saved Together connections and an explicit model-catalog discovery action.
- Display bounded discovery results, including the number of skipped account-specific model entries.
- Add Arabic and English UI text.

## Safety
- Uses the existing owner-authorized `POST /owner/provider-model-definitions/discover` route.
- The Worker uses the selected encrypted ProviderConnection and fixed Together model-list endpoint.
- No chat-completion or generation request is sent.
- Discovery does not create `ConnectionModelAccess`, free-entitlement, billing, quota, test, or routing evidence.
- No secrets are returned to the UI; keys remain write-only and encrypted in the Worker.
- No Durable Object schema change, migration, Worker deployment, or production write.

## Validation
- Root tests and Vite production build must pass.
- AI Gateway tests and pinned Wrangler dry-run must remain green in GitHub Actions.
