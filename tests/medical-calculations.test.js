import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDilution,
  calculateDose,
  calculateInfusionRate,
  calculateMedicationInfusion,
  convertMedicalUnit,
  MEDICAL_ENGINE_VERSION
} from '../miniapp/src/medical/calculations.js';

const baseDoseInput = {
  measuredWeightKg: 10,
  prescribedAmountMgKg: 5,
  basis: 'mg/kg/dose',
  productStrengthMg: 100,
  productVolumeMl: 5,
  administrationsPerDay: 2
};

test('dose engine calculates mg/kg/dose separately from daily total', () => {
  const result = calculateDose({
    measuredWeightKg: 10,
    prescribedAmountMgKg: 5,
    basis: 'mg/kg/dose',
    productStrengthMg: 100,
    productVolumeMl: 5,
    administrationsPerDay: 3
  });
  assert.equal(result.amountMgPerDose, 50);
  assert.equal(result.amountMgPerDay, 150);
  assert.equal(result.concentrationMgPerMl, 20);
  assert.equal(result.volumeMlPerDose, 2.5);
  assert.equal(result.singleDoseLimitStatus, 'not-entered');
  assert.equal(result.dailyLimitStatus, 'not-entered');
  assert.equal(result.engineVersion, MEDICAL_ENGINE_VERSION);
});

test('dose engine calculates mg/kg/day then divides by administrations', () => {
  const result = calculateDose({
    measuredWeightKg: 12,
    prescribedAmountMgKg: 24,
    basis: 'mg/kg/day',
    productStrengthMg: 120,
    productVolumeMl: 6,
    administrationsPerDay: 3,
    maximumSingleDoseMg: 100,
    maximumDailyDoseMg: 300
  });
  assert.equal(result.amountMgPerDay, 288);
  assert.equal(result.amountMgPerDose, 96);
  assert.equal(result.volumeMlPerDose, 4.8);
  assert.equal(result.singleDoseLimitStatus, 'within-entered-limit');
  assert.equal(result.dailyLimitStatus, 'within-entered-limit');
});

test('dose engine flags entered maximum exceeded without capping result', () => {
  const result = calculateDose({
    measuredWeightKg: 20, prescribedAmountMgKg: 10, basis: 'mg/kg/dose',
    productStrengthMg: 200, productVolumeMl: 10, administrationsPerDay: 2,
    maximumSingleDoseMg: 150, maximumDailyDoseMg: 300
  });
  assert.equal(result.amountMgPerDose, 200);
  assert.equal(result.singleDoseLimitStatus, 'exceeds-entered-limit');
  assert.equal(result.dailyLimitStatus, 'exceeds-entered-limit');
});

test('dose engine rejects invalid frequency, weight and maximum inputs', () => {
  assert.throws(() => calculateDose({ ...baseDoseInput, administrationsPerDay: 2.5 }), /whole number/);
  assert.throws(() => calculateDose({ ...baseDoseInput, measuredWeightKg: 0 }), /greater than zero/);
  assert.throws(() => calculateDose({ ...baseDoseInput, maximumDailyDoseMg: -1 }), /greater than zero/);
});

test('unit converter supports mass and volume but rejects cross-dimension conversion', () => {
  assert.equal(convertMedicalUnit(1, 'g', 'mg'), 1000);
  assert.equal(convertMedicalUnit(1, 'L', 'mL'), 1000);
  assert.equal(convertMedicalUnit(250, 'mcg', 'mg'), 0.25);
  assert.throws(() => convertMedicalUnit(1, 'mg', 'mL'), /same dimension/);
});

test('fluid infusion rate calculates mL/hour and optional drops/minute', () => {
  const result = calculateInfusionRate({ volumeMl: 500, duration: 4, durationUnit: 'hours', dropFactorGttPerMl: 15 });
  assert.equal(result.rateMlPerHour, 125);
  assert.equal(result.dropsPerMinute, 31.25);
  assert.equal(result.dropRateStatus, 'fractional-drop-count');
});

