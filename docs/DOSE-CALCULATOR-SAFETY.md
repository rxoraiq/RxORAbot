# RxORA V2.3 — Dose calculator scope and safety specification

## Purpose and status
The current calculator is an arithmetic conversion tool for values copied from an existing prescription written by a qualified prescriber. It is not a prescribing engine, medication recommendation system, pediatric dosing reference, diagnosis tool, or clinical decision-support system. The implementation is intentionally blank until the user supplies the prescription's values.

## Required inputs
- Actual measured patient weight in kilograms. No age-based or estimated weight is generated.
- The prescribed amount, explicitly identified as either `mg/kg/dose` or `mg/kg/day`.
- Product strength in milligrams and the exact labeled volume in millilitres (for example, strength per bottle label). Neither field has a default.
- Number of administrations per day, as an integer from 1 to 24.
- Route label (oral, IV or IM) for context only. Route does not modify the calculation.
- Optional maximum single-dose and maximum daily amounts, but only when those limits are copied from a verified prescription or reference. If omitted, the respective safety check is reported as not checked.

## Arithmetic
For **mg/kg/dose**:

- `mg per dose = measured weight (kg) × prescribed mg/kg/dose`
- `concentration (mg/mL) = product strength (mg) ÷ labeled volume (mL)`
- `mL per dose = mg per dose ÷ concentration (mg/mL)`
- `mg per day = mg per dose × administrations per day`

For **mg/kg/day**:

- `mg per day = measured weight (kg) × prescribed mg/kg/day`
- `mg per dose = mg per day ÷ administrations per day`
- `mL per dose = mg per dose ÷ concentration (mg/mL)`

The calculator displays the arithmetic result to two decimal places. That display formatting is not a clinical rounding instruction. It does not convert to drops, choose a syringe size, recommend an administration device, infer an infusion rate, or provide a reconstitution protocol.

## Validation and guardrails
- All required numeric inputs must be finite and greater than zero.
- Frequency must be an integer from 1 through 24.
- A provided maximum must be finite and greater than zero; otherwise results are withheld.
- If a calculated amount exceeds a user-entered maximum, the interface displays a stop-and-verify warning. It does not silently cap the dose.
- If no maximum is entered, the interface explicitly says that maximum-dose safety was not checked.
- The formula and route are displayed so the user can review the entered assumptions.

## Phase 3.4 numerical validation notes
- The calculation module rejects numeric inputs and derived outputs outside its engineering range (`0 < value <= 1e12`). This is a software range guard, not a clinically acceptable weight, concentration, dose, volume or rate range.
- Infusion duration is additionally bounded to `1e9` minutes to reject unsupported numeric input. This is not an administration-duration recommendation.
- Maximum-dose checks compare unrounded arithmetic values with the maximum values entered by the user. An exact match is reported as within the entered limit; a value above it is flagged. This comparison does not verify whether the entered maximum is medically correct.
- Mass and volume conversions are supported only within their respective dimensions. A conversion that underflows to zero or exceeds the supported numeric range is rejected.
- Adult-context, pediatric-context and neonatal-context automated cases are synthetic arithmetic fixtures only. They do not define population weight bands, age limits, minimum doses, maximum doses or dosing recommendations.

## Patient context fields
The interface allows the user to record age group (newborn, infant, child, adolescent, adult or older adult), age and units, pregnancy, breastfeeding, kidney disease, liver disease, diabetes, hypertension, cardiac/rhythm condition, asthma, epilepsy/seizure disorder, immunocompromised status, known drug allergy and another relevant condition. These are contextual flags only. They are not yet evaluated against a validated medication database and must not be presented as a completed safety screen.

## Not connected in this release
- Drug-specific dose recommendations, dose ranges or prefilled medicine tables.
- Drug–drug interaction results, contraindication screening, age restrictions or therapeutic alternatives.
- Pregnancy/lactation safety classification, renal/hepatic dose adjustment or condition-specific rules.
- Regional drug prices, pharmacy stock or availability.
- OCR extraction, secure prescription upload, cloud document storage or reminder delivery.
- AI clinical answers or patient-specific medical advice.

The relevant interface areas are visible as planned modules but must clearly state that they are unavailable until verified providers and clinical review are connected. They must not invent sample results.

## Requirements before clinical data is enabled
Every medication rule must include generic and brand identifiers; strength and formulation; route; population and age/weight band; dose unit and basis; frequency; duration where relevant; maximum single and daily limits; renal/hepatic adjustments; pregnancy/lactation information; contraindications; interactions; jurisdiction; authoritative citation; source publication/update date; local clinical review date; reviewer identity and role; data version; and rollback/disable mechanism.

A rule must not go live without independent clinical review, test vectors covering boundaries and units, a traceable change log and a rapid kill switch. A negative interaction result must state the source coverage and must never imply that every interaction has been ruled out. A pharmacist/physician and legal/regulatory review are required before presenting this as a clinical decision-support service.
