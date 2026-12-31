'use client'

import { useEffect, useState } from 'react'

/** The name of the chosen menu, in the editor. Pages don't keep it, because it is only for the team. */
export function MenuName({ id, url, unknown }: { id: string | number; url: string; unknown: string }) {
  const [name, setName] = useState('')
  useEffect(() => {
    let here = true
    fetch(`${url}/${encodeURIComponent(id)}?depth=0`, { credentials: 'include' })
      .then(async (response) => (response.ok ? ((await response.json()) as { title?: unknown }).title : undefined))
      .then((title) => { if (here && typeof title === 'string') setName(title) })
      // Without it, the block still works.
      .catch(() => undefined)
    return () => { here = false }
  }, [id, url])
  return name || unknown
}
