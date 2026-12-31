import { closestCenter, DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { nameOf, pagesIn, useEditor, whyHidden } from './editor.js'
import * as ops from './ops.js'
import { useT } from './translate.js'
import { Icon } from './ui.js'

/** How far one level is, on the screen and for the pointer. */
const LEVEL = 22
const ARROWS: Readonly<Record<string, ops.Step>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' }

function Entry({ row, depth, closed, onFold, onStep }: { row: ops.Row; depth: number; closed: boolean; onFold: () => void; onStep: (step: ops.Step) => void }) {
  const t = useT()
  const editor = useEditor()
  const { entry } = row
  const { selected, select, readOnly, known, task } = editor
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id, disabled: readOnly })
  const name = nameOf(entry, editor, t)
  const hidden = whyHidden(entry, editor, t)
  const count = entry.type === 'folder' ? pagesIn(entry, known).length : 0
  const mark = hidden?.mark ?? (entry.showOn === 'phone' ? t('Phones') : entry.showOn === 'larger' ? t('Larger screens') : count ? t({ one: '{count} page', other: '{count} pages' }, { count }) : undefined)
  const on = selected === entry.id && task?.kind !== 'add'
  const onKeyDown = (event: KeyboardEvent) => {
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    const across = getComputedStyle(event.currentTarget).direction === 'rtl'
    onStep(across && step === 'in' ? 'out' : across && step === 'out' ? 'in' : step)
  }
  const style: CSSProperties = { paddingInlineStart: (depth - 1) * LEVEL, transform: transform ? `translate3d(0,${Math.round(transform.y)}px,0)` : undefined, transition }
  const { role: _, tabIndex: __, ...rest } = attributes
  return (
    <li ref={setNodeRef} style={style} className="pmb-entry" data-dragging={isDragging} data-target={task?.kind === 'add' && task.parent === entry.id}>
      <div className="pmb-item" data-on={on} data-hidden={Boolean(hidden)}>
        {!readOnly && <button type="button" ref={setActivatorNodeRef} className="pmb-grip" {...rest} {...listeners} aria-roledescription={undefined} data-grip={entry.id} aria-label={t('Move “{name}”', { name })} title={t('Drag it, or use the arrow keys')} onKeyDown={onKeyDown}><Icon name="grip" /></button>}
        <button type="button" className="pmb-item__pick" aria-current={on || undefined} onClick={() => select(entry.id)}>
          <Icon name={entry.type} /><span className="pmb-item__name">{name}</span>
          {mark && <span className={`pmb-item__mark${hidden ? '' : ' pmb-item__mark--quiet'}`}>{mark}</span>}
        </button>
        {entry.items && <button type="button" className="pmb-fold" aria-expanded={!closed} aria-label={t('Entries under “{name}”', { name })} onClick={onFold}><Icon name="arrow" size={14} /></button>}
      </div>
    </li>
  )
}

/** The entries of the menu, to pick from, to put in order and to put under each other. */
export function Outline() {
  const t = useT()
  const editor = useEditor()
  const { definition: { items }, selected, select, edit, readOnly, task, startTask } = editor
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [drag, setDrag] = useState<{ active: string; over: string; levels: number }>()
  const [said, setSaid] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  // What is under the entry that moves goes with it, so it isn't in the way.
  const rows = useMemo(() => ops.rowsOf(items, drag ? new Set([...closed, drag.active]) : closed), [items, closed, drag?.active])
  const target = drag && ops.project(rows, drag.active, drag.over, drag.levels)
  const name = (id: string) => { const found = ops.find(items, id); return found ? nameOf(found.entry, editor, t) : '' }
  const open = (id: string | undefined) => { if (id !== undefined) setClosed((now) => { const next = new Set(now); next.delete(id); return next }) }
  const say = (id: string, { parent }: ops.Place) => setSaid(parent === undefined ? t('Moved “{name}”. It is at the top level.', { name: name(id) }) : t('Moved “{name}”. It is under “{other}”.', { name: name(id), other: name(parent) }))

  const onDragMove = ({ active, over, delta }: DragMoveEvent) => {
    const across = list.current && getComputedStyle(list.current).direction === 'rtl' ? -delta.x : delta.x
    if (over) setDrag({ active: String(active.id), over: String(over.id), levels: Math.round(across / LEVEL) })
  }
  const onDragEnd = ({ active }: DragEndEvent) => {
    setDrag(undefined)
    if (!target) return
    open(target.parent)
    edit((items) => ops.moveTo(items, String(active.id), target))
    say(String(active.id), target)
  }
  const onStep = (id: string, way: ops.Step) => {
    const to = ops.placeFor(items, id, way)
    if (!to) return setSaid(t('“{name}” can’t go further.', { name: name(id) }))
    open(to.parent)
    edit((items) => ops.step(items, id, way))
    say(id, to)
    // Under another parent it is another element, and the focus would be gone.
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-grip="${id}"]`)?.focus())
  }

  return (
    <nav aria-label={t('Entries')}>
      <div className="pmb-item" data-on={selected === 'settings' && !task}>
        <button type="button" className="pmb-item__pick" aria-current={(selected === 'settings' && !task) || undefined} onClick={() => select('settings')}><Icon name="settings" /><span className="pmb-item__name">{t('Menu settings')}</span></button>
      </div>
      <DndContext
        id={useId()} sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined }, screenReaderInstructions: { draggable: t('Use the arrow keys to move this entry. Left and right take it a level up or down.') } }}
        onDragStart={({ active }) => setDrag({ active: String(active.id), over: String(active.id), levels: 0 })} onDragMove={onDragMove} onDragOver={onDragMove} onDragEnd={onDragEnd} onDragCancel={() => setDrag(undefined)}
      >
        <SortableContext items={rows.map(({ entry }) => entry.id)} strategy={verticalListSortingStrategy}>
          <ul ref={list} className="pmb-entries">
            {rows.map((row) => {
              const { id } = row.entry
              return <Entry key={id} row={row} depth={drag?.active === id && target ? target.depth : row.depth} closed={closed.has(id)} onStep={(way) => onStep(id, way)} onFold={() => setClosed((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next })} />
            })}
          </ul>
        </SortableContext>
      </DndContext>
      {!items.length && <p className="pmb-none">{t('This menu has no entries yet.')}</p>}
      {!readOnly && <button type="button" className="pmb-add" aria-pressed={task?.kind === 'add' && task.parent === undefined} onClick={() => startTask({ kind: 'add' })}>{t('Add entries')}</button>}
      <div role="status" className="pmb-sr">{said}</div>
    </nav>
  )
}
