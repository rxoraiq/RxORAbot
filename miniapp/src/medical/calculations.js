/**
 * RxORA Medical Calculation Core — deterministic arithmetic only.
 * This module never selects, recommends, or validates a clinical dose.
 */
export const MEDICAL_ENGINE_VERSION = '3.4.0';

// Engineering guardrails only. These are not clinical minimums, maximums,
// weight bands, dose limits, or infusion-rate recommendations.
const MAX_SUPPORTED_NUMERIC_VALUE = 1e12;
const MAX_SUPPORTED_DURATION_MINUTES = 1e9;

function requireInput(input, label) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error(`${label} input must be an object.`);
  }
  return input;
}

function finitePositive(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite number greater than zero.`);
  }
  if (value > MAX_SUPPORTED_NUMERIC_VALUE) {
    throw new Error(`${label} is outside the supported numeric range.`);
  }
  return value;
}

function derivedPositive(value, label) {
  if (!Number.isFinite(value) || value <= 0 || value > MAX_SUPPORTED_NUMERIC_VALUE) {
    throw new Error(`${label} is outside the supported numeric range.`);
  }
  return value;
}

function optionalPositive(value, label) {
  if (value === undefined || value === null) return null;
  return finitePositive(value, label);
}

export function calculateDose(input) {
  const data = requireInput(input, 'Dose');
  if (!['mg/kg/dose', 'mg/kg/day'].includes(data.basis)) {
    throw new Error('Dose basis must be mg/kg/dose or mg/kg/day.');
  }

  const weight = finitePositive(data.measuredWeightKg, 'Measured weight (kg)');
  const amount = finitePositive(data.prescribedAmountMgKg, 'Prescribed amount (mg/kg)');
  const strength = finitePositive(data.productStrengthMg, 'Product strength (mg)');
  const productVolume = finitePositive(data.productVolumeMl, 'Product volume (mL)');
  const frequency = finitePositive(data.administrationsPerDay, 'Administrations per day');
  if (!Number.isInteger(frequency) || frequency > 24) {
    throw new Error('Administrations per day must be a whole number from 1 to 24.');
  }

  const maxSingle = optionalPositive(data.maximumSingleDoseMg, 'Maximum single dose (mg)');
  const maxDaily = optionalPositive(data.maximumDailyDoseMg, 'Maximum daily dose (mg)');
  const concentrationMgPerMl = derivedPositive(strength / productVolume, 'The entered product concentration');
  const amountMgPerDay = data.basis === 'mg/kg/day' ? weight * amount : weight * amount * frequency;
  const amountMgPerDose = data.basis === 'mg/kg/day' ? amountMgPerDay / frequency : weight * amount;
  const volumeMlPerDose = amountMgPerDose / concentrationMgPerMl;

  derivedPositive(amountMgPerDay, 'Daily amount');
  derivedPositive(amountMgPerDose, 'Single-dose amount');
  derivedPositive(volumeMlPerDose, 'Single-dose volume');

  // Compare unrounded arithmetic values. Entered limits are user-supplied
  // reference values, not independently verified clinical maximums.
  const limitStatus = (actual, maximum) => maximum === null
    ? 'not-entered'
    : actual > maximum
      ? 'exceeds-entered-limit'
      : 'within-entered-limit';

  return {
    measuredWeightKg: weight,
    prescribedAmountMgKg: amount,
    basis: data.basis,
    administrationsPerDay: frequency,
    concentrationMgPerMl,
    amountMgPerDay,
    amountMgPerDose,
    volumeMlPerDose,
    singleDoseLimitStatus: limitStatus(amountMgPerDose, maxSingle),
    dailyLimitStatus: limitStatus(amountMgPerDay, maxDaily),
    formula: data.basis === 'mg/kg/dose'
      ? 'mg/dose = kg × mg/kg/dose; mg/day = mg/dose × doses/day; mL/dose = mg/dose ÷ (product mg ÷ product mL)'
      : 'mg/day = kg × mg/kg/day; mg/dose = mg/day ÷ doses/day; mL/dose = mg/dose ÷ (product mg ÷ product mL)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

const UNIT_FACTORS = {
  mcg: { dimension: 'mass', toBase: 0.001 },
  mg: { dimension: 'mass', toBase: 1 },
  g: { dimension: 'mass', toBase: 1000 },
  kg: { dimension: 'mass', toBase: 1_000_000 },
  uL: { dimension: 'volume', toBase: 0.001 },
  mL: { dimension: 'volume', toBase: 1 },
  L: { dimension: 'volume', toBase: 1000 }
};

export function convertMedicalUnit(value, from, to) {
  const amount = finitePositive(value, 'Value');
  const source = Object.prototype.hasOwnProperty.call(UNIT_FACTORS, from) ? UNIT_FACTORS[from] : null;
  const target = Object.prototype.hasOwnProperty.call(UNIT_FACTORS, to) ? UNIT_FACTORS[to] : null;
  if (!source || !target || source.dimension !== target.dimension) {
    throw new Error('Units must belong to the same dimension (mass or volume).');
  }
  const converted = amount * source.toBase / target.toBase;
  if (!Number.isFinite(converted) || converted <= 0 || converted > MAX_SUPPORTED_NUMERIC_VALUE) {
    throw new Error('Converted value is outside the supported numeric range.');
  }
  return converted;
}

export function calculateInfusionRate(input) {
  const data = requireInput(input, 'Infusion rate');
  const volume = finitePositive(data.volumeMl, 'Volume (mL)');
  const duration = finitePositive(data.duration, 'Duration');
  if (!['hours', 'minutes'].includes(data.durationUnit)) {
    throw new Error('Duration unit must be hours or minutes.');
  }

  const durationMinutes = data.durationUnit === 'hours' ? duration * 60 : duration;
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > MAX_SUPPORTED_DURATION_MINUTES) {
    throw new Error('Duration is outside the supported numeric range.');
  }

  const dropFactor = optionalPositive(data.dropFactorGttPerMl, 'Drop factor (gtt/mL)');
  const rateMlPerHour = derivedPositive(volume / (durationMinutes / 60), 'Calculated flow rate');
  const dropsPerMinute = dropFactor === null
    ? null
    : derivedPositive((volume * dropFactor) / durationMinutes, 'Calculated drop rate');
  const dropRateStatus = dropFactor === null
    ? 'not-calculated'
    : dropsPerMinute < 1
      ? 'below-one-drop-per-minute'
      : Number.isInteger(dropsPerMinute)
        ? 'whole-drop-count'
        : 'fractional-drop-count';

  return {
    volumeMl: volume,
    durationMinutes,
    rateMlPerHour,
    dropsPerMinute,
    dropRateStatus,
    formula: dropFactor === null
      ? 'mL/hour = total volume (mL) ÷ time (hours)'
      : 'gtt/min = (volume (mL) × drop factor (gtt/mL)) ÷ time (minutes)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

export function calculateMedicationInfusion(input) {
  const data = requireInput(input, 'Medication infusion');
  const amount = finitePositive(data.medicineAmountMg, 'Medicine amount (mg)');
  const volume = finitePositive(data.finalSolutionVolumeMl, 'Final solution volume (mL)');
  const prescribedRate = finitePositive(data.prescribedRateMgPerHour, 'Prescribed rate (mg/hour)');
  const concentrationMgPerMl = derivedPositive(amount / volume, 'Calculated medication concentration');
  const pumpRateMlPerHour = derivedPositive(prescribedRate / concentrationMgPerMl, 'Calculated pump rate');

  return {
    concentrationMgPerMl,
    pumpRateMlPerHour,
    formula: 'mL/hour = prescribed mg/hour ÷ concentration (mg/mL)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

export function calculateDilution(input) {
  const data = requireInput(input, 'Dilution');
  const stock = finitePositive(data.stockConcentrationMgPerMl, 'Stock concentration (mg/mL)');
  const target = finitePositive(data.targetConcentrationMgPerMl, 'Target concentration (mg/mL)');
  const finalVolume = finitePositive(data.finalVolumeMl, 'Final volume (mL)');
  if (target > stock) {
    throw new Error('Target concentration cannot be higher than the stock concentration for a dilution.');
  }

  const stockVolumeMl = derivedPositive(target * finalVolume / stock, 'Calculated stock volume');
  const diluentVolumeMl = finalVolume - stockVolumeMl;
  if (!Number.isFinite(diluentVolumeMl) || diluentVolumeMl < 0 || diluentVolumeMl > MAX_SUPPORTED_NUMERIC_VALUE) {
    throw new Error('The requested dilution values are not mathematically valid.');
  }

  return {
    stockVolumeMl,
    diluentVolumeMl,
    finalVolumeMl: finalVolume,
    formula: 'C1 × V1 = C2 × V2; stock volume (V1) = (target concentration × final volume) ÷ stock concentration',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'general-dilution-math-only-not-a-reconstitution-protocol'
  };
}