test('medication infusion conversion uses an already-prescribed mg/hour rate', () => {
  const result = calculateMedicationInfusion({ medicineAmountMg: 50, finalSolutionVolumeMl: 100, prescribedRateMgPerHour: 5 });
  assert.equal(result.concentrationMgPerMl, 0.5);
  assert.equal(result.pumpRateMlPerHour, 10);
});

test('dilution uses C1V1=C2V2 and rejects target concentration above stock', () => {
  const result = calculateDilution({ stockConcentrationMgPerMl: 100, targetConcentrationMgPerMl: 10, finalVolumeMl: 50 });
  assert.equal(result.stockVolumeMl, 5);
  assert.equal(result.diluentVolumeMl, 45);
  assert.throws(() => calculateDilution({ stockConcentrationMgPerMl: 10, targetConcentrationMgPerMl: 20, finalVolumeMl: 10 }), /cannot be higher/);
});

test('dose engine rejects an unsupported dose basis', () => {
  assert.throws(() => calculateDose({ ...baseDoseInput, basis: 'mg/kg/week' }), /Dose basis/);
});

test('infusion calculator rejects an unsupported duration unit', () => {
  assert.throws(() => calculateInfusionRate({ volumeMl: 100, duration: 2, durationUnit: 'days' }), /Duration unit/);
});

test('fluid infusion identifies a mathematical drop rate below one drop per minute without rounding', () => {
  const result = calculateInfusionRate({ volumeMl: 3, duration: 25, durationUnit: 'hours', dropFactorGttPerMl: 2.5 });
  assert.equal(result.rateMlPerHour, 0.12);
  assert.equal(result.dropsPerMinute, 0.005);
  assert.equal(result.dropRateStatus, 'below-one-drop-per-minute');
});

test('fluid infusion marks exact whole drop counts separately', () => {
  const result = calculateInfusionRate({ volumeMl: 60, duration: 60, durationUnit: 'minutes', dropFactorGttPerMl: 1 });
  assert.equal(result.dropsPerMinute, 1);
  assert.equal(result.dropRateStatus, 'whole-drop-count');
});

test('fluid infusion rejects non-finite derived flow rates', () => {
  assert.throws(() => calculateInfusionRate({ volumeMl: 1e12, duration: 1e-300, durationUnit: 'minutes', dropFactorGttPerMl: 1e12 }), /Calculated flow rate/);
});

test('dose engine requires positive product strength and labeled volume before deriving concentration', () => {
  assert.throws(() => calculateDose({ ...baseDoseInput, productStrengthMg: 0 }), /Product strength/);
  assert.throws(() => calculateDose({ ...baseDoseInput, productVolumeMl: 0 }), /Product volume/);
});

test('calculation functions reject null, arrays, and primitive input containers', () => {
  assert.throws(() => calculateDose(null), /Dose input must be an object/);
  assert.throws(() => calculateDose([]), /Dose input must be an object/);
  assert.throws(() => calculateInfusionRate(null), /Infusion rate input must be an object/);
  assert.throws(() => calculateMedicationInfusion('bad'), /Medication infusion input must be an object/);
  assert.throws(() => calculateDilution([]), /Dilution input must be an object/);
});

test('dose frequency accepts the documented integer boundaries 1 and 24 only', () => {
  assert.equal(calculateDose({ ...baseDoseInput, administrationsPerDay: 1 }).administrationsPerDay, 1);
  assert.equal(calculateDose({ ...baseDoseInput, administrationsPerDay: 24 }).administrationsPerDay, 24);
  for (const frequency of [0, 25, 1.5, NaN, Infinity]) {
    assert.throws(() => calculateDose({ ...baseDoseInput, administrationsPerDay: frequency }));
  }
});

test('dose engine rejects calculated concentration and dose amounts above the numeric ceiling', () => {
  assert.throws(() => calculateDose({
    ...baseDoseInput,
    productStrengthMg: 1e12,
    productVolumeMl: 1e-12
  }), /product concentration/);
  assert.throws(() => calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 1e12
  }), /Daily amount/);
});

