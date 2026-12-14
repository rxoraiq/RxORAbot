# Phase 3.13.23 — Mini App quick-actions control

Date: 2026-12-14

Status: Implemented in an isolated review branch. This phase changes only the Mini App navigation experience.

## 1. User experience

The mobile bottom navigation continues to contain five items:
- Home
- AI assistant
- Prescriptions
- Dose calculator
- Plus (quick actions)

The plus control now opens a bottom sheet rather than navigating directly to the prescription page. The sheet provides five shortcuts:
1. AI assistant
2. Prescription preview
3. Dose calculator
4. Drug safety center
5. Reminders

The existing four navigation destinations are unchanged. The desktop sidebar is unchanged.

## 2. Interaction and accessibility

The sheet:
- provides English and Arabic copy;
- uses the current layout direction and brand theme tokens;
- closes when a shortcut is selected, the close control is pressed, the backdrop is selected, Escape is pressed, or Telegram BackButton is used;
- moves focus into the dialog when it opens and returns focus to the plus control when it closes;
- wraps Tab and Shift+Tab navigation inside the dialog;
- exposes dialog semantics, an accessible title, and expanded/has-popup state on the plus control;
- respects Telegram safe-area insets and reduced-motion preferences.

## 3. Existing service boundaries

The quick actions are navigation shortcuts only. They do not enable new backend services:
- Prescription preview continues to use local device preview; no upload or OCR is added.
- The calculator continues to convert a dose already prescribed by a qualified professional; it does not select or recommend a drug or dose.
- The drug safety center continues to explain that verified medication data is not connected.
- Reminders continue to display their current not-configured state.
- The AI assistant uses its existing Mini App consent and Gateway flow; this phase does not change model routing or provider configuration.

## 4. Files changed

- `miniapp/src/App.tsx`: quick-actions state, localized labels, navigation actions, dialog behavior, keyboard dismissal and focus handling.
- `miniapp/src/styles.css`: responsive sheet, backdrop, safe-area spacing, action cards, RTL layout and animation behavior.
- `PHASE3.13.23-CHANGELOG.md`: phase summary.

## 5. Validation plan

- Run repository-wide `npm test`.
- Run `npm run build` to validate TypeScript/React compilation and the Vite bundle.
- Run the AI Gateway test suite and pinned Wrangler dry-run through the existing GitHub Actions workflow.
- Review generated changes and verify that the bottom bar still has exactly five controls on mobile.
- Do not deploy the Mini App or alter Telegram Serverless production configuration as part of this PR.

## 6. Explicit exclusions

No data migration, Durable Object change, secret update, payment behavior, upload pipeline, OCR, drug database, clinical validation or production deployment is part of this phase.
