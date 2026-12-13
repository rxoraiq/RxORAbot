import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROVIDER_DIRECTORY,
  PROVIDER_DIRECTORY_SOURCES,
  listProviderDirectory
} from '../cloudflare/ai-gateway/src/provider-directory.js';

test('provider directory contains a broad, deduplicated free-offer candidate set', () => {
  assert.ok(PROVIDER_DIRECTORY.length >= 50);
  assert.equal(new Set(PROVIDER_DIRECTORY.map((item) => item.id)).size, PROVIDER_DIRECTORY.length);
  assert.ok(PROVIDER_DIRECTORY.some((item) => item.id === 'google-gemini-api'));
  assert.ok(PROVIDER_DIRECTORY.some((item) => item.id === 'cerebras'));
  assert.ok(PROVIDER_DIRECTORY.some((item) => item.id === 'sambanova-cloud'));
  assert.ok(PROVIDER_DIRECTORY.some((item) => item.id === 'siliconflow'));
});

test('directory-only candidates cannot be mistaken for integrated providers or free entitlements', () => {
  for (const item of PROVIDER_DIRECTORY) {
    assert.equal(item.freeEntitlementVerified, false);
    if (item.integrationState === 'directory_only') assert.equal(item.providerKey, null);
  }
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'openai').integrationState, 'chat_and_provider_catalog');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'groq').integrationState, 'chat_and_provider_catalog');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'openrouter').integrationState, 'chat_and_public_catalog');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'openrouter').sourceId, 'openrouter_free_models');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'together').integrationState, 'chat_and_provider_catalog');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'together').sourceId, 'together_model_list_api');
  assert.equal(PROVIDER_DIRECTORY.find((item) => item.id === 'together').freeEntitlementVerified, false);
});

test('directory identifies source licenses and separates metadata sources from billing evidence', () => {
  const modelsDev = PROVIDER_DIRECTORY_SOURCES.find((item) => item.id === 'models_dev');
  const freeList = PROVIDER_DIRECTORY_SOURCES.find((item) => item.id === 'awesome_free_ai_providers');
  const liteLlm = PROVIDER_DIRECTORY_SOURCES.find((item) => item.id === 'litellm_provider_reference');
  const togetherApi = PROVIDER_DIRECTORY_SOURCES.find((item) => item.id === 'together_model_list_api');
  assert.equal(modelsDev.license, 'MIT');
  assert.equal(freeList.license, 'CC0-1.0');
  assert.equal(liteLlm.license, 'NOASSERTION');
  assert.equal(togetherApi.url, 'https://docs.together.ai/reference/models');
  assert.match(modelsDev.role, /Never proves account access or free entitlement/);
  assert.match(freeList.role, /Not billing evidence/);
  assert.match(togetherApi.role, /does not establish account access, billing tier or free entitlement/);
});

test('directory filtering is deterministic and rejects malformed search values', () => {
  const result = listProviderDirectory({ query: 'Gemini' });
  assert.equal(result.providerCount, 1);
  assert.equal(result.providers[0].id, 'google-gemini-api');
  assert.throws(() => listProviderDirectory({ query: 'x'.repeat(101) }), /provider_directory_query_invalid/);
  assert.throws(() => listProviderDirectory({ query: 12 }), /provider_directory_query_invalid/);
  assert.ok(listProviderDirectory({}).providerCount >= 50);
});