test('maximum-dose checks use exact unrounded boundaries and remain independent', () => {
  const exact = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 2,
    maximumSingleDoseMg: 10,
    maximumDailyDoseMg: 20
  });
  assert.equal(exact.amountMgPerDose, 10);
  assert.equal(exact.amountMgPerDay, 20);
  assert.equal(exact.singleDoseLimitStatus, 'within-entered-limit');
  assert.equal(exact.dailyLimitStatus, 'within-entered-limit');

  const onlySingleExceeded = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 2,
    maximumSingleDoseMg: 9.99,
    maximumDailyDoseMg: 20
  });
  assert.equal(onlySingleExceeded.singleDoseLimitStatus, 'exceeds-entered-limit');
  assert.equal(onlySingleExceeded.dailyLimitStatus, 'within-entered-limit');
  assert.equal(onlySingleExceeded.amountMgPerDose, 10); // Never silently capped.

  const onlyDailyExceeded = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 2,
    maximumSingleDoseMg: 10,
    maximumDailyDoseMg: 19.99
  });
  assert.equal(onlyDailyExceeded.singleDoseLimitStatus, 'within-entered-limit');
  assert.equal(onlyDailyExceeded.dailyLimitStatus, 'exceeds-entered-limit');
});

test('invalid maximum values are rejected and missing limits remain explicitly unchecked', () => {
  for (const invalid of [0, -1, NaN, Infinity, -Infinity, 1e12 + 1]) {
    assert.throws(() => calculateDose({ ...baseDoseInput, maximumSingleDoseMg: invalid }));
    assert.throws(() => calculateDose({ ...baseDoseInput, maximumDailyDoseMg: invalid }));
  }
  const missing = calculateDose({ ...baseDoseInput, maximumSingleDoseMg: null, maximumDailyDoseMg: undefined });
  assert.equal(missing.singleDoseLimitStatus, 'not-entered');
  assert.equal(missing.dailyLimitStatus, 'not-entered');
});

test('adult-context arithmetic fixture is not a clinical dosing recommendation', () => {
  const result = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 70,
    prescribedAmountMgKg: 0.1234,
    basis: 'mg/kg/day',
    administrationsPerDay: 2
  });
  assert.equal(result.amountMgPerDay, 70 * 0.1234);
  assert.equal(result.amountMgPerDose, (70 * 0.1234) / 2);
  assert.equal(result.clinicalStatus, 'arithmetic-only-not-clinically-verified');
});

test('pediatric-context arithmetic fixture is not a clinical dosing recommendation', () => {
  const result = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 12,
    prescribedAmountMgKg: 0.1234,
    basis: 'mg/kg/day',
    administrationsPerDay: 2
  });
  assert.equal(result.amountMgPerDay, 12 * 0.1234);
  assert.equal(result.amountMgPerDose, (12 * 0.1234) / 2);
  assert.equal(result.clinicalStatus, 'arithmetic-only-not-clinically-verified');
});

test('neonatal-context arithmetic fixture is not a clinical dosing recommendation', () => {
  const result = calculateDose({
    ...baseDoseInput,
    measuredWeightKg: 3,
    prescribedAmountMgKg: 0.1234,
    basis: 'mg/kg/day',
    administrationsPerDay: 2
  });
  assert.equal(result.amountMgPerDay, 3 * 0.1234);
  assert.equal(result.amountMgPerDose, (3 * 0.1234) / 2);
  assert.equal(result.clinicalStatus, 'arithmetic-only-not-clinically-verified');
});

test('unit conversion covers supported mass and volume pairs in both directions', () => {
  const cases = [
    [1000, 'mcg', 'mg', 1], [1, 'mg', 'mcg', 1000],
    [1, 'kg', 'g', 1000], [1000, 'g', 'kg', 1],
    [1000, 'uL', 'mL', 1], [1, 'mL', 'uL', 1000],
    [1, 'L', 'mL', 1000], [1000, 'mL', 'L', 1]
  ];
  for (const [value, from, to, expected] of cases) {
    assert.equal(convertMedicalUnit(value, from, to), expected, `${value} ${from} -> ${to}`);
  }
});

