import { telegramApp } from './telegram';

declare global {
  interface Window {
    RXORA_AI_GATEWAY_URL?: string;
  }
}

function gatewayUrl(): string {
  const configured = String(window.RXORA_AI_GATEWAY_URL || '').trim();
  if (!configured) throw new Error('AI Gateway URL is not configured in miniapp/public/runtime-config.js.');
  let parsed: URL;
  try { parsed = new URL(configured); } catch { throw new Error('AI Gateway URL is invalid.'); }
  const localHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(localHost && parsed.protocol === 'http:')) {
    throw new Error('AI Gateway must use HTTPS.');
  }
  return configured.replace(/\/+$/, '');
}

async function readJson<T>(response: Response): Promise<T> {
  let payload: any;
  try { payload = await response.json(); } catch { throw new Error('AI Gateway returned an invalid response.'); }
  if (!response.ok) throw new Error(String(payload?.error || `AI Gateway request failed (${response.status}).`));
  return payload as T;
}

export async function checkAiGatewayHealth(): Promise<{ status: string; userChatEnabled: boolean }> {
  const response = await fetch(`${gatewayUrl()}/health`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  return readJson(response);
}

export async function callAiGateway<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  if (!path.startsWith('/owner/')) throw new Error('Unsupported AI Gateway route.');
  const initData = telegramApp()?.initData?.trim();
  if (!initData) throw new Error('Open RxORA inside Telegram to authenticate this owner action.');
  const response = await fetch(`${gatewayUrl()}${path}`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Telegram-Init-Data': initData
    },
    body: JSON.stringify(body)
  });
  return readJson<T>(response);
}

export const AI_CHAT_PRIVACY_POLICY_VERSION = '2026-12-10-v1' as const;

export async function callAiChat<T>(body: {
  consent: { accepted: true; policyVersion: typeof AI_CHAT_PRIVACY_POLICY_VERSION };
  messages: Array<{ role: 'user'; content: string }>;
}): Promise<T> {
  const initData = telegramApp()?.initData?.trim();
  if (!initData) throw new Error('Open RxORA inside Telegram to authenticate this request.');
  const response = await fetch(`${gatewayUrl()}/chat`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Telegram-Init-Data': initData
    },
    body: JSON.stringify(body)
  });
  return readJson<T>(response);
}

export async function revokeAiChatConsent(): Promise<{ revoked: boolean }> {
  const initData = telegramApp()?.initData?.trim();
  if (!initData) throw new Error('Open RxORA inside Telegram to revoke consent.');
  const response = await fetch(`${gatewayUrl()}/chat/consent/revoke`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'X-Telegram-Init-Data': initData
    }
  });
  return readJson<{ revoked: boolean }>(response);
}
