import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig, getPayload, handleEndpoints, type CollectionConfig, type Config, type Payload, type Plugin } from 'payload'
import { menusPlugin, type MenusPluginOptions } from '../../src/index.js'

const mongodb = process.env.MONGODB_URL
let count = 0
// Payload creates tables once per schema and process. Each site here has its own database.
process.env.PAYLOAD_FORCE_DRIZZLE_PUSH = 'true'

/** SQLite, Postgres when `POSTGRES_URL` is set, or MongoDB with `MONGODB_URL`. Always a new, empty database. */
async function database() {
  const name = `menus_${process.pid}_${++count}`
  if (mongodb) {
    const { mongooseAdapter } = await import('@payloadcms/db-mongodb')
    const own = new URL(mongodb)
    own.pathname = `/${name}`
    return mongooseAdapter({ url: own.href, ensureIndexes: true })
  }
  const server = process.env.POSTGRES_URL
  if (!server) return sqliteAdapter({ client: { url: `file:${join(mkdtempSync(join(tmpdir(), 'payload-menus-')), 'test.db')}` } })
  const [{ postgresAdapter }, { default: pg }] = await Promise.all([import('@payloadcms/db-postgres'), import('pg')])
  const client = new pg.Client({ connectionString: `${server}/postgres` })
  await client.connect()
  await client.query(`create database ${name}`)
  await client.end()
  return postgresAdapter({ pool: { connectionString: `${server}/${name}` } })
}

const signedInOrPublished: NonNullable<CollectionConfig['access']>['read'] = ({ req }) => Boolean(req.user) || { _status: { equals: 'published' } }
/** Like the ones of @delmaredigital/payload-page-tree, as far as menus look at them. */
const pageTree: Plugin = (config) => ({
  ...config, custom: { ...config.custom, pageTree: { collections: ['pages'], folderSlug: 'payload-folders' } },
  collections: [
    ...(config.collections ?? []).map((collection) => (collection.slug === 'pages' ? { ...collection, fields: [...collection.fields, { name: 'folder', type: 'relationship' as const, relationTo: 'payload-folders' as never }, { name: 'sortOrder', type: 'number' as const }] } : collection)),
    { slug: 'payload-folders', access: { read: ({ req }) => (req.user as { folders?: boolean } | null)?.folders === true }, fields: [{ name: 'name', type: 'text', access: { read: ({ req }) => (req.user as { nameless?: boolean } | null)?.nameless !== true } }, { name: 'folder', type: 'relationship', relationTo: 'payload-folders' as never }] },
  ],
})

export type Id = number | string
export async function createSite(options: MenusPluginOptions = {}, { folders = false, before = [], config = {} }: { folders?: boolean; before?: Plugin[]; config?: Partial<Config> } = {}) {
  const built = await buildConfig({
    secret: 'menus-test-secret', telemetry: false, typescript: { autoGenerate: false }, logger: { options: { level: 'silent' } },
    db: await database(), admin: { user: 'users' },
    localization: { locales: ['en', 'de'], defaultLocale: 'en', fallback: true },
    collections: [
      { slug: 'users', auth: true, access: { admin: ({ req }) => (req.user as { customer?: boolean } | null)?.customer !== true }, fields: [{ name: 'customer', type: 'checkbox' }, { name: 'folders', type: 'checkbox', defaultValue: true }, { name: 'nameless', type: 'checkbox' }] },
      { slug: 'customers', auth: true, fields: [] },
      { slug: 'pages', admin: { useAsTitle: 'title' }, versions: { drafts: true }, access: { read: signedInOrPublished }, fields: [{ name: 'title', type: 'text', localized: true }, { name: 'slug', type: 'text' }, { name: 'isHomepage', type: 'checkbox' }] },
      { slug: 'posts', admin: { useAsTitle: 'name' }, access: { read: () => true }, fields: [{ name: 'name', type: 'text' }, { name: 'slug', type: 'text' }, { name: 'year', type: 'number' }] },
      { slug: 'secrets', access: { read: () => false }, fields: [{ name: 'title', type: 'text' }, { name: 'slug', type: 'text' }] },
    ],
    ...config,
    plugins: [...(folders ? [pageTree] : []), ...before, menusPlugin(options), ...(config.plugins ?? [])],
  })
  const cacheKey = `menus-${++count}`
  const payload: Payload = await getPayload({ config: built, key: cacheKey })
  const create = async (collection: string, data: object, more: object = {}) => (await payload.create({ collection, data, overrideAccess: true, ...more } as never)) as { id: Id; key?: string; updatedAt: string }
  const login = async (collection: 'users' | 'customers', more: object = {}, name: string = collection) => {
    const data = { email: `${name}@example.com`, password: 'test-password', ...more }
    await create(collection, data)
    return (await payload.login({ collection, data } as never) as { token: string }).token
  }
  const tokens = { editor: await login('users'), customer: await login('customers') }
  return {
    payload, tokens, create, login,
    page: (title: string, slug: string, more: object = {}) => create('pages', { title, slug, _status: 'published', ...more }),
    menu: (key: string, items: unknown[], more: object = {}) => create('menus', { title: key, key, definition: { layout: 'bar', collapseAt: 768, items }, _status: 'published', ...more }),
    /** Payload's own REST handler: routing, sign-in and access rules included. */
    async request(method: string, path: string, body?: unknown, as?: string): Promise<{ status: number; body: any }> {
      const response = await handleEndpoints({
        config: built, payloadInstanceCacheKey: cacheKey,
        request: new Request(`http://localhost:3000/api${path}`, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(as && { authorization: `JWT ${as}` }) }, body: body === undefined ? undefined : JSON.stringify(body) }),
      } as Parameters<typeof handleEndpoints>[0])
      return { status: response.status, body: await response.json().catch(() => undefined) }
    },
  }
}
