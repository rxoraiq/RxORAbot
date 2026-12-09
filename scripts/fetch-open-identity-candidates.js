#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { normalizeDailyMedSplResponse } from '../tgcloud/lib/medical-knowledge/adapters/dailymed-spl.js';
import { normalizePubChemPropertyResponse } from '../tgcloud/lib/medical-knowledge/adapters/pubchem-compound.js';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  process.stderr.write('Usage: node scripts/fetch-open-identity-candidates.js <generic-names.txt> <output.json>\n');
  process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const digest = (items) => createHash('sha256').update(items.join('\n')).digest('hex');

async function getJson(url, label) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json', 'user-agent': 'RxORA-Open-Identity-Preview/1.0 (metadata-only; contact: project-maintainer)' },
        signal: controller.signal
      });
      const body = await response.text();
      if (!response.ok) {
        if ([404, 400].includes(response.status)) return { notFound: true, status: response.status, raw: body };
        throw new Error(`${label} HTTP ${response.status}`);
      }
      try { return { payload: JSON.parse(body), raw: body }; }
      catch { throw new Error(`${label} returned invalid JSON`); }
    } catch (error) {
      lastError = error;
      if (attempt === 3) break;
      await sleep(1000 * (2 ** attempt));
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error(`${label} request failed`);
}

async function main() {
  const namesText = await readFile(inputPath, 'utf8');
  const names = [...new Set(namesText.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#')))];
  if (!names.length) throw new Error('Input file contains no medicine names.');
  if (names.length > 200) throw new Error('Maximum 200 names per run; split larger lists into reviewed batches.');
  if (names.some((name) => name.length > 120)) throw new Error('A medicine name exceeds 120 characters.');

  const dailyMedRecords = [];
  const pubChemRecords = [];
  const outcomes = [];
  const dailyMedRaw = [];
  const pubChemRaw = [];
  const retrievedAt = new Date().toISOString().slice(0, 10);

  for (const name of names) {
    const queryResult = { query: name, dailyMed: 'not-requested', pubChem: 'not-requested' };
    const dailyMedUrl = new URL('https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json');
    dailyMedUrl.searchParams.set('drug_name', name);
    dailyMedUrl.searchParams.set('name_type', 'both');
    dailyMedUrl.searchParams.set('pagesize', '100');
    dailyMedUrl.searchParams.set('page', '1');
    try {
      const response = await getJson(dailyMedUrl.toString(), `DailyMed ${name}`);
      dailyMedRaw.push(response.raw || `HTTP-${response.status}`);
      if (response.notFound) queryResult.dailyMed = 'no-results';
      else {
        const normalized = normalizeDailyMedSplResponse(response.payload);
        dailyMedRecords.push(...normalized.records.map((record) => ({ ...record, queryName: name, sourceVersion: normalized.databasePublishedDate || 'DailyMed-v2', retrievedAt })));
        queryResult.dailyMed = normalized.records.length ? `candidates:${normalized.records.length}` : 'no-normalizable-results';
      }
    } catch (error) { queryResult.dailyMed = `error:${error.message}`; }
    await sleep(300);

    const pubChemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/property/IUPACName,MolecularFormula,MolecularWeight,InChIKey/JSON`;
    try {
      const response = await getJson(pubChemUrl, `PubChem ${name}`);
      pubChemRaw.push(response.raw || `HTTP-${response.status}`);
      if (response.notFound) queryResult.pubChem = 'no-results';
      else {
        const normalized = normalizePubChemPropertyResponse(response.payload);
        pubChemRecords.push(...normalized.records.map((record) => ({ ...record, queryName: name, sourceVersion: 'PUG-REST-live', retrievedAt })));
        queryResult.pubChem = normalized.records.length ? `candidates:${normalized.records.length}` : 'no-normalizable-results';
      }
    } catch (error) { queryResult.pubChem = `error:${error.message}`; }
    await sleep(300);
    outcomes.push(queryResult);
    process.stdout.write(`Processed ${outcomes.length}/${names.length}: ${name}\n`);
  }

  const output = {
    batchId: `open-identity-preview-${retrievedAt}-${Date.now()}`,
    retrievedAt,
    jurisdiction: 'US/GLOBAL-reference-only',
    inputNameCount: names.length,
    sourceArtifacts: {
      dailyMed: { sourceId: 'NLM-DAILYMED-SPL-API', sha256: digest(dailyMedRaw), responseCount: dailyMedRaw.length },
      pubChem: { sourceId: 'PUBCHEM-PUG-REST', sha256: digest(pubChemRaw), responseCount: pubChemRaw.length }
    },
    summary: {
      dailyMedCandidates: dailyMedRecords.length,
      pubChemChemicalCandidates: pubChemRecords.length,
      noClinicalFactsImported: true,
      noIraqiRegistrationInferred: true,
      noCatalogWrites: true
    },
    outcomes,
    dailyMedCandidates: dailyMedRecords,
    pubChemChemicalCandidates: pubChemRecords,
    policy: {
      candidateOnly: true,
      approvedForCommit: false,
      catalogWritePerformed: false,
      clinicalUseEligible: false,
      pharmacistReviewRequired: true,
      contributorLicenseReviewRequiredForPubChem: true,
      reuseTermsReviewRequiredForDailyMed: true
    }
  };
  await mkdir(path.dirname(path.resolve(outputPath)), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  process.stdout.write(`\nReview-only output written: ${path.resolve(outputPath)}\n`);
  process.stdout.write(`DailyMed candidates: ${dailyMedRecords.length}; PubChem chemical candidates: ${pubChemRecords.length}.\n`);
  process.stdout.write('No catalogue, database, or clinical rule was modified.\n');
}

main().catch((error) => {
  process.stderr.write(`Open identity preview failed: ${error.message}\n`);
  process.exit(1);
});
