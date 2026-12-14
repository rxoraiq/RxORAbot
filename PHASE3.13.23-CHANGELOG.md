# Phase 3.13.23 changelog

Date: 2026-12-14

## Mini App quick-actions navigation

- Changed the mobile bottom-bar plus control from a direct prescription-page shortcut to an accessible quick-actions sheet.
- Preserved the four existing navigation destinations and the plus control as the fifth bottom-bar item.
- Added five direct destinations: AI assistant, prescription local preview, arithmetic dose calculator, drug-safety center, and reminders.
- Added Arabic and English labels and concise descriptions.
- Added outside-click, close-button, Escape-key and Telegram BackButton dismissal.
- Added focus placement, focus restoration and Tab-key focus wrapping within the dialog.
- Added responsive styling, safe-area spacing, RTL arrow direction, and reduced-motion handling.

## Scope and safety

- Mini App UI only; no serverless handlers, schema, database records, provider credentials or Gateway behavior changed.
- Prescription selection remains local preview only; no file upload or OCR is introduced.
- Dose calculator remains arithmetic-only and does not recommend or validate a medicine dose.
- Drug safety and reminder destinations retain their existing unavailable-state explanations.
- No deployment, migration, production setting change or secret provisioning.
