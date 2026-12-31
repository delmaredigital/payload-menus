export type Result<T> = { ok: true; data: T } | { ok: false; status?: number; /** The fields the server refused. */ fields?: string[] }
export type Request = <T = unknown>(path: string, method?: string, body?: object) => Promise<Result<T>>

/** Calls the site's own API as the signed-in user. Never throws. */
export const createRequest = (base: string): Request => async (path, method = 'GET', body) => {
  try {
    const response = await fetch(base.replace(/\/$/, '') + path, { method, credentials: 'include', ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
    const data = await response.json().catch(() => undefined)
    if (response.ok) return { ok: true, data }
    const { errors } = (data ?? {}) as { errors?: { data?: { errors?: { path?: string }[] } }[] }
    return { ok: false, status: response.status, fields: errors?.flatMap(({ data }) => data?.errors?.flatMap(({ path }) => path ?? []) ?? []) }
  } catch { return { ok: false } }
}
