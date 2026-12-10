# Phase 3.13.6 — Cloudflare Fetch Redirect Compatibility

## Root cause
The Worker uses `redirect: "error"` for authenticated upstream provider
requests. The configured compatibility date is 2026-12-10, which predates
Cloudflare's default support date of 2026-12-22 for this behavior.

Without the `fetch_redirect_error` compatibility flag, Workers rejects
such fetch calls with a TypeError before sending the request.

This caused model probes for both OpenRouter and Groq to be classified as
provider_network_error before an upstream HTTP response was received.

## Fix
- Enabled `fetch_redirect_error` in Wrangler compatibility_flags.
- Preserved `redirect: "error"` so provider credentials are not forwarded
  through unexpected redirects.
- Added a regression test that verifies the compatibility flag is present
  whenever the compatibility date predates the default support date.

## Scope
- No provider API keys changed.
- No provider endpoints changed.
- No model billing or access tiers changed.
- No automatic fallback policy changed.
- No Durable Object schema or migration changed.
- No deployment is performed by this patch.
