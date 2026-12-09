/**
 * Parser for the NLM RxNorm Current Prescribable Content (CPC) RRF subset.
 *
 * Permitted scope in RxORA:
 * - terminology identity, normalized names and RxCUIs
 * - raw relationship edges for identity linking
 * - US NDC / UNII identifiers as US-only reference identifiers
 *
 * This adapter deliberately does NOT produce doses, indications, interactions,
 * contraindications, or clinical recommendations. CPC is US-market focused and
 * must never be treated as evidence of Iraqi registration or availability.
 */
const ALLOWED_SAB = new Set(['RXNORM', 'MTHSPL']);
const ALLOWED_TTY = new Set([
  'IN', 'PIN', 'MIN', 'SCD', 'SBD', 'SCDG', 'SBDG', 'SCDF', 'SBDF',
  'SCDC', 'SBDC', 'GPCK', 'BPCK', 'BN', 'DF', 'DFG', 'PSN', 'SY', 'ET', 'TMSY'
]);
const ALLOWED_IDENTIFIER_ATTRIBUTES = new Set(['NDC', 'UNII']);
// NLM documents these as identity/UI attributes for CPC drug application interfaces.
// They describe display metadata, not clinical directions or prescribing rules.
const ALLOWED_IDENTITY_ATTRIBUTES = new Set(['RXN_AVAILABLE_STRENGTH', 'RXTERM_FORM']);

function splitRrfRow(line) {
  if (typeof line !== 'string' || !line.trim()) return [];
  const fields = line.replace(/\r?\n$/, '').split('|');
  if (fields.at(-1) === '') fields.pop();
  return fields;
}

export function parseRxNormConsoRow(line) {
  const fields = splitRrfRow(line);
  if (fields.length < 17) return null;

  const rxcui = fields[0];
  const lat = fields[1];
  const termStatus = fields[2];
  const isPreferred = fields[6];
  const sab = fields[11];
  const tty = fields[12];
  const code = fields[13];
  const str = fields[14];
  const suppress = fields[16];

  if (!rxcui || lat !== 'ENG' || !ALLOWED_SAB.has(sab) || !ALLOWED_TTY.has(tty) || suppress !== 'N') return null;
  if (!str?.trim()) return null;

  return {
    externalId: `RXCUI:${rxcui}`,
    locator: `RXNCONSO.RRF|RXCUI=${rxcui}|TTY=${tty}|CODE=${code || 'none'}`,
    terminologyId: rxcui,
    terminologyCode: code || null,
    displayName: str.trim(),
    language: lat,
    termStatus: termStatus || null,
    preferred: isPreferred === 'Y',
    termType: tty,
    sourceVocabulary: sab,
    jurisdiction: 'US',
    sourceKind: 'rxnorm-current-prescribable-identity'
  };
}

function getOrCreateConcept(concepts, row) {
  let current = concepts.get(row.externalId);
  if (!current) {
    current = {
      externalId: row.externalId,
      locator: row.locator,
      displayName: row.displayName,
      synonyms: [],
      terminologyId: row.terminologyId,
      terminologyCode: row.terminologyCode,
      termTypes: [],
      sourceVocabularies: [],
      rxNormRelationships: [],
      productIdentifiers: [],
      identityAttributes: [],
      jurisdiction: 'US',
      sourceKind: row.sourceKind
    };
    concepts.set(row.externalId, current);
  }
  return current;
}

export function parseRxNormConsoLines(lines) {
  if (!Array.isArray(lines)) throw new TypeError('lines must be an array');
  const concepts = new Map();
  let skipped = 0;

  for (const line of lines) {
    const row = parseRxNormConsoRow(line);
    if (!row) {
      skipped += 1;
      continue;
    }
    const current = getOrCreateConcept(concepts, row);
    if (!current.synonyms.includes(row.displayName)) current.synonyms.push(row.displayName);
    if (!current.termTypes.includes(row.termType)) current.termTypes.push(row.termType);
    if (!current.sourceVocabularies.includes(row.sourceVocabulary)) current.sourceVocabularies.push(row.sourceVocabulary);
    if (row.preferred) current.displayName = row.displayName;
  }

  return { records: [...concepts.values()], parsedConcepts: concepts.size, skippedRows: skipped };
}

