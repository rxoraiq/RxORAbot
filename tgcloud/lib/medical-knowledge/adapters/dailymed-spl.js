/**
 * DailyMed v2 SPL metadata adapter.
 *
 * Only indexes the public API's minimal label metadata (SET ID, version,
 * published date and title). It never downloads or stores SPL label text,
 * dosage instructions, clinical sections, or manufacturer package content.
 * Records are US-only, candidate-only, and blocked from commercial ingestion
 * until the relevant content/reuse terms have been reviewed.
 */
const isText = (value) => typeof value === 'string' && value.trim().length > 0;

function asVersion(value) {
  if (Number.isInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value) > 0) return String(Number(value));
  return null;
}

function normalizeObjectRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const setId = isText(row.setid) ? row.setid.trim().toLowerCase() : (isText(row.SETID) ? row.SETID.trim().toLowerCase() : null);
  const title = isText(row.title) ? row.title.trim() : (isText(row.TITLE) ? row.TITLE.trim() : null);
  const splVersion = asVersion(row.spl_version ?? row.SPL_VERSION);
  const publishedDate = isText(row.published_date) ? row.published_date.trim() : (isText(row.PUBLISHED_DATE) ? row.PUBLISHED_DATE.trim() : null);
  if (!setId || !title || !splVersion || !/^[0-9a-f-]{36}$/.test(setId)) return null;
  return {
    sourceId: 'NLM-DAILYMED-SPL-API',
    externalId: `DAILYMED-SPL:${setId}:${splVersion}`,
    setId,
    splVersion,
    title,
    publishedDate,
    locator: `DailyMed SPL SET ID ${setId}, version ${splVersion}`,
    sourceUrl: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(setId)}`,
    jurisdiction: 'US',
    sourceKind: 'dailymed-spl-label-metadata',
    candidateOnly: true,
    marketMatchStatus: 'foreign-reference-only',
    labelStatus: 'unknown-until-status-header-is-checked',
    labelTextImported: false,
    clinicalFactsImported: false,
    clinicalStatus: 'unavailable',
    reuseStatus: 'terms-review-required'
  };
}

function normalizeLegacyTable(payload) {
  if (!Array.isArray(payload?.COLUMNS) || !Array.isArray(payload?.DATA)) return null;
  const columns = payload.COLUMNS.map((column) => String(column).toUpperCase());
  return payload.DATA.map((values) => {
    if (!Array.isArray(values)) return null;
    const row = Object.fromEntries(columns.map((column, index) => [column, values[index]]));
    return normalizeObjectRow(row);
  }).filter(Boolean);
}

export function normalizeDailyMedSplResult(row) {
  return normalizeObjectRow(row);
}

export function normalizeDailyMedSplResponse(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('DailyMed response must be an object');
  }
  let records;
  if (Array.isArray(payload.data)) records = payload.data.map(normalizeObjectRow).filter(Boolean);
  else {
    const legacy = normalizeLegacyTable(payload);
    if (!legacy) throw new TypeError('DailyMed response must contain data[] or COLUMNS/DATA');
    records = legacy;
  }
  const seen = new Set();
  const unique = records.filter((record) => {
    if (seen.has(record.externalId)) return false;
    seen.add(record.externalId);
    return true;
  });
  return {
    records: unique,
    received: Array.isArray(payload.data) ? payload.data.length : (Array.isArray(payload.DATA) ? payload.DATA.length : 0),
    normalized: unique.length,
    skipped: (Array.isArray(payload.data) ? payload.data.length : (Array.isArray(payload.DATA) ? payload.DATA.length : 0)) - unique.length,
    databasePublishedDate: isText(payload.metadata?.db_published_date) ? payload.metadata.db_published_date : null,
    pagination: {
      currentPage: payload.metadata?.current_page ?? null,
      totalPages: payload.metadata?.total_pages ?? null,
      nextPageUrl: isText(payload.metadata?.next_page_url) && payload.metadata.next_page_url !== 'null' ? payload.metadata.next_page_url : null
    },
    contentImported: false,
    approvedForClinicalUse: false
  };
}