test('unit conversion rejects malformed units, non-number values, underflow and overflow', () => {
  assert.throws(() => convertMedicalUnit('1', 'mg', 'g'), /finite number/);
  assert.throws(() => convertMedicalUnit(1, 'toString', 'mg'), /same dimension/);
  assert.throws(() => convertMedicalUnit(1, 'mg', 'toString'), /same dimension/);
  assert.throws(() => convertMedicalUnit(Number.MIN_VALUE, 'mg', 'g'), /supported numeric range/);
  assert.throws(() => convertMedicalUnit(1e12, 'kg', 'mcg'), /supported numeric range/);
  assert.equal(convertMedicalUnit(1e12, 'mg', 'mg'), 1e12);
});

test('infusion time expressed in hours and minutes produces the same arithmetic rate', () => {
  const hours = calculateInfusionRate({ volumeMl: 120, duration: 2, durationUnit: 'hours' });
  const minutes = calculateInfusionRate({ volumeMl: 120, duration: 120, durationUnit: 'minutes' });
  assert.equal(hours.rateMlPerHour, 60);
  assert.equal(minutes.rateMlPerHour, 60);
  assert.equal(hours.dropsPerMinute, null);
  assert.equal(hours.dropRateStatus, 'not-calculated');
});

test('infusion calculation rejects invalid drop factors and rates outside numeric bounds', () => {
  for (const dropFactorGttPerMl of [0, -1, NaN, Infinity, 1e12 + 1]) {
    assert.throws(() => calculateInfusionRate({ volumeMl: 100, duration: 60, durationUnit: 'minutes', dropFactorGttPerMl }));
  }
  assert.throws(() => calculateInfusionRate({ volumeMl: 1e12, duration: 1e-6, durationUnit: 'minutes' }), /Calculated flow rate/);
  assert.throws(() => calculateInfusionRate({ volumeMl: 1e12, duration: 1e9, durationUnit: 'minutes', dropFactorGttPerMl: 1e12 }), /Calculated drop rate/);
  assert.throws(() => calculateInfusionRate({ volumeMl: 100, duration: 1e9 + 1, durationUnit: 'minutes' }), /Duration/);
});

test('medication infusion rejects malformed inputs and derived concentration overflow', () => {
  assert.throws(() => calculateMedicationInfusion({ medicineAmountMg: '50', finalSolutionVolumeMl: 100, prescribedRateMgPerHour: 5 }), /Medicine amount/);
  assert.throws(() => calculateMedicationInfusion({ medicineAmountMg: 1e12, finalSolutionVolumeMl: 1e-12, prescribedRateMgPerHour: 5 }), /concentration/);
  assert.throws(() => calculateMedicationInfusion({ medicineAmountMg: 1e-12, finalSolutionVolumeMl: 1e12, prescribedRateMgPerHour: 1e12 }), /pump rate/);
  assert.throws(() => calculateMedicationInfusion({ medicineAmountMg: 50, finalSolutionVolumeMl: 100, prescribedRateMgPerHour: 1e12 + 1 }));
});

test('dilution permits equal stock and target concentrations with zero diluent', () => {
  const result = calculateDilution({ stockConcentrationMgPerMl: 10, targetConcentrationMgPerMl: 10, finalVolumeMl: 20 });
  assert.equal(result.stockVolumeMl, 20);
  assert.equal(result.diluentVolumeMl, 0);
});

test('dilution rejects zero, non-finite, and unsupported numeric inputs', () => {
  const base = { stockConcentrationMgPerMl: 100, targetConcentrationMgPerMl: 10, finalVolumeMl: 50 };
  for (const invalid of [0, -1, NaN, Infinity, 1e12 + 1]) {
    assert.throws(() => calculateDilution({ ...base, stockConcentrationMgPerMl: invalid }));
    assert.throws(() => calculateDilution({ ...base, targetConcentrationMgPerMl: invalid }));
    assert.throws(() => calculateDilution({ ...base, finalVolumeMl: invalid }));
  }
});

test('dose engine preserves unrounded arithmetic for display-layer formatting', () => {
  const result = calculateDose({
    measuredWeightKg: 1,
    prescribedAmountMgKg: 1,
    basis: 'mg/kg/dose',
    productStrengthMg: 3,
    productVolumeMl: 1,
    administrationsPerDay: 1
  });
  assert.equal(result.volumeMlPerDose, 1 / 3);
  assert.notEqual(result.volumeMlPerDose, Number((1 / 3).toFixed(2)));
});
