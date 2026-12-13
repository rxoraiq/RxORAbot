const SNAPSHOT_DATE = '2026-11';
const FREE_DIRECTORY_URL = 'https://github.com/ai-gateways/awesome-free-ai-providers#';

// This is a discovery directory, not an adapter allowlist. Entries marked
// directory_only must never be treated as connectable or free-entitled.
const rawProviders = [
  ['ai-horde','AI Horde','community_network','Volunteer-run image and text generation','Text only'],
  ['ai21-labs','AI21 Labs','direct_provider','$10 trial credit','Not stated'],
  ['aion-labs','Aion Labs','direct_provider','Free tier with a daily allowance','Yes'],
  ['alibaba-cloud-model-studio','Alibaba Cloud Model Studio','direct_provider','1M tokens per model for 90 days','Yes'],
  ['amazon-bedrock','Amazon Bedrock','cloud_platform','Up to $200 of AWS credit','Yes'],
  ['anthropic','Anthropic','direct_provider','No free offer asserted in this entry; verify current access and billing','Not stated'],
  ['assemblyai','AssemblyAI','direct_provider','$50 credit','Not stated'],
  ['baichuan','Baichuan','direct_provider','10M tokens for 3 months','Yes'],
  ['bytez','Bytez','aggregator','$1 of credit every 4 weeks','Yes'],
  ['cerebras','Cerebras','direct_provider','$5 credit for 30 days','Yes'],
  ['chutes','Chutes','aggregator','Free-access status unverified; adapter candidate only','Yes'],
  ['cline','Cline','client_gateway','Free model promotions in the Cline client','Paid models only'],
  ['cloudflare','Cloudflare Workers AI','cloud_platform','10,000 Neurons a day','Yes'],
  ['cohere','Cohere','direct_provider','Trial key, 1,000 calls a month','Yes'],
  ['deepgram','Deepgram','direct_provider','$200 credit','Not stated'],
  ['deepseek','DeepSeek','direct_provider','No free offer asserted in this entry; verify current access and billing','Yes'],
  ['elevenlabs','ElevenLabs','direct_provider','10,000 credits a month','Not stated'],
  ['gonka-broker','Gonka Broker','aggregator','1M tokens a month','Yes'],
  ['google-cloud','Google Cloud','cloud_platform','$300 credit for 90 days','Yes'],
  ['google-gemini-api','Google Gemini API','direct_provider','Free tier on Flash models','Yes'],
  ['groq','Groq','direct_provider','Free plan','Yes'],
  ['ibm-watsonx-ai','IBM watsonx.ai','cloud_platform','300,000 tokens a month','Gateway only'],
  ['iflytek-spark','iFlytek Spark','direct_provider','Spark Lite model','Yes'],
  ['inception','Inception','direct_provider','100M tokens','Yes'],
  ['infomaniak','Infomaniak','cloud_platform','1M credits for one month','Yes'],
  ['jina-ai','Jina AI','direct_provider','10M tokens per key','Embeddings only'],
  ['kilo-code','Kilo Code','client_gateway','Free models, no account needed','Yes'],
  ['liquid-ai','Liquid AI','direct_provider','$2 credit','Not stated'],
  ['microsoft-azure','Microsoft Azure','cloud_platform','$200 credit for 30 days','Yes'],
  ['mistral','Mistral AI','direct_provider','Free mode','Not stated'],
  ['modelscope','ModelScope','aggregator','2,000 calls a day','Yes'],
  ['nebius','Nebius','direct_provider','$25 credit','Yes'],
  ['nvidia-api-catalog','NVIDIA API Catalog','direct_provider','Free access for prototyping','Yes'],
  ['opencode-console','OpenCode Console','client_gateway','Free models in the OpenCode client','Paid models only'],
  ['openai','OpenAI','direct_provider','No free offer asserted in this entry; verify current access and billing','Yes'],
  ['openrouter','OpenRouter','aggregator','Free variants (:free): 20 RPM and 50 RPD below $10 purchased credits, or 1,000 RPD after $10; other $0 models may require a funded account','Yes'],
  ['oracle-cloud','Oracle Cloud','cloud_platform','$300 credit for 30 days','Yes'],
  ['ovhcloud-ai-endpoints','OVHcloud AI Endpoints','cloud_platform','Calls without a key at 2 RPM','Yes'],
  ['perplexity','Perplexity','direct_provider','No free offer asserted in this entry; verify current access and billing','Not stated'],
  ['pollinations','Pollinations','community_network','Credit earned through quests','Yes'],
  ['public-ai','Public AI','aggregator','$2 credit','Yes'],
  ['puterjs','Puter.js','client_gateway','Each user has their own free allowance','No'],
  ['reka','Reka','direct_provider','3 hours of video on the Vision API','Chat only'],
  ['requesty','Requesty','aggregator','13 free models','Yes'],
  ['sambanova-cloud','SambaNova Cloud','direct_provider','Free tier','Yes'],
  ['scaleway','Scaleway','cloud_platform','1M tokens and 60 audio minutes','Yes'],
  ['sea-lion','SEA-LION','direct_provider','Free proof-of-concept API','Yes'],
  ['sensenova','SenseNova','direct_provider','Free Token Plan beta','Yes'],
  ['siliconflow','SiliconFlow','aggregator','$1 credit','Yes'],
  ['siliconflow-china','SiliconFlow China','aggregator','Free models and a 16 CNY voucher','Yes'],
  ['speechmatics','Speechmatics','direct_provider','$100 credit for 12 months','Not stated'],
  ['tencent-tokenhub','Tencent TokenHub','cloud_platform','1M tokens per model for 1 year','Yes'],
  ['together','Together AI','aggregator','No free offer asserted in this entry; verify current access and billing','Yes'],
  ['upstage','Upstage','direct_provider','$10 credit','Yes'],
  ['volcengine-ark','Volcengine Ark','cloud_platform','Free trial quota per model','Yes'],
  ['voyage-ai','Voyage AI','direct_provider','200M tokens per account','Not stated'],
  ['zai','Z.AI','direct_provider','Free GLM Flash models','Yes'],
  ['zhipu-bigmodel','Zhipu BigModel','direct_provider','Free GLM Flash models','Yes']
];

