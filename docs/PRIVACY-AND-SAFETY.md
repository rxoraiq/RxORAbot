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
- A reminder service is not an emergency alert or guaranteed dose-delivery system.
- Never imply a drug-interaction check is complete when the appropriate source is not connected.

## Deletion
The current delete endpoint removes RxORA application rows for the Telegram account. It cannot remove Telegram chat history or files retained by Telegram, and it does not cover Cloudflare R2 until that layer is implemented. Production deletion must cover every active store, queue, cache, processor and backup lifecycle.
