# Cloudflare — RxORA storage layer

## What Cloudflare does in this architecture
Telegram Serverless already hosts the Mini App and runs bot endpoints. Cloudflare Pages is therefore not needed for the same Mini App in this design.

Cloudflare is reserved for:
1. Optional custom DNS/domain for public documentation or status pages.
2. **Private R2 object storage** for prescription image/PDF bytes only after a secure upload gateway is implemented.

## Create a private R2 bucket
The Cloudflare R2 documentation currently describes the Cloudflare CLI `cf` flow:
```bash
cf auth login
cf r2 buckets create --name rxora-private-prescriptions
cf r2 buckets list
```
Use a bucket scoped API token only if an S3-compatible client is required. Grant Object Read & Write only for the specific RxORA bucket. Never enable public bucket access for prescription files.

## Do not connect R2 directly from the Mini App
Never place R2 access keys in React code, `VITE_*` variables, a committed file, or browser storage. Do not create public object URLs for health documents.

## Gateway milestone (not deployed by this starter)
Before storing image bytes in R2, implement a Cloudflare Worker upload gateway that:
- validates Telegram Mini App initData server-side using the bot token held as a Cloudflare Worker secret;
- checks an explicit and current user consent state, not just a client checkbox;
- issues short-lived, single-object upload permissions or accepts the upload itself;
- uses private R2 binding and unpredictable object keys;
- enforces MIME, size, file-signature and rate limits;
- records metadata and retention in the application database;
- supports authenticated retrieval and deletion;
- deletes temporary files according to a documented retention schedule.

This starter intentionally does not claim R2 upload integration is active. First establish how the Telegram Serverless consent state is securely checked by the gateway and test the full deletion path.

## RxORA AI model gateway (Phase 3.12)

The owner-only model registry and provider connectivity probe live in `cloudflare/ai-gateway/`. Provider API keys are encrypted with an AES-256-GCM key held as a Cloudflare Worker secret before storage in a dedicated KV namespace. Telegram Mini App `initData` is verified using Telegram's third-party Ed25519 signature and the numeric bot ID; no bot token is stored in this Worker. UI state and usernames are not authorization sources. See `cloudflare/ai-gateway/README.md` for setup and deployment steps.

This gateway does not yet expose user chat, patient-data processing, OCR, diagnosis, prescribing, or clinical decision support. The RxORA assistant remains disabled until those separate privacy and evidence controls are implemented and reviewed.
