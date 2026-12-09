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
  const base = { measuredWeightKg: 10, prescribedAmountMgKg: 5, basis: 'mg/kg/dose', productStrengthMg: 100, productVolumeMl: 5, administrationsPerDay: 2 };
  assert.throws(() => calculateDose({ ...base, administrationsPerDay: 2.5 }), /whole number/);
  assert.throws(() => calculateDose({ ...base, measuredWeightKg: 0 }), /greater than zero/);
  assert.throws(() => calculateDose({ ...base, maximumDailyDoseMg: -1 }), /greater than zero/);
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
  assert.throws(() => calculateDose({ measuredWeightKg: 10, prescribedAmountMgKg: 5, basis: 'mg/kg/week', productStrengthMg: 100, productVolumeMl: 5, administrationsPerDay: 2 }), /Dose basis/);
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
  const base = { measuredWeightKg: 10, prescribedAmountMgKg: 5, basis: 'mg/kg/dose', productStrengthMg: 100, productVolumeMl: 5, administrationsPerDay: 2 };
  assert.throws(() => calculateDose({ ...base, productStrengthMg: 0 }), /Product strength/);
  assert.throws(() => calculateDose({ ...base, productVolumeMl: 0 }), /Product volume/);
});
