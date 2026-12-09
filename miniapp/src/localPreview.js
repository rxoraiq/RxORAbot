/**
 * Local demo is intentionally limited to loopback origins.
 * A valid Telegram initData + Serverless bridge always takes precedence.
 */
export function shouldEnableLocalPreview(hostname, hasInitData, hasServerlessBridge) {
  const loopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
  const authenticatedTelegramRuntime = Boolean(hasInitData && hasServerlessBridge);
  return loopback && !authenticatedTelegramRuntime;
}
