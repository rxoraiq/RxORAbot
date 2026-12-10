# Phase 3.12.0 — AI Gateway and Owner Console

## Scope

This phase delivers model administration and synthetic provider connectivity tests. It deliberately does not enable user chat or clinical use. A model's successful connectivity test proves only that the configured endpoint returned a valid chat-completion payload; it does not validate medical accuracy, safety, suitability, privacy, licensing, or clinical evidence.

## Architecture

- Mini App owner console calls the Cloudflare Worker using the raw `Telegram.WebApp.initData` string.
- Cloudflare Worker verifies Telegram's third-party Ed25519 signature using Telegram's published production public key, the public numeric bot ID, the `auth_date`, and the numeric owner ID list. No bot token is stored in this Worker.
- Provider API keys are encrypted in the Worker with AES-256-GCM and then stored in the dedicated KV binding.
- Provider URLs are fixed and HTTPS-only to prevent arbitrary outbound requests.
- Model tests use a fixed synthetic prompt and return status/latency only.
- The Telegram Serverless backend and its schema remain unchanged.

## Owner controls

The existing Owner Control Center gains an AI Models tab. It can add a provider/model pair, test it, activate/deactivate it, select or clear a default model, and delete it. The API key is write-only from the UI; list responses never contain key material.

## Deployment boundary

The patch creates the Worker source, Wrangler configuration template, tests, and UI. It does not create Cloudflare resources, enter account secrets, authenticate Wrangler, deploy a Worker, or deploy the Mini App. Follow the exact setup steps in `cloudflare/ai-gateway/README.md` after reviewing the new files.

## Safety boundary

The gateway has no `/chat` route. The user-facing assistant remains disabled. Enabling patient-facing educational case discussion requires a separate implementation for consent, data minimization, secure processing, approved evidence retrieval, traceable citations, model fallback/timeout behavior, and clinical safety evaluation.
