const VALID_PAGES = new Set(['schedule']);

export function getInitialPage(search = '') {
  try {
    const page = new URLSearchParams(String(search || '')).get('page');
    return VALID_PAGES.has(page) ? page : 'home';
  } catch {
    return 'home';
  }
}