/**
 * RXNREL may identify endpoints by RXCUI (CUI) or RXAUI (AUI). In CPC, many
 * relationship rows are atom-to-atom and therefore legitimately have blank
 * RXCUI1/RXCUI2 columns. Build an AUI -> RXCUI index from RXNCONSO before
 * parsing relationships; never infer a concept when the AUI mapping is absent
 * or ambiguous.
 */
function buildAuiToRxcuiIndex(consoLines) {
  const index = new Map();
  let eligibleRows = 0;
  let skippedRows = 0;
  let ambiguousAuis = 0;

  for (const line of consoLines) {
    const fields = splitRrfRow(line);
    if (fields.length !== 18) {
      skippedRows += 1;
      continue;
    }
    const rxcui = fields[0];
    const rxaui = fields[7];
    const sab = fields[11];
    const suppress = fields[16];
    if (!rxcui || !rxaui || !ALLOWED_SAB.has(sab) || suppress !== 'N') {
      skippedRows += 1;
      continue;
    }
    eligibleRows += 1;
    if (!index.has(rxaui)) index.set(rxaui, new Set());
    index.get(rxaui).add(rxcui);
  }

  for (const values of index.values()) {
    if (values.size > 1) ambiguousAuis += 1;
  }

  return { index, eligibleRows, skippedRows, ambiguousAuis };
}

function resolveRxnrelEndpoint(rawRxcui, rxaui, sourceType, auiIndex) {
  if (rawRxcui) return { rxcui: rawRxcui, resolution: 'direct-rxcui', ambiguous: false };
  if (sourceType !== 'AUI' || !rxaui) return { rxcui: null, resolution: 'unresolved', ambiguous: false };
  const matches = auiIndex.get(rxaui);
  if (!matches?.size) return { rxcui: null, resolution: 'unresolved-aui', ambiguous: false };
  if (matches.size !== 1) return { rxcui: null, resolution: 'ambiguous-aui', ambiguous: true };
  return { rxcui: [...matches][0], resolution: 'resolved-via-aui', ambiguous: false };
}

/**
 * Parse the three RRF files included in RxNorm CPC. Relationship semantics are
 * preserved as source-coded edges rather than guessed or converted into clinical facts.
 */
