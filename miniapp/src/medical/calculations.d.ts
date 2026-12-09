export type DoseBasis = 'mg/kg/dose' | 'mg/kg/day';
export type LimitStatus = 'not-entered' | 'within-entered-limit' | 'exceeds-entered-limit';
export type MedicalUnit = 'mcg' | 'mg' | 'g' | 'kg' | 'uL' | 'mL' | 'L';
export const MEDICAL_ENGINE_VERSION: string;
export interface DoseCalculationInput {
  measuredWeightKg: number; prescribedAmountMgKg: number; basis: DoseBasis;
  productStrengthMg: number; productVolumeMl: number; administrationsPerDay: number;
  maximumSingleDoseMg?: number | null; maximumDailyDoseMg?: number | null;
}
export interface DoseCalculationResult {
  measuredWeightKg: number; prescribedAmountMgKg: number; basis: DoseBasis; administrationsPerDay: number;
  concentrationMgPerMl: number; amountMgPerDay: number; amountMgPerDose: number; volumeMlPerDose: number;
  singleDoseLimitStatus: LimitStatus; dailyLimitStatus: LimitStatus; formula: string; engineVersion: string;
  clinicalStatus: 'arithmetic-only-not-clinically-verified';
}
export function calculateDose(input: DoseCalculationInput): DoseCalculationResult;
export function convertMedicalUnit(value: number, from: MedicalUnit, to: MedicalUnit): number;
export interface InfusionRateInput { volumeMl: number; duration: number; durationUnit: 'hours' | 'minutes'; dropFactorGttPerMl?: number | null }
export type DropRateStatus = 'not-calculated' | 'below-one-drop-per-minute' | 'whole-drop-count' | 'fractional-drop-count';
export interface InfusionRateResult { volumeMl: number; durationMinutes: number; rateMlPerHour: number; dropsPerMinute: number | null; dropRateStatus: DropRateStatus; formula: string; engineVersion: string; clinicalStatus: 'arithmetic-only-not-clinically-verified' }
export function calculateInfusionRate(input: InfusionRateInput): InfusionRateResult;
export interface MedicationInfusionInput { medicineAmountMg: number; finalSolutionVolumeMl: number; prescribedRateMgPerHour: number }
export interface MedicationInfusionResult { concentrationMgPerMl: number; pumpRateMlPerHour: number; formula: string; engineVersion: string; clinicalStatus: 'arithmetic-only-not-clinically-verified' }
export function calculateMedicationInfusion(input: MedicationInfusionInput): MedicationInfusionResult;
export interface DilutionInput { stockConcentrationMgPerMl: number; targetConcentrationMgPerMl: number; finalVolumeMl: number }
export interface DilutionResult { stockVolumeMl: number; diluentVolumeMl: number; finalVolumeMl: number; formula: string; engineVersion: string; clinicalStatus: 'general-dilution-math-only-not-a-reconstitution-protocol' }
export function calculateDilution(input: DilutionInput): DilutionResult;
