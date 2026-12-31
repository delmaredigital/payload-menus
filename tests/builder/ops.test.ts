import { describe, expect, it } from 'vitest'
import { validateDefinition, type MenuEntry } from '../../src/core/index.js'
import * as ops from '../../src/builder/ops.js'

const link = (id: string, items?: MenuEntry[]): MenuEntry => ({ id, type: 'link', label: id, url: '/', ...(items && { items }) })
const folder = (id: string): MenuEntry => ({ id, type: 'folder', folder: 1 })
/** `a(b c(d)) e` */
const draw = (items: readonly MenuEntry[] | undefined): string => (items ?? []).map(({ id, items }) => (items ? `${id}(${draw(items)})` : id)).join(' ')
const tree = [link('a', [link('b'), link('c', [link('d')])]), link('e'), folder('f')]

describe('ops', () => {
  it('moves by steps, also out of a list at its ends', () => {
    const go = (id: string, way: ops.Step) => draw(ops.step(tree, id, way))
    expect(go('e', 'up')).toBe('e a(b c(d)) f')
    expect(go('b', 'up')).toBe('b a(c(d)) e f')
    expect(go('c', 'down')).toBe('a(b) c(d) e f')
    expect(go('c', 'out')).toBe('a(b) c(d) e f')
    expect(go('e', 'in')).toBe('a(b c(d) e) f')
    expect(go('d', 'out')).toBe('a(b c d) e f')
    expect([go('a', 'up'), go('a', 'in'), go('f', 'down'), go('a', 'out')]).toEqual(['', '', '', ''])
  })
  it('puts nothing into a folder, nothing too deep, and nothing into itself', () => {
    expect(ops.step([folder('f'), link('x')], 'x', 'in')).toBeUndefined()
    expect(ops.step([link('x'), link('a', [link('b', [link('c')])])], 'a', 'in')).toBeUndefined()
    // The pages in a folder are a level too.
    expect(ops.moveTo(tree, 'f', { parent: 'c', index: 0 })).toBeUndefined()
    expect(ops.moveTo(tree, 'a', { parent: 'c', index: 0 })).toBeUndefined()
  })
  it('knows where a dragged entry lands', () => {
    const drop = (active: string, over: string, levels = 0) => { const rows = ops.rowsOf(tree, new Set([active])), to = ops.project(rows, active, over, levels); return to && draw(ops.moveTo(tree, active, to)) }
    expect(drop('e', 'a')).toBe('e a(b c(d)) f')
    expect(drop('e', 'b')).toBe('a(e b c(d)) f')
    expect(drop('e', 'd')).toBe('a(b c(e d)) f')
    expect(drop('e', 'e', 1)).toBe('a(b c(d) e) f')
    expect(drop('e', 'e', 9)).toBe('a(b c(d e)) f')
    expect(drop('d', 'd', -2)).toBe('a(b c) d e f')
    expect(drop('d', 'f', 0)).toBe('a(b c) e f d')
    expect(drop('a', 'f')).toBe('e f a(b c(d))')
  })
  it('never breaks a menu, wherever something is dropped', () => {
    const rows = ops.rowsOf(tree, new Set())
    for (const { entry } of rows) {
      const seen = ops.rowsOf(tree, new Set([entry.id]))
      for (const { entry: over } of seen) for (const levels of [-3, -1, 0, 1, 3]) {
        const to = ops.project(seen, entry.id, over.id, levels)
        const next = to && ops.moveTo(tree, entry.id, to)
        if (!next) continue
        expect(ops.rowsOf(next, new Set()).map(({ entry }) => entry.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
        expect(validateDefinition({ layout: 'bar', collapseAt: 1, items: next })).toEqual([])
      }
    }
  })
  it('copies with new ids, and takes settings away', () => {
    const copy = ops.duplicate(tree, 'a')!
    expect(copy.items).toHaveLength(4)
    expect(new Set(ops.rowsOf(copy.items, new Set()).map(({ entry }) => entry.id)).size).toBe(10)
    expect(ops.update([link('a')], 'a', { label: undefined, newTab: true })).toEqual([{ id: 'a', type: 'link', url: '/', newTab: true }])
    expect(draw(ops.remove(tree, 'd'))).toBe('a(b c) e f')
    expect(ops.countIn(tree[0]!)).toBe(3)
  })
})
