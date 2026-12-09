import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { parseRxNormConsoRow } from './adapters/rxnorm-cpc.js';

const ALLOWED_SAB = new Set(['RXNORM', 'MTHSPL']);
const ALLOWED_IDENTIFIER_ATTRIBUTES = new Set(['NDC', 'UNII']);
const ALLOWED_IDENTITY_ATTRIBUTES = new Set(['RXN_AVAILABLE_STRENGTH', 'RXTERM_FORM']);

function splitRrfRow(line) {
  const fields = line.replace(/\r?\n$/, '').split('|');
  if (fields.at(-1) === '') fields.pop();
  return fields;
}

async function* readLines(filePath) {
  const input = createReadStream(filePath, { encoding: 'utf8' });
  const rl = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of rl) if (line.length) yield line;
  } finally {
    rl.close();
    input.destroy();
  }
}

async function hashFile(filePath) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

async function writeWithBackpressure(stream, text) {
  if (!stream.write(text)) await once(stream, 'drain');
}

async function closeWriteStream(stream) {
  stream.end();
  await once(stream, 'finish');
}

function createConcept(row) {
  return {
    externalId: row.externalId,
    locator: row.locator,
    displayName: row.displayName,
    synonyms: [],
    terminologyId: row.terminologyId,
    terminologyCode: row.terminologyCode,
    termTypes: [],
    sourceVocabularies: [],
    relationshipCount: 0,
    productIdentifiers: [],
    identityAttributes: [],
    jurisdiction: 'US',
    sourceKind: row.sourceKind
  };
}

function addUnique(array, value) {
  if (value && !array.includes(value)) array.push(value);
}

function mapAui(auiToRxcui, ambiguousAuis, aui, rxcui) {
  if (!aui || !rxcui) return;
  const previous = auiToRxcui.get(aui);
  if (previous && previous !== rxcui) {
    ambiguousAuis.add(aui);
    auiToRxcui.delete(aui);
    return;
  }
  if (!ambiguousAuis.has(aui)) auiToRxcui.set(aui, rxcui);
}

function resolveEndpoint(rawRxcui, rxaui, sourceType, auiToRxcui, ambiguousAuis) {
  if (rawRxcui) return { rxcui: rawRxcui, resolution: 'direct-rxcui' };
  if (sourceType !== 'AUI' || !rxaui) return { rxcui: null, resolution: 'unresolved-type-or-id' };
  if (ambiguousAuis.has(rxaui)) return { rxcui: null, resolution: 'ambiguous-aui' };
  const resolved = auiToRxcui.get(rxaui);
  return resolved
    ? { rxcui: resolved, resolution: 'resolved-via-aui' }
    : { rxcui: null, resolution: 'unresolved-aui' };
}

async function processConso(consoPath) {
  const concepts = new Map();
  const auiToRxcui = new Map();
  const ambiguousAuis = new Set();
  const diagnostics = { totalRows: 0, acceptedConceptTerms: 0, skippedCandidateTerms: 0, auiRows: 0, ambiguousAuis: 0 };

  for await (const line of readLines(consoPath)) {
    diagnostics.totalRows += 1;
    const fields = splitRrfRow(line);
    if (fields.length !== 18) {
      diagnostics.skippedCandidateTerms += 1;
      continue;
    }

    const rxcui = fields[0];
    const rxaui = fields[7];
    const sab = fields[11];
    const suppress = fields[16];
    if (rxcui && rxaui && ALLOWED_SAB.has(sab) && suppress === 'N') {
      mapAui(auiToRxcui, ambiguousAuis, rxaui, rxcui);
      diagnostics.auiRows += 1;
    }

    const parsed = parseRxNormConsoRow(line);
    if (!parsed) {
      diagnostics.skippedCandidateTerms += 1;
      continue;
    }
    let concept = concepts.get(parsed.externalId);
    if (!concept) {
      concept = createConcept(parsed);
      concepts.set(parsed.externalId, concept);
    }
    addUnique(concept.synonyms, parsed.displayName);
    addUnique(concept.termTypes, parsed.termType);
    addUnique(concept.sourceVocabularies, parsed.sourceVocabulary);
    if (parsed.preferred) concept.displayName = parsed.displayName;
    diagnostics.acceptedConceptTerms += 1;
  }

  diagnostics.ambiguousAuis = ambiguousAuis.size;
  return { concepts, auiToRxcui, ambiguousAuis, diagnostics };
}

