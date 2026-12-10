export interface MedicalTrustDomain {
  id: string;
  labelEn: string;
  labelAr: string;
  status: string;
  checked: boolean;
}

export interface MedicalTrustSnapshot {
  registryVersion: string;
  overallStatus: string;
  clinicalChecksEnabled: boolean;
  source: null;
  sourceVersion: null;
  sourceUpdatedAt: null;
  locallyReviewedAt: null;
  jurisdiction: null;
  coverage: string;
  domains: MedicalTrustDomain[];
}

export declare const TRUST_LAYER_VERSION: string;
export declare function getMedicalTrustSnapshot(): MedicalTrustSnapshot;
export declare function resolveClinicalCheckStatus(
  snapshot: MedicalTrustSnapshot | null | undefined,
  domainId: string
): 'unavailable' | 'needs-review' | 'limited-evidence' | 'verified';
