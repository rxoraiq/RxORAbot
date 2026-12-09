/**
 * RxORA Medical Calculation Core — deterministic arithmetic only.
 * This module never selects, recommends, or validates a clinical dose.
 */
export const MEDICAL_ENGINE_VERSION = '3.3.1';

function finitePositive(value, label) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be a finite number greater than zero.`);
  if (value > 1e12) throw new Error(`${label} is outside the supported numeric range.`);
  return value;
}
function optionalPositive(value, label) {
  if (value === undefined || value === null) return null;
  return finitePositive(value, label);
}

export function calculateDose(input) {
  if (!['mg/kg/dose', 'mg/kg/day'].includes(input.basis)) throw new Error('Dose basis must be mg/kg/dose or mg/kg/day.');
  const weight = finitePositive(input.measuredWeightKg, 'Measured weight (kg)');
  const amount = finitePositive(input.prescribedAmountMgKg, 'Prescribed amount (mg/kg)');
  const strength = finitePositive(input.productStrengthMg, 'Product strength (mg)');
  const productVolume = finitePositive(input.productVolumeMl, 'Product volume (mL)');
  const frequency = finitePositive(input.administrationsPerDay, 'Administrations per day');
  if (!Number.isInteger(frequency) || frequency > 24) throw new Error('Administrations per day must be a whole number from 1 to 24.');
  const maxSingle = optionalPositive(input.maximumSingleDoseMg, 'Maximum single dose (mg)');
  const maxDaily = optionalPositive(input.maximumDailyDoseMg, 'Maximum daily dose (mg)');
  const concentrationMgPerMl = strength / productVolume;
  if (!Number.isFinite(concentrationMgPerMl) || concentrationMgPerMl <= 0) throw new Error('The entered product concentration is invalid.');
  const amountMgPerDay = input.basis === 'mg/kg/day' ? weight * amount : weight * amount * frequency;
  const amountMgPerDose = input.basis === 'mg/kg/day' ? amountMgPerDay / frequency : weight * amount;
  const volumeMlPerDose = amountMgPerDose / concentrationMgPerMl;
  for (const [label, value] of [['Daily amount', amountMgPerDay], ['Single-dose amount', amountMgPerDose], ['Single-dose volume', volumeMlPerDose]]) {
    if (!Number.isFinite(value) || value <= 0 || value > 1e12) throw new Error(`${label} is outside the supported numeric range.`);
  }
  const limitStatus = (actual, maximum) => maximum === null ? 'not-entered' : actual > maximum ? 'exceeds-entered-limit' : 'within-entered-limit';
  return {
    measuredWeightKg: weight, prescribedAmountMgKg: amount, basis: input.basis,
    administrationsPerDay: frequency, concentrationMgPerMl, amountMgPerDay,
    amountMgPerDose, volumeMlPerDose,
    singleDoseLimitStatus: limitStatus(amountMgPerDose, maxSingle),
    dailyLimitStatus: limitStatus(amountMgPerDay, maxDaily),
    formula: input.basis === 'mg/kg/dose'
      ? 'mg/dose = kg × mg/kg/dose; mg/day = mg/dose × doses/day; mL/dose = mg/dose ÷ (product mg ÷ product mL)'
      : 'mg/day = kg × mg/kg/day; mg/dose = mg/day ÷ doses/day; mL/dose = mg/dose ÷ (product mg ÷ product mL)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

const UNIT_FACTORS = {
  mcg: { dimension: 'mass', toBase: 0.001 }, mg: { dimension: 'mass', toBase: 1 },
  g: { dimension: 'mass', toBase: 1000 }, kg: { dimension: 'mass', toBase: 1_000_000 },
  uL: { dimension: 'volume', toBase: 0.001 }, mL: { dimension: 'volume', toBase: 1 },
  L: { dimension: 'volume', toBase: 1000 }
};

export function convertMedicalUnit(value, from, to) {
  const amount = finitePositive(value, 'Value');
  const source = UNIT_FACTORS[from]; const target = UNIT_FACTORS[to];
  if (!source || !target || source.dimension !== target.dimension) throw new Error('Units must belong to the same dimension (mass or volume).');
  const converted = amount * source.toBase / target.toBase;
  if (!Number.isFinite(converted) || converted <= 0) throw new Error('Converted value is outside the supported numeric range.');
  return converted;
}

export function calculateInfusionRate(input) {
  const volume = finitePositive(input.volumeMl, 'Volume (mL)');
  const duration = finitePositive(input.duration, 'Duration');
  if (!['hours', 'minutes'].includes(input.durationUnit)) throw new Error('Duration unit must be hours or minutes.');
  const durationMinutes = input.durationUnit === 'hours' ? duration * 60 : duration;
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 1e9) throw new Error('Duration is outside the supported numeric range.');
  const dropFactor = optionalPositive(input.dropFactorGttPerMl, 'Drop factor (gtt/mL)');
  const rateMlPerHour = volume / (durationMinutes / 60);
  if (!Number.isFinite(rateMlPerHour) || rateMlPerHour <= 0 || rateMlPerHour > 1e12) throw new Error('Calculated flow rate is outside the supported numeric range.');
  const dropsPerMinute = dropFactor === null ? null : (volume * dropFactor) / durationMinutes;
  if (dropsPerMinute !== null && (!Number.isFinite(dropsPerMinute) || dropsPerMinute <= 0 || dropsPerMinute > 1e12)) throw new Error('Calculated drop rate is outside the supported numeric range.');
  const dropRateStatus = dropFactor === null ? 'not-calculated'
    : dropsPerMinute < 1 ? 'below-one-drop-per-minute'
    : Number.isInteger(dropsPerMinute) ? 'whole-drop-count' : 'fractional-drop-count';
  return {
    volumeMl: volume, durationMinutes, rateMlPerHour, dropsPerMinute, dropRateStatus,
    formula: dropFactor === null ? 'mL/hour = total volume (mL) ÷ time (hours)' : 'gtt/min = (volume (mL) × drop factor (gtt/mL)) ÷ time (minutes)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

export function calculateMedicationInfusion(input) {
  const amount = finitePositive(input.medicineAmountMg, 'Medicine amount (mg)');
  const volume = finitePositive(input.finalSolutionVolumeMl, 'Final solution volume (mL)');
  const prescribedRate = finitePositive(input.prescribedRateMgPerHour, 'Prescribed rate (mg/hour)');
  const concentrationMgPerMl = amount / volume;
  const pumpRateMlPerHour = prescribedRate / concentrationMgPerMl;
  if (!Number.isFinite(pumpRateMlPerHour) || pumpRateMlPerHour <= 0 || pumpRateMlPerHour > 1e12) throw new Error('Calculated pump rate is outside the supported numeric range.');
  return {
    concentrationMgPerMl, pumpRateMlPerHour,
    formula: 'mL/hour = prescribed mg/hour ÷ concentration (mg/mL)',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'arithmetic-only-not-clinically-verified'
  };
}

export function calculateDilution(input) {
  const stock = finitePositive(input.stockConcentrationMgPerMl, 'Stock concentration (mg/mL)');
  const target = finitePositive(input.targetConcentrationMgPerMl, 'Target concentration (mg/mL)');
  const finalVolume = finitePositive(input.finalVolumeMl, 'Final volume (mL)');
  if (target > stock) throw new Error('Target concentration cannot be higher than the stock concentration for a dilution.');
  const stockVolumeMl = target * finalVolume / stock;
  const diluentVolumeMl = finalVolume - stockVolumeMl;
  if (!Number.isFinite(stockVolumeMl) || stockVolumeMl <= 0 || diluentVolumeMl < 0) throw new Error('The requested dilution values are not mathematically valid.');
  return {
    stockVolumeMl, diluentVolumeMl, finalVolumeMl: finalVolume,
    formula: 'C1 × V1 = C2 × V2; stock volume (V1) = (target concentration × final volume) ÷ stock concentration',
    engineVersion: MEDICAL_ENGINE_VERSION,
    clinicalStatus: 'general-dilution-math-only-not-a-reconstitution-protocol'
  };
}
