const SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:', 'sms:'])

/**
 * An address that is safe to link to, or nothing. Menus are stored as JSON, so
 * anyone who may save one can write `javascript:` there. Browsers ignore tabs and
 * line breaks inside an address, so they are gone before it is looked at.
 */
export function safeHref(url: unknown): string | undefined {
  if (typeof url !== 'string') return
  const text = url.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (!text) return
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)?.[0].toLowerCase()
  return !scheme || SCHEMES.has(scheme) ? text : undefined
}

/** What someone probably meant: `example.com` is a site, and `me@example.com` an email address. */
export function completeURL(url: string): string {
  const text = url.trim()
  if (/^[^\s@/:?#]+@[^\s@/:?#]+\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`
  if (/^(www\.|([a-z0-9-]+\.)+(com|org|net|edu|gov|io|app|dev|info|co|eu|de|at|ch|fr|es|it|nl|uk|us|ca|au)(?=[/:?#]|$))/i.test(text)) return `https://${text}`
  return text
}

/** `/about/` and `/about?from=menu#team` are the same page. Addresses on other sites are none of ours. */
export function pathOf(href: string | undefined): string | undefined {
  if (!href?.startsWith('/') || href.startsWith('//')) return
  const path = href.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/'
  try { return decodeURI(path) } catch { return path }
}