const activeProviderKeys = new Set([
  'openai','groq','deepseek','openrouter','together','mistral','zai','cloudflare'
]);
const discoveryProviderKeys = new Set(['openai','groq','deepseek','mistral','together']);

export const PROVIDER_DIRECTORY_SOURCES = Object.freeze([
  Object.freeze({
    id: 'models_dev', name: 'Models.dev', url: 'https://models.dev/api.json?type=all',
    repository: 'https://github.com/anomalyco/models.dev', license: 'MIT',
    role: 'Public provider/model metadata, pricing observations and capability hints. Never proves account access or free entitlement.',
    snapshot: 'Live API reference; fetched only by a separately reviewed catalog sync.'
  }),
  Object.freeze({
    id: 'awesome_free_ai_providers', name: 'Awesome Free AI Providers',
    url: 'https://github.com/ai-gateways/awesome-free-ai-providers/blob/main/README.md',
    repository: 'https://github.com/ai-gateways/awesome-free-ai-providers', license: 'CC0-1.0',
    role: 'Community-maintained pointers to official free-tier, trial and usage-limit pages. Not billing evidence.',
    snapshot: SNAPSHOT_DATE
  }),
  Object.freeze({
    id: 'litellm_provider_reference', name: 'LiteLLM provider reference',
    url: 'https://docs.litellm.ai/docs/providers', repository: 'https://github.com/BerriAI/litellm',
    license: 'NOASSERTION',
    role: 'Protocol/integration research reference only. No LiteLLM code or provider pricing data is bundled.',
    snapshot: 'Documentation reference; provider-specific review required.'
  }),
  Object.freeze({
    id: 'openrouter_public_catalog', name: 'OpenRouter model catalog API',
    url: 'https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties', repository: 'https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties',
    license: 'Provider API terms',
    role: 'Authenticated model metadata and public price observations. Zero price never creates a FREE_ONLY entitlement.',
    snapshot: 'Fetched by owner-triggered sync using a selected encrypted OpenRouter connection.'
  }),
  Object.freeze({
    id: 'together_model_list_api', name: 'Together AI model list API',
    url: 'https://docs.together.ai/reference/models', repository: 'https://docs.together.ai/reference/models',
    license: 'Provider API terms',
    role: 'Official authenticated model-list endpoint. Provider-global open-source catalogue metadata only; does not establish account access, billing tier or free entitlement. The API pricing object is not normalized into billing evidence in this phase.',
    snapshot: 'Official API reference reviewed 2026-12-13.'
  }),
  Object.freeze({
    id: 'openrouter_free_models', name: 'OpenRouter free-model policy',
    url: 'https://openrouter.ai/collections/free-models/', repository: 'https://openrouter.ai/collections/free-models/',
    license: 'Provider documentation',
    role: 'Official free variant policy and rate-limit notes. Dynamic limits; not account-specific entitlement evidence.',
    snapshot: 'Live provider page; verify before relying on limits.'
  })
]);