function createRelationshipDiagnostics() {
  return {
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
}

async function processRelationships(relPath, concepts, auiToRxcui, ambiguousAuis, edgePath) {
  const diagnostics = createRelationshipDiagnostics();
  let skipped = 0;
  let bytes = 0;
  const edgeHash = createHash('sha256');
  const out = createWriteStream(edgePath, { encoding: 'utf8', flags: 'wx' });

  try {
    for await (const line of readLines(relPath)) {
      diagnostics.totalRows += 1;
      const fields = splitRrfRow(line);
      if (fields.length !== 16) {
        diagnostics.malformedRows += 1;
        skipped += 1;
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

      const vocabKey = sab || '(blank)';
      diagnostics.vocabularyCounts[vocabKey] = (diagnostics.vocabularyCounts[vocabKey] || 0) + 1;
      const relationKey = relationshipAttribute || relationship || '(unlabelled)';
      diagnostics.relationCounts[relationKey] = (diagnostics.relationCounts[relationKey] || 0) + 1;
      for (const type of [stype1 || '(blank)', stype2 || '(blank)']) {
        diagnostics.endpointTypeCounts[type] = (diagnostics.endpointTypeCounts[type] || 0) + 1;
      }
      if (contentViewFlag === '4096') diagnostics.cpcFlaggedRows += 1;

      if (!relationship || !sab) {
        diagnostics.malformedRows += 1;
        skipped += 1;
        continue;
      }
      if (contentViewFlag !== '4096') {
        diagnostics.missingCpcFlagRows += 1;
        skipped += 1;
        continue;
      }
      if (suppress !== '' && suppress !== 'N') {
        diagnostics.suppressedRows += 1;
        diagnostics.invalidSuppressValueRows += 1;
        skipped += 1;
        continue;
      }
      if (suppress === '') diagnostics.blankSuppressCpcRows += 1;
      if (!ALLOWED_SAB.has(sab)) {
        diagnostics.disallowedVocabularyRows += 1;
        skipped += 1;
        continue;
      }

      const endpoint1 = resolveEndpoint(rawRxcui1, rxaui1, stype1, auiToRxcui, ambiguousAuis);
      const endpoint2 = resolveEndpoint(rawRxcui2, rxaui2, stype2, auiToRxcui, ambiguousAuis);
      for (const endpoint of [endpoint1, endpoint2]) {
        if (endpoint.resolution === 'direct-rxcui') diagnostics.directRxcuiEndpointRows += 1;
        if (endpoint.resolution === 'resolved-via-aui') diagnostics.auiResolvedEndpointRows += 1;
        if (endpoint.resolution === 'ambiguous-aui') diagnostics.ambiguousAuiEndpointRows += 1;
      }
      if (!endpoint1.rxcui || !endpoint2.rxcui) diagnostics.unresolvedEndpointRows += 1;

      const concept1 = endpoint1.rxcui ? concepts.get(`RXCUI:${endpoint1.rxcui}`) : null;
      const concept2 = endpoint2.rxcui ? concepts.get(`RXCUI:${endpoint2.rxcui}`) : null;
      if (!concept1 && !concept2) {
        diagnostics.noKnownEndpointRows += 1;
        skipped += 1;
        continue;
      }

      const edge = {
        relationship,
        relationshipAttribute,
        relationshipId,
        sourceRelationshipId,
        sourceVocabulary: sab,
        direction: 'RXCUI2_TO_RXCUI1',
        rxCui1: endpoint1.rxcui,
        rxCui2: endpoint2.rxcui,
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
        contentViewFlag: '4096'
      };
      const serialized = `${JSON.stringify(edge)}\n`;
      await writeWithBackpressure(out, serialized);
      edgeHash.update(serialized);
      bytes += Buffer.byteLength(serialized);
      if (concept1) concept1.relationshipCount += 1;
      if (concept2 && concept2 !== concept1) concept2.relationshipCount += 1;
      diagnostics.retainedRows += 1;
    }
    await closeWriteStream(out);
  } catch (error) {
    out.destroy();
    throw error;
  }

  return { diagnostics, skippedRows: skipped, sha256: edgeHash.digest('hex'), bytes };
}

async function processSat(satPath, concepts) {
  const diagnostics = { totalRows: 0, malformedRows: 0, suppressedRows: 0, disallowedVocabularyRows: 0, unrecognizedAttributeRows: 0 };
  let identifierRows = 0;
  let identityAttributeRows = 0;
  let skippedAttributeRows = 0;
  const idKeys = new Set();
  const attrKeys = new Set();

  for await (const line of readLines(satPath)) {
    diagnostics.totalRows += 1;
    const fields = splitRrfRow(line);
    if (fields.length < 13) {
      diagnostics.malformedRows += 1;
      skippedAttributeRows += 1;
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
      diagnostics.malformedRows += 1;
      skippedAttributeRows += 1;
      continue;
    }
    if (suppress !== 'N') {
      diagnostics.suppressedRows += 1;
      skippedAttributeRows += 1;
      continue;
    }
    if (!ALLOWED_SAB.has(sab)) {
      diagnostics.disallowedVocabularyRows += 1;
      skippedAttributeRows += 1;
      continue;
    }
    const concept = concepts.get(`RXCUI:${rxcui}`);
    if (!concept) {
      skippedAttributeRows += 1;
      continue;
    }

    if (ALLOWED_IDENTIFIER_ATTRIBUTES.has(attributeName)) {
      const key = `${rxcui}|${attributeName}|${attributeValue}|${sab}|${rxaui || ''}`;
      if (!idKeys.has(key)) {
        idKeys.add(key);
        concept.productIdentifiers.push({ system: attributeName, value: attributeValue.trim(), jurisdiction: 'US', sourceVocabulary: sab, rxAui: rxaui, sourceType: stype, contentViewFlag });
        identifierRows += 1;
      }
      continue;
    }
    if (ALLOWED_IDENTITY_ATTRIBUTES.has(attributeName)) {
      const key = `${rxcui}|${attributeName}|${attributeValue}|${sab}|${rxaui || ''}`;
      if (!attrKeys.has(key)) {
        attrKeys.add(key);
        concept.identityAttributes.push({ name: attributeName, value: attributeValue.trim(), sourceVocabulary: sab, rxAui: rxaui, sourceType: stype, contentViewFlag });
        identityAttributeRows += 1;
      }
      continue;
    }
    diagnostics.unrecognizedAttributeRows += 1;
    skippedAttributeRows += 1;
  }

  return { diagnostics, identifierRows, identityAttributeRows, skippedAttributeRows };
}

async function streamConceptRecords(concepts, recordsPath) {
  const hash = createHash('sha256');
  let count = 0;
  let bytes = 0;
  const out = createWriteStream(recordsPath, { encoding: 'utf8', flags: 'wx' });
  try {
    for (const concept of concepts.values()) {
      const line = `${JSON.stringify(concept)}\n`;
      await writeWithBackpressure(out, line);
      hash.update(line);
      bytes += Buffer.byteLength(line);
      count += 1;
    }
    await closeWriteStream(out);
  } catch (error) {
    out.destroy();
    throw error;
  }
  return { count, bytes, sha256: hash.digest('hex') };
}

export async function buildRxNormCpcStreamingBatch({ inputDirectory, sourceVersion, outputDirectory, archivePath = null, retrievedAt = new Date().toISOString().slice(0, 10) }) {
  if (!inputDirectory || !sourceVersion || !outputDirectory) throw new TypeError('inputDirectory, sourceVersion and outputDirectory are required');
  const consoPath = path.join(inputDirectory, 'RXNCONSO.RRF');
  const relPath = path.join(inputDirectory, 'RXNREL.RRF');
  const satPath = path.join(inputDirectory, 'RXNSAT.RRF');
  for (const requiredPath of [consoPath, relPath, satPath]) await stat(requiredPath);

  const finalDir = path.resolve(outputDirectory);
  const tempDir = `${finalDir}.partial-${process.pid}`;
  await mkdir(path.dirname(finalDir), { recursive: true });
  await mkdir(tempDir, { recursive: false });

  try {
    const sourceArtifactSha256 = archivePath
      ? await hashFile(archivePath)
      : await (async () => {
          const hash = createHash('sha256');
          for (const [name, file] of [['RXNCONSO.RRF', consoPath], ['RXNREL.RRF', relPath], ['RXNSAT.RRF', satPath]]) {
            hash.update(`${name}\0`);
            for await (const chunk of createReadStream(file)) hash.update(chunk);
          }
          return hash.digest('hex');
        })();

    const { concepts, auiToRxcui, ambiguousAuis, diagnostics: consoDiagnostics } = await processConso(consoPath);
    const relationshipResult = await processRelationships(relPath, concepts, auiToRxcui, ambiguousAuis, path.join(tempDir, 'relationship-edges.ndjson'));
    const satResult = await processSat(satPath, concepts);
    const recordsResult = await streamConceptRecords(concepts, path.join(tempDir, 'identity-records.ndjson'));

    const parserCounts = {
      concepts: recordsResult.count,
      skippedConsoRows: consoDiagnostics.skippedCandidateTerms,
      consoDiagnostics,
      totalRelationshipRows: relationshipResult.diagnostics.totalRows,
      retainedRelationshipEdges: relationshipResult.diagnostics.retainedRows,
      skippedRelationshipRows: relationshipResult.skippedRows,
      relationshipDiagnostics: {
        ...relationshipResult.diagnostics,
        auiIndex: {
          eligibleRows: consoDiagnostics.auiRows,
          mappedAuis: auiToRxcui.size,
          ambiguousAuis: ambiguousAuis.size
        }
      },
      retainedUsIdentifiers: satResult.identifierRows,
      retainedIdentityAttributes: satResult.identityAttributeRows,
      skippedAttributes: satResult.skippedAttributeRows,
      attributeDiagnostics: satResult.diagnostics
    };

    const manifest = {
      format: 'rxnorm-cpc-streaming-batch-v1',
      batchId: `rxnorm-cpc-${sourceVersion}`,
      sourceId: 'NLM-RXNORM-CURRENT-PRESCRIBABLE',
      sourceVersion,
      sourceLocator: 'RXNCONSO.RRF + RXNREL.RRF + RXNSAT.RRF',
      sourceArtifactSha256,
      retrievedAt,
      stream: 'identity-reference',
      jurisdiction: 'US',
      parserVersion: '4.0.0-streaming',
      recordsFile: 'identity-records.ndjson',
      recordsCount: recordsResult.count,
      recordsBytes: recordsResult.bytes,
      recordsSha256: recordsResult.sha256,
      relationshipEdgesFile: 'relationship-edges.ndjson',
      relationshipEdgesCount: relationshipResult.diagnostics.retainedRows,
      relationshipEdgesBytes: relationshipResult.bytes,
      relationshipEdgesSha256: relationshipResult.sha256,
      parserCounts,
      approvedForCommit: false,
      writesPerformed: false
    };
    await writeFile(path.join(tempDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });

    await rename(tempDir, finalDir);
    return { outputDirectory: finalDir, manifest };
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true });
    throw error;
  }
}
