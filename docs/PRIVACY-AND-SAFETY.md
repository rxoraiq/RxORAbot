# RxORA privacy and safety — pre-production gate

This is an engineering checklist, not a final legal notice or legal opinion.

## Before handling real prescriptions
- Publish the final privacy notice and terms.
- Identify lawful bases for each purpose and an appropriate GDPR Article 9 condition for health data.
- Assess whether a DPIA is required.
- Document data processors, international transfers, retention and deletion.
- Determine whether RxORA's intended purpose makes it Medical Device Software under EU MDR.
- Use licensed and jurisdiction-appropriate medication reference and interaction data.
- Complete security testing, clinical validation, usability testing and incident response procedures.

## Safety
- OCR output is transcription assistance, not a verified prescription.
- Never guess missing dose, route, frequency, duration or strength.
- Never suggest changing, starting, stopping or doubling treatment.
- Require pharmacist/prescriber confirmation of ambiguous or high-risk prescription details.
- The reminder organizer stores a user-entered title, scheduled time, time zone and status only after separate optional consent. Avoid patient identifiers and detailed clinical information.
- Withdrawal of reminder health-data consent cancels pending entries; in-flight delivery cannot be guaranteed to stop once a Telegram request has begun.
- Automatic Telegram reminder delivery remains disabled. The organizer is not an emergency alert or guaranteed dose-delivery system.
- Never imply a drug-interaction check is complete when the appropriate source is not connected.

## Deletion
The current delete endpoint first attempts to cancel any active Telegram Stars auto-renewal, then removes or de-links RxORA application rows for the Telegram account. If Telegram cannot cancel a recurring subscription, deletion stops and the user is asked to contact support. It cannot remove Telegram chat history or files retained by Telegram, and it does not cover Cloudflare R2 until that layer is implemented. Production deletion must cover every active store, queue, cache, processor and backup lifecycle.


## Phase 1 account preferences and avatar
- The Mini App may display the optional Telegram `photo_url` provided in the verified Mini App user payload. The image is used for display only; RxORA does not copy or store the image file in its own database in this phase.
- The Mini App stores the user's selected language (`ar`/`en`) and IANA time-zone identifier on the existing user record. The selected time zone is used for date display. Reminder organizer entries are stored only after separate optional consent; automatic Telegram delivery remains disabled.
- The numeric Telegram ID is not shown by default in the profile screen. The user can explicitly copy it for support or account troubleshooting.