const NON_FREE_SNAPSHOT_IDS = new Set(['anthropic','deepseek','openai','perplexity','together','chutes']);
const SOURCE_LINK_OVERRIDES = Object.freeze({
  cloudflare: `${FREE_DIRECTORY_URL}#cloudflare-workers-ai`,
  together: 'https://docs.together.ai/reference/models',
  mistral: `${FREE_DIRECTORY_URL}#mistral-ai`,
  'ibm-watsonx-ai': `${FREE_DIRECTORY_URL}#ibm-watsonxai`,
  chutes: 'https://chutes.ai/docs/getting-started/authentication/'
});

const providers = rawProviders.map(([id, name, category, offerSummary, compatibility]) => {
  const providerKey = activeProviderKeys.has(id) ? id : null;
  const integrationState = discoveryProviderKeys.has(id)
    ? 'chat_and_provider_catalog'
    : id === 'openrouter'
      ? 'chat_and_public_catalog'
      : providerKey
        ? 'chat_only'
        : 'directory_only';
  const sourceId = id === 'openrouter' ? 'openrouter_free_models' : id === 'together' ? 'together_model_list_api' : NON_FREE_SNAPSHOT_IDS.has(id) ? 'models_dev' : 'awesome_free_ai_providers';
  return Object.freeze({
    id,
    name,
    category,
    offerSummary,
    compatibility,
    providerKey,
    integrationState,
    freeEntitlementVerified: false,
    sourceId,
    sourceUrl: SOURCE_LINK_OVERRIDES[id] || (sourceId === 'models_dev'
      ? 'https://models.dev/api.json?type=all'
      : sourceId === 'openrouter_free_models'
        ? 'https://openrouter.ai/collections/free-models/'
        : `${FREE_DIRECTORY_URL}${id}`),
    sourceSnapshot: sourceId === 'models_dev' ? 'Metadata directory reference only' : sourceId === 'openrouter_free_models' ? 'Live provider policy page' : sourceId === 'together_model_list_api' ? 'Official API reference reviewed 2026-12-13' : SNAPSHOT_DATE
  });
});

export const PROVIDER_DIRECTORY = Object.freeze(providers);

export function listProviderDirectory({ query = '' } = {}) {
  if (typeof query !== 'string' || query.length > 100) {
    throw new Error('provider_directory_query_invalid');
  }
  const normalized = query.trim().toLocaleLowerCase('en');
  const result = normalized
    ? PROVIDER_DIRECTORY.filter((item) => [item.id, item.name, item.category, item.offerSummary, item.compatibility]
      .some((value) => value.toLocaleLowerCase('en').includes(normalized)))
    : PROVIDER_DIRECTORY;
  return {
    directoryVersion: 'rxora-provider-directory-v1',
    sourceSnapshot: SNAPSHOT_DATE,
    providerCount: result.length,
    sources: PROVIDER_DIRECTORY_SOURCES.map((source) => ({ ...source })),
    providers: result.map((provider) => ({ ...provider }))
  };
}
