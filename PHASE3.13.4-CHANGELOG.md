# Phase 3.13.4 — OpenRouter probe hardening

## Changes
- Increased the OpenRouter connectivity probe output budget from 16 to 256 tokens.
- Requested minimal reasoning effort and excluded reasoning details from OpenRouter probe/chat responses, preserving visible answer capacity.
- Distinguished reasoning-token exhaustion (`provider_output_limit_reached`) from an empty response and transport failures.
- Added safe Worker transport diagnostics containing only the stage, provider host, error name and low-level cause code; no API keys, prompts, or response bodies are logged.
- Added text extraction for common string and text-part response shapes.

## Validation
- Added regression tests for probe token budget, reasoning settings, output-limit classification, and text-part response extraction.
- No changes to owner authorization, key encryption, quotas, paid-model policy, chat consent, clinical restrictions, or Durable Object schema.

## Deployment
- Source and tests only. No Cloudflare Worker deployment, secret change, Mini App deployment, TgCloud backend deployment, or migration is performed by this patch.
