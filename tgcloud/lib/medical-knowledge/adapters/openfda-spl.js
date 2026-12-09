/**
 * Normalize a narrow subset of openFDA SPL identity metadata. The adapter
 * deliberately excludes label text and clinical sections from import.
 */
const first = (value) => Array.isArray(value) ? value.find((item) => typeof item === 'string' && item.trim()) ?? null : null;
const strings = (value) => Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()))] : [];

export function normalizeOpenFdaSplResult(result) {
  if (!result || typeof result !== 'object') throw new TypeError('openFDA result must be an object');
  const openfda = result.openfda && typeof result.openfda === 'object' ? result.openfda : {};
  const setId = first(openfda.spl_set_id) || first(result.set_id);
  const genericName = first(openfda.generic_name);
  const brandName = first(openfda.brand_name);
  const displayName = brandName || genericName;
  if (!setId || !displayName) return null;

  return {
    externalId: `FDA-SPL:${setId}`,
    locator: `openFDA drug/label SPL set ID ${setId}`,
    displayName,
    genericName,
    brandNames: strings(openfda.brand_name),
    ingredients: strings(openfda.substance_name),
    manufacturerNames: strings(openfda.manufacturer_name),
    dosageForm: first(openfda.dosage_form),
    productIdentifiers: strings(openfda.package_ndc).map((value) => ({ system: 'NDC', value, jurisdiction: 'US' })),
    routes: strings(openfda.route),
    productTypes: strings(openfda.product_type),
    jurisdiction: 'US',
    sourceKind: 'openfda-spl-identity-metadata',
    labelTextImported: false,
    clinicalStatus: 'unavailable'
  };
}

export function normalizeOpenFdaSplResponse(payload) {
  const results = payload?.results;
  if (!Array.isArray(results)) throw new TypeError('openFDA response.results must be an array');
  const records = results.map(normalizeOpenFdaSplResult).filter(Boolean);
  return { records, received: results.length, normalized: records.length, skipped: results.length - records.length };
}
