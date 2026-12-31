import { headersWithCors, type PayloadRequest } from 'payload'

export const reply = (req: PayloadRequest, body: object, status = 200) =>
  Response.json(body, { status, headers: headersWithCors({ headers: new Headers({ 'Cache-Control': 'no-store' }), req }) })

/** Reads JSON up to a limit, whatever its Content-Length says. */
export async function readJson(req: PayloadRequest, maxBytes: number): Promise<unknown> {
  const reader = req.body?.getReader()
  const chunks: Uint8Array[] = []
  for (let size = 0; reader;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) { await reader.cancel(); return }
    chunks.push(value)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return }
}
