# RxORA Serverless Project Rules

- Use Telegram Serverless runtime only for bot backend modules.
- Deployable JavaScript modules must live under `tgcloud/schema.js`, `tgcloud/lib/`, `tgcloud/handlers/`, `tgcloud/endpoints/`, or `tgcloud/tasks/`.
- The serverless runtime provides `sdk` and its submodules plus project-local modules. Do not import arbitrary npm packages from deployed `tgcloud/` modules.
- Relative imports inside `tgcloud/` must end with `.js`.
- Handler, endpoint and task directories are flat; only `lib/` may have subdirectories.
- Never trust user IDs supplied by the Mini App. Use `ctx.initData.user`, which Telegram Serverless validates for endpoints.
- Do not use `initDataUnsafe` as an authentication source on the client.
- Use DB tables for queryable durable records; `kv` for small key-value state; `cache` only for disposable values.
- No foreign keys are supported by this database abstraction; enforce ownership in every query using the verified Telegram user ID.
- Never store Bot API token, TgCloud CLI token, AI provider key, R2 secret, or other credentials in source files.
- Never infer or recommend a prescription dose. OCR output must be marked unverified and reviewed by a pharmacist/prescriber.
- Do not enable image processing until privacy consent, secure file transfer, retention/deletion and provider-secret handling are configured.
- Before a full `tgcloud push`, run `npm run build` and inspect `npx tgcloud status`.
- After changing `schema.js`, deploy the schema and run `npx tgcloud migrate` as a separate reviewed step.

- Owner access is based only on numeric Telegram IDs from the local-only `tgcloud/lib/private-config.js`; never grant access by username.
- `tgcloud/lib/private-config.js` is git-ignored but is a deployed Serverless module; create it locally before `tgcloud push`. Never use `git add -f` on it.
- The support Telegram account is a contact destination only and has no admin permissions.