export function parseRxNormReleaseFiles({ consoLines, relLines = [], satLines = [] } = {}) {
  if (!Array.isArray(consoLines) || !Array.isArray(relLines) || !Array.isArray(satLines)) {
    throw new TypeError('consoLines, relLines and satLines must be arrays');
  }

  const parsed = parseRxNormConsoLines(consoLines);
  const concepts = new Map(parsed.records.map((record) => [record.externalId, record]));
  const auiIndexResult = buildAuiToRxcuiIndex(consoLines);
  const auiToRxcui = auiIndexResult.index;
  let relationshipRows = 0;
  let skippedRelationshipRows = 0;
  let identifierRows = 0;
  let skippedAttributeRows = 0;
  let identityAttributeRows = 0;
  const relationshipDiagnostics = {
    totalRows: 0,
    malformedRows: 0,
    suppressedRows: 0,
    disallowedVocabularyRows: 0,
    noKnownEndpointRows: 0,
    unresolvedEndpointRows: 0,
    ambiguousAuiEndpointRows: 0,
    directRxcuiEndpointRows: 0,
    auiResolvedEndpointRows: 0,
    retainedRows: 0,
    cpcFlaggedRows: 0,
    blankSuppressCpcRows: 0,
    missingCpcFlagRows: 0,
    invalidSuppressValueRows: 0,
    vocabularyCounts: {},
    relationCounts: {},
    endpointTypeCounts: {}
  };
  const attributeDiagnostics = {
    totalRows: 0,
    malformedRows: 0,
    suppressedRows: 0,
    disallowedVocabularyRows: 0,
    unrecognizedAttributeRows: 0
  };

  // RXNREL has 16 columns after removing the final RRF delimiter. Importantly,
  // RXCUI1/RXCUI2 may be blank when STYPE1/STYPE2 are AUI: those are valid
  // atom-to-atom relations. Resolve them through RXNCONSO.RXAUI (column 8),
  // while preserving the original AUI endpoints and NLM relationship direction.
  for (const line of relLines) {
    if (!line?.trim()) continue;
    relationshipDiagnostics.totalRows += 1;
    const fields = splitRrfRow(line);
    if (fields.length !== 16) {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.malformedRows += 1;
      continue;
    }

    const rawRxcui1 = fields[0] || null;
    const rxaui1 = fields[1] || null;
    const stype1 = fields[2] || null;
    const relationship = fields[3] || null;
    const rawRxcui2 = fields[4] || null;
    const rxaui2 = fields[5] || null;
    const stype2 = fields[6] || null;
    const relationshipAttribute = fields[7] || null;
    const relationshipId = fields[8] || null;
    const sourceRelationshipId = fields[9] || null;
    const sab = fields[10] || '';
    const directionality = fields[12] || null;
    const relationshipGroup = fields[13] || null;
    const suppress = fields[14] || '';
    const contentViewFlag = fields[15] || null;
    if (contentViewFlag === '4096') relationshipDiagnostics.cpcFlaggedRows += 1;

    relationshipDiagnostics.vocabularyCounts[sab || '(blank)'] =
      (relationshipDiagnostics.vocabularyCounts[sab || '(blank)'] || 0) + 1;
    const relKey = relationshipAttribute || relationship || '(unlabelled)';
    relationshipDiagnostics.relationCounts[relKey] =
      (relationshipDiagnostics.relationCounts[relKey] || 0) + 1;
    for (const endpointType of [stype1 || '(blank)', stype2 || '(blank)']) {
      relationshipDiagnostics.endpointTypeCounts[endpointType] =
        (relationshipDiagnostics.endpointTypeCounts[endpointType] || 0) + 1;
    }

    if (!relationship || !sab) {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.malformedRows += 1;
      continue;
    }
    // NLM's CPC subset excludes obsolete/suppressed content and flags its
    // included RXNREL rows with CVF=4096. In this subset the RXNREL SUPPRESS
    // column is legitimately blank; accept blank or N only when the CPC flag
    // is present. Never treat CVF=4096 itself as a SUPPRESS value.
    if (contentViewFlag !== '4096') {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.missingCpcFlagRows += 1;
      continue;
    }
    if (suppress === '') {
      relationshipDiagnostics.blankSuppressCpcRows += 1;
    } else if (suppress !== 'N') {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.suppressedRows += 1;
      relationshipDiagnostics.invalidSuppressValueRows += 1;
      continue;
    }
    if (!ALLOWED_SAB.has(sab)) {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.disallowedVocabularyRows += 1;
      continue;
    }

    const endpoint1 = resolveRxnrelEndpoint(rawRxcui1, rxaui1, stype1, auiToRxcui);
    const endpoint2 = resolveRxnrelEndpoint(rawRxcui2, rxaui2, stype2, auiToRxcui);
    if (endpoint1.resolution === 'direct-rxcui') relationshipDiagnostics.directRxcuiEndpointRows += 1;
    if (endpoint2.resolution === 'direct-rxcui') relationshipDiagnostics.directRxcuiEndpointRows += 1;
    if (endpoint1.resolution === 'resolved-via-aui') relationshipDiagnostics.auiResolvedEndpointRows += 1;
    if (endpoint2.resolution === 'resolved-via-aui') relationshipDiagnostics.auiResolvedEndpointRows += 1;
    if (endpoint1.ambiguous || endpoint2.ambiguous) relationshipDiagnostics.ambiguousAuiEndpointRows += 1;
    if (!endpoint1.rxcui || !endpoint2.rxcui) relationshipDiagnostics.unresolvedEndpointRows += 1;

    const rxcui1 = endpoint1.rxcui;
    const rxcui2 = endpoint2.rxcui;
    const concept1 = rxcui1 ? concepts.get(`RXCUI:${rxcui1}`) : null;
    const concept2 = rxcui2 ? concepts.get(`RXCUI:${rxcui2}`) : null;
    if (!concept1 && !concept2) {
      skippedRelationshipRows += 1;
      relationshipDiagnostics.noKnownEndpointRows += 1;
      continue;
    }

    const baseEdge = {
      relationship,
      relationshipAttribute,
      relationshipId,
      sourceRelationshipId,
      sourceVocabulary: sab,
      direction: 'RXCUI2_TO_RXCUI1',
      rxCui1: rxcui1,
      rxCui2: rxcui2,
      sourceRxCui1: rawRxcui1,
      sourceRxCui2: rawRxcui2,
      rxAui1: rxaui1,
      rxAui2: rxaui2,
      endpointResolution1: endpoint1.resolution,
      endpointResolution2: endpoint2.resolution,
      sourceType1: stype1,
      sourceType2: stype2,
      sourceDirectionality: directionality,
      relationshipGroup,
      contentViewFlag
    };

    if (concept1) {
      concept1.rxNormRelationships.push({
        ...baseEdge,
        attachedAt: 'RXCUI1',
        relatedRxCui: rxcui2,
        relatedRxAui: rxaui2,
        targetRxCui: rxcui2
      });
    }
    if (concept2 && concept2 !== concept1) {
      concept2.rxNormRelationships.push({
        ...baseEdge,
        attachedAt: 'RXCUI2',
        relatedRxCui: rxcui1,
        relatedRxAui: rxaui1,
        targetRxCui: rxcui1
      });
    }

    relationshipRows += 1;
    relationshipDiagnostics.retainedRows += 1;
  }

  // RXNSAT has 13 columns. Keep NDC/UNII as explicitly US-only identifiers,
  // plus the two NLM-documented CPC identity/UI attributes. Do not treat any
  // of these attributes as dosage guidance or clinical evidence.
  for (const line of satLines) {
    if (!line?.trim()) continue;
    attributeDiagnostics.totalRows += 1;
    const fields = splitRrfRow(line);
    if (fields.length < 13) {
      skippedAttributeRows += 1;
      attributeDiagnostics.malformedRows += 1;
      continue;
    }

    const rxcui = fields[0];
    const rxaui = fields[3] || null;
    const stype = fields[4] || null;
    const attributeName = fields[8] || '';
    const sab = fields[9] || '';
    const attributeValue = fields[10] || '';
    const suppress = fields[11] || '';
    const contentViewFlag = fields[12] || null;

    if (!rxcui || !attributeValue.trim()) {
      skippedAttributeRows += 1;
      attributeDiagnostics.malformedRows += 1;
      continue;
    }
    if (suppress !== 'N') {
      skippedAttributeRows += 1;
      attributeDiagnostics.suppressedRows += 1;
      continue;
    }
    if (!ALLOWED_SAB.has(sab)) {
      skippedAttributeRows += 1;
      attributeDiagnostics.disallowedVocabularyRows += 1;
      continue;
    }

    const concept = concepts.get(`RXCUI:${rxcui}`);
    if (!concept) {
      skippedAttributeRows += 1;
      continue;
    }

    if (ALLOWED_IDENTIFIER_ATTRIBUTES.has(attributeName)) {
      const identifier = {
        system: attributeName,
        value: attributeValue.trim(),
        jurisdiction: 'US',
        sourceVocabulary: sab,
        rxAui: rxaui,
        sourceType: stype,
        contentViewFlag
      };
      const key = `${identifier.system}|${identifier.value}|${identifier.sourceVocabulary}|${identifier.rxAui || ''}`;
      if (!concept.productIdentifiers.some((existing) => `${existing.system}|${existing.value}|${existing.sourceVocabulary}|${existing.rxAui || ''}` === key)) {
        concept.productIdentifiers.push(identifier);
      }
      identifierRows += 1;
      continue;
    }

    if (ALLOWED_IDENTITY_ATTRIBUTES.has(attributeName)) {
      const identityAttribute = {
        name: attributeName,
        value: attributeValue.trim(),
        sourceVocabulary: sab,
        rxAui: rxaui,
        sourceType: stype,
        contentViewFlag
      };
      concept.identityAttributes ??= [];
      const key = `${identityAttribute.name}|${identityAttribute.value}|${identityAttribute.sourceVocabulary}|${identityAttribute.rxAui || ''}`;
      if (!concept.identityAttributes.some((existing) => `${existing.name}|${existing.value}|${existing.sourceVocabulary}|${existing.rxAui || ''}` === key)) {
        concept.identityAttributes.push(identityAttribute);
      }
      identityAttributeRows += 1;
      continue;
    }

    skippedAttributeRows += 1;
    attributeDiagnostics.unrecognizedAttributeRows += 1;
  }

  return {
    records: [...concepts.values()],
    parsedConcepts: concepts.size,
    skippedRows: parsed.skippedRows,
    relationshipRows,
    skippedRelationshipRows,
    relationshipDiagnostics: {
      ...relationshipDiagnostics,
      auiIndex: {
        eligibleRows: auiIndexResult.eligibleRows,
        mappedAuis: auiToRxcui.size,
        ambiguousAuis: auiIndexResult.ambiguousAuis,
        skippedRows: auiIndexResult.skippedRows
      }
    },
    identifierRows,
    identityAttributeRows,
    skippedAttributeRows,
    attributeDiagnostics
  };
}
