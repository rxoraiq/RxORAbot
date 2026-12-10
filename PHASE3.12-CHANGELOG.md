# Phase 3.12.0 — Secure AI Model Gateway and Owner Console

- Adds an independent Cloudflare Worker for owner-only AI model registration and provider connectivity testing.
- Verifies raw Telegram Mini App `initData` using Telegram's third-party Ed25519 signature, published production public key, numeric bot ID, and an age limit; numeric owner IDs are checked server-side without storing a bot token.
- Encrypts provider API keys using AES-256-GCM before storing ciphertext in a dedicated Cloudflare KV namespace.
- Supports fixed HTTPS OpenAI-compatible endpoints for OpenAI, Groq, DeepSeek, OpenRouter, Together AI, and Mistral.
- Adds model list, add, test, activate/deactivate, default selection/clearing, and delete operations to the existing owner console.
- Requires a successful connection test within 24 hours before activation/default selection.
- Never returns API keys or encrypted key material to the Mini App and does not log secrets.
- Does not add a Telegram Serverless database schema change or migration.
- Does not enable user-facing AI chat, OCR, file upload, clinical recommendations, or clinical decision support.

Deployment is intentionally not performed by the patch. See `cloudflare/ai-gateway/README.md`.
