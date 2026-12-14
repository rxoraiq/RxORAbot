export function buildMiniAppPageUrl(baseUrl, page) {
  try {
    const url = new URL(String(baseUrl || ''));
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (page !== 'schedule') return null;
    url.searchParams.set('page', page);
    return url.toString();
  } catch {
    return null;
  }
}
