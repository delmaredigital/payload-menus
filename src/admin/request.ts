export type Result<T> = { ok: true; data: T } | { ok: false; status?: number; /** The fields the server refused, with why. */ refused?: Record<string, string> }
export type Request = <T = unknown>(path: string, method?: string, body?: object) => Promise<Result<T>>

/** Calls the site's own API as the signed-in user. Never throws. */
export const createRequest = (base: string): Request => async (path, method = 'GET', body) => {
  try {
    const response = await fetch(base.replace(/\/$/, '') + path, { method, credentials: 'include', ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
    const data = await response.json().catch(() => undefined)
    if (response.ok) return { ok: true, data }
    const { errors } = (data ?? {}) as { errors?: { data?: { errors?: { path?: string; message?: string }[] } }[] }
    return { ok: false, status: response.status, refused: Object.fromEntries(errors?.flatMap(({ data }) => data?.errors?.map(({ path, message }) => [path ?? '', message ?? '']) ?? []) ?? []) }
  } catch { return { ok: false } }
}
