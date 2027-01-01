import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// `pnpm test:payload-4` runs the same tests against the copy of Payload 4 in compat/.
const compat = (name: string) => fileURLToPath(new URL(`./compat/payload-4/node_modules/${name}`, import.meta.url))
const alias = process.env.PAYLOAD_MAJOR === '4'
  ? ['payload', 'db-mongodb', 'db-postgres', 'db-sqlite', 'ui'].map((name) => (name === 'payload' ? name : `@payloadcms/${name}`)).map((name) => ({ find: new RegExp(`^${name}$`), replacement: compat(name) }))
  : []

export default defineConfig({
  resolve: { alias },
  // Many tests start a site, which takes a busy machine with a real database more than Vitest's 5 seconds.
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 30_000, hookTimeout: 30_000,
    // So that it gets the same Payload as the test.
    server: { deps: { inline: [/payload-page-tree/] } } },
})
