# RxORA V2.3.1 Phase 1 — release notes

## Brand and navigation
- Applies the RxORA blue/cyan/violet visual language and transparent mark/wordmark assets.
- Provides Arabic/English layout, dark/light themes, responsive glass cards, Telegram content-safe-area variables, a fullscreen control for supported Telegram clients and a branded navigation bar.
- Main navigation: Home, RxORA AI, Prescriptions and Dose Calculator; the central plus menu opens camera or local file selection.
- Sidebar groups profile, language, appearance, premium, notifications, legal information, clinical safety and owner access.

## Premium and support
- Premium plan screen supports monthly, half-year, annual and owner-configured custom duration entries.
- Prices and plans remain unavailable until explicitly configured by the owner.
- Digital services inside Telegram are billed in Telegram Stars (XTR); successful payment is handled through the Bot API payment updates.
- Monthly auto-renewal is optional and is restricted to Telegram's supported 30-day subscription period. Other durations are one-time purchases. Renewal periods are stored independently from the original charge-control row so cancellation and a refunded renewal do not silently rewrite the original paid period.
- Activation codes are one-time and bound to a specific Telegram user ID. Owner-issued support codes are only for complimentary, beta, goodwill, service-recovery or internal testing access; they must not replace Stars payment for paid digital access.
- Support links: Telegram `@Farmosia`; WhatsApp `+964 780 641 2684`.

## Dose calculator
- Supports arithmetic conversion using values supplied from an existing prescription.
- Shows per-dose milligrams, per-dose millilitres and calculated total daily milligrams.
- Optional maximum single/day comparisons use only user-entered values.
- Patient context is recorded locally in the interface and is not matched to a clinical rules database.
- It does not choose medicines or doses and must not be used as evidence that a prescription is clinically safe.

## Deliberately unavailable
AI chat, OCR, cloud prescription storage, drug interaction checking, therapeutic alternatives, drug prices, dose recommendations, clinical warnings based on conditions/pregnancy/lactation and automatic medication reminders are not connected in this release. Their panels must communicate this status rather than invent results.

## Release limitations
Serverless JavaScript syntax, TypeScript/TSX transpilation syntax and JSON configuration were checked in the work-copy. A complete Vite production build was not run here because project dependencies are not installed in this container. This code has not been tested with the user's live Telegram account or real Stars transactions from this workspace. The operator must build, inspect the cloud diff, deploy, migrate and perform payment/webhook tests in their own account before enabling paid plans.
