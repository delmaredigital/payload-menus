import type { Payload } from 'payload'

/** A small made-up site: a page tree, two languages, and pages nobody has published. */
export async function seed(payload: Payload) {
  if ((await payload.count({ collection: 'users', overrideAccess: true })).totalDocs) return
  const create = async (collection: string, data: object, more: object = {}) => (await payload.create({ collection: collection as never, data: data as never, overrideAccess: true, ...more })) as unknown as { id: number }
  await create('users', { email: 'dev@example.com', password: 'dev-password' })
  const folder = async (name: string, pathSegment: string, sortOrder: number, parent?: number) => (await create('payload-folders', { name, pathSegment, sortOrder, folderType: ['pages'], ...(parent && { folder: parent }) })).id
  const [workshops, about] = [await folder('Workshops', 'workshops', 1), await folder('About us', 'about', 2)]
  const kids = await folder('For children', 'children', 9, workshops)
  const page = async (title: string, german: string | undefined, pageSegment: string, options: { folder?: number; sortOrder?: number; draft?: boolean } = {}) => {
    const { id } = await create('pages', { title, pageSegment, folder: options.folder, sortOrder: options.sortOrder ?? 0, _status: options.draft ? 'draft' : 'published' }, { draft: options.draft === true })
    if (german) await payload.update({ collection: 'pages', id, data: { title: german } as never, locale: 'de', draft: options.draft === true, overrideAccess: true })
    return id
  }
  const p = (id: number) => ({ collection: 'pages', id })
  const home = await page('Home', 'Startseite', 'home')
  const all = await page('All workshops', 'Alle Kurse', 'overview', { folder: workshops })
  await page('Wheel throwing', 'Drehen an der Scheibe', 'wheel', { folder: workshops, sortOrder: 1 })
  await page('Hand building', 'Aufbaukeramik', 'hand-building', { folder: workshops, sortOrder: 2 })
  await page('Glazing and firing for people who have never held a brush before', 'Glasieren und Brennen für alle, die noch nie einen Pinsel gehalten haben', 'glazing', { folder: workshops, sortOrder: 3 })
  await page('Summer camp', undefined, 'camp', { folder: kids, sortOrder: 1 })
  await page('Birthday parties', 'Geburtstage', 'birthdays', { folder: kids, sortOrder: 2 })
  const studio = await page('The studio', 'Das Atelier', 'studio', { folder: about, sortOrder: 1 })
  const team = await page('Team', 'Team', 'team', { folder: about, sortOrder: 2 })
  const jobs = await page('Jobs', 'Stellen', 'jobs', { folder: about, sortOrder: 3, draft: true })
  const visit = await page('Visit us', 'Besuch uns', 'visit')
  const imprint = await page('Legal notice', 'Impressum', 'legal')
  const privacy = await page('Privacy', 'Datenschutz', 'privacy')
  const book = await page('Book a place', 'Platz buchen', 'book')
  for (const [title, slug] of [['How we mix our own glazes', 'glazes'], ['Open studio in October', 'open-studio']]) await create('posts', { title, slug, _status: 'published' })
  const menu = (title: string, key: string, definition: object) => create('menus', { title, key, definition, _status: 'published' })
  await menu('Header', 'header', { layout: 'bar', collapseAt: 768, items: [
    { id: 'home', type: 'page', page: p(home), showOn: 'phone' },
    { id: 'shops', type: 'folder', folder: workshops, page: p(all) },
    { id: 'about', type: 'heading', label: { en: 'About', de: 'Über uns' }, items: [
      { id: 'studio', type: 'page', page: p(studio), description: { en: 'Six wheels, two kilns and a garden', de: 'Sechs Scheiben, zwei Öfen und ein Garten' } },
      { id: 'team', type: 'page', page: p(team) },
      { id: 'jobs', type: 'page', page: p(jobs) },
    ] },
    { id: 'visit', type: 'page', page: p(visit) },
    { id: 'insta', type: 'link', label: 'Instagram', url: 'https://example.com', newTab: true },
    { id: 'book', type: 'page', page: p(book), button: true },
    { id: 'languages', type: 'languages' },
  ] })
  await menu('Footer', 'footer', { layout: 'columns', collapseAt: 768, items: [
    { id: 'f1', type: 'folder', folder: workshops },
    { id: 'f2', type: 'folder', folder: about },
    { id: 'f3', type: 'heading', label: { en: 'The small print', de: 'Rechtliches' }, items: [{ id: 'f4', type: 'page', page: p(imprint) }, { id: 'f5', type: 'page', page: p(privacy) }] },
  ] })
}
