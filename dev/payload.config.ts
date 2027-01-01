import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pageTreePlugin } from '@delmaredigital/payload-page-tree'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'
import { de } from 'payload/i18n/de'
import { en } from 'payload/i18n/en'
import { es } from 'payload/i18n/es'
import { fr } from 'payload/i18n/fr'
import sharp from 'sharp'
import { menusPlugin } from '@delmaredigital/payload-menus'
import { seed } from './seed.ts'

const dir = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  secret: 'only-for-development',
  telemetry: false,
  sharp,
  typescript: { autoGenerate: false },
  // Choose one under Account.
  i18n: { supportedLanguages: { en, de, es, fr } },
  localization: { locales: [{ code: 'en', label: 'English' }, { code: 'de', label: 'Deutsch' }], defaultLocale: 'en' },
  db: sqliteAdapter({ client: { url: `file:${path.join(dir, '.data/dev.db')}` } }),
  admin: { user: 'users', importMap: { baseDir: dir, importMapFile: path.join(dir, 'app/(payload)/admin/importMap.js') }, autoLogin: { email: 'dev@example.com', password: 'dev-password' } },
  collections: [
    { slug: 'users', auth: true, fields: [] },
    { slug: 'pages', admin: { useAsTitle: 'title' }, access: { read: ({ req }) => Boolean(req.user) || { _status: { equals: 'published' } } }, versions: { drafts: true }, fields: [{ name: 'title', type: 'text', localized: true, required: true }, { name: 'slug', type: 'text', index: true, admin: { readOnly: true } }] },
    { slug: 'posts', admin: { useAsTitle: 'title' }, access: { read: () => true }, versions: { drafts: true }, fields: [{ name: 'title', type: 'text', required: true }, { name: 'slug', type: 'text', required: true }] },
  ],
  plugins: [
    pageTreePlugin({ collections: ['pages'] }),
    menusPlugin({
      // German under /de, English without a prefix.
      collections: { pages: { href: ({ doc, locale }) => `${locale === 'de' ? '/de' : ''}${doc.slug === 'home' ? '' : `/${String(doc.slug)}`}` || '/' }, posts: { href: ({ doc }) => `/blog/${doc.slug}` } },
      menus: [{ key: 'header', title: 'Header' }, { key: 'footer', title: 'Footer', layout: 'columns' }, { key: 'sidebar', title: 'Sidebar', layout: 'list' }],
    }),
  ],
  onInit: seed,
})
