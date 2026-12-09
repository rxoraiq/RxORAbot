/**
 * PubChem PUG-REST chemical-property adapter.
 *
 * Returns chemical-identity candidates only. PubChem aggregates data from many
 * contributors whose reuse terms may differ. This adapter deliberately does
 * not import synonyms, drug names, labels, clinical facts, or contributor data;
 * it marks provenance/license review as unresolved and is not catalog-importable.
 */
const isText = (value) => typeof value === 'string' && value.trim().length > 0;

function normalizeCompound(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const cid = Number(row.CID);
  if (!Number.isSafeInteger(cid) || cid <= 0) return null;
  const chemicalIdentifiers = {};
  for (const key of ['IUPACName', 'MolecularFormula', 'MolecularWeight', 'InChIKey']) {
    const value = row[key];
    if ((typeof value === 'string' && value.trim()) || (typeof value === 'number' && Number.isFinite(value))) {
      chemicalIdentifiers[key] = String(value).trim();
    }
  }
  if (Object.keys(chemicalIdentifiers).length === 0) return null;
  return {
    sourceId: 'PUBCHEM-PUG-REST',
    externalId: `PUBCHEM-CID:${cid}`,
    pubchemCid: cid,
    locator: `PubChem Compound CID ${cid}`,
    sourceUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
    chemicalIdentifiers,
    jurisdiction: 'GLOBAL',
    sourceKind: 'pubchem-chemical-property-candidate',
    candidateOnly: true,
    catalogImportAllowed: false,
    identityReviewStatus: 'pending-contributor-provenance-review',
    contributorProvenanceRequired: true,
    reuseStatus: 'per-record-contributor-license-review-required',
    clinicalStatus: 'unavailable',
    clinicalFactsImported: false
  };
}

export function normalizePubChemCompoundResult(row) {
  return normalizeCompound(row);
}

export function normalizePubChemPropertyResponse(payload) {
  const properties = payload?.PropertyTable?.Properties;
  if (!Array.isArray(properties)) throw new TypeError('PubChem response must contain PropertyTable.Properties[]');
  const records = properties.map(normalizeCompound).filter(Boolean);
  const seen = new Set();
  const unique = records.filter((record) => {
    if (seen.has(record.externalId)) return false;
    seen.add(record.externalId);
    return true;
  });
  return {
    records: unique,
    received: properties.length,
    normalized: unique.length,
    skipped: properties.length - unique.length,
    contentImported: false,
    catalogImportAllowed: false,
    approvedForClinicalUse: false
  };
}
