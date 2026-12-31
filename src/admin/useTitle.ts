import * as ui from '@payloadcms/ui'

type UseTitle = () => { setDocumentTitle: (title: string) => void }
/**
 * Changes the title in the header. Payload 4 has a hook of its own for it. What
 * only some versions export can't be named in an import: Next.js looks for it,
 * and the site doesn't build.
 */
const name = ['useDocumentTitle', 'useDocumentInfo'].find((name) => name in ui)!
export const useTitle = (ui as unknown as Record<string, UseTitle>)[name]!
