import config from '@payload-config'
import Link from 'next/link'
import { getPayload } from 'payload'
import { getMenu } from '@delmaredigital/payload-menus'
import { Menu } from '@delmaredigital/payload-menus/next'

/** Any address of the test site, with its menus. `/de/…` or `?lang=de` shows them in German. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug?: string[] }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ slug }, { lang }] = [await params, await searchParams]
  const german = slug?.[0] === 'de'
  const locale = german ? 'de' : lang
  const payload = await getPayload({ config })
  // The page at this address, for the language switch.
  const path = (german ? slug.slice(1) : slug ?? []).map(decodeURIComponent).join('/') || 'home'
  const { docs: [open] } = await payload.find({ collection: 'pages', where: { slug: { equals: path } }, locale: locale as never, depth: 0, limit: 1, pagination: false })
  const page = open && { collection: 'pages', id: open.id }
  const [header, footer] = await Promise.all(['header', 'footer'].map((key) => getMenu(payload, key, { locale, page })))
  return (
    <>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: '18px 28px' }}><Link href="/" style={{ color: 'inherit', textDecoration: 'none', fontWeight: 700 }}>Clay &amp; Co</Link><Menu menu={header} label="Main" /></header>
      <main style={{ flex: 1, padding: 28 }}><h1>/{slug?.join('/')}</h1></main>
      <footer style={{ padding: 28, borderTop: '1px solid #8884' }}><Menu menu={footer} label="Footer" /></footer>
    </>
  )
}
