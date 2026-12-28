import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CARD_H, ROW, layoutFamily } from './layout'
import { LEVELS_W, Levels } from './Levels'
import {
  find,
  fullName,
  link,
  parseFamily,
  removePerson,
  unlinkParent,
  unlinkPartner,
  upsert,
  type Family,
  type Relation,
} from './model'
import { PersonCard } from './PersonCard'
import { AddDialog, EditDialog } from './PersonDialog'
import { download, downloadFamily, saveFamily, type SaveResult } from './storage'
import { renderTreePng } from './TreeImage'
import { usePanZoom } from './usePanZoom'

type Open = { kind: 'edit'; id: string } | { kind: 'add'; id?: string; relation?: Relation } | null

const TAB_H = 24

const SAVE_NOTICE: Record<SaveResult, string> = {
  ok: '',
  conflict: 'Зміни не збережено: файл із деревом змінився в іншому місці. Оновіть сторінку і повторіть зміну.',
  failed: 'Не вдалося зберегти зміни. Збережіть дерево у файл, щоб не втратити їх.',
}

export function App({ initial }: { initial: Family }) {
  const [family, setFamily] = useState(initial)
  const [selected, setSelected] = useState<string | undefined>(initial.start ?? initial.people[0]?.id)
  const [menu, setMenu] = useState<string | null>(null)
  const [open, setOpen] = useState<Open>(null)
  const [notice, setNotice] = useState('')

  const canvas = useRef<HTMLElement>(null)
  const { view, setView, fit, zoomBy } = usePanZoom(canvas)
  const layout = useMemo(() => layoutFamily(family), [family])
  const fitAll = () => fit(layout.width || 1, layout.height + TAB_H, LEVELS_W)

  // Frame the whole tree once, on first load.
  useLayoutEffect(fitAll, [])

  // Keep the selected card still on screen when an edit moves the rest of the tree.
  const previous = useRef(layout)
  useLayoutEffect(() => {
    const before = selected && previous.current.cards.get(selected)
    const after = selected && layout.cards.get(selected)
    previous.current = layout
    if (before && after && (before.x !== after.x || before.y !== after.y)) {
      setView((v) => ({ ...v, x: v.x + (before.x - after.x) * v.k, y: v.y + (before.y - after.y) * v.k }))
    }
  }, [layout])

  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.add')) setMenu(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [menu])

  // The starting data is not written back until something actually changes.
  const saved = useRef(family)
  useEffect(() => {
    if (saved.current === family) return
    saved.current = family
    void saveFamily(family).then((result) => setNotice(SAVE_NOTICE[result]))
  }, [family])

  const importFile = async (file: File) => {
    let next: Family
    try {
      next = parseFamily(JSON.parse(await file.text()))
    } catch {
      setNotice('Не вдалося відкрити файл: це не схоже на збережене дерево.')
      return
    }
    if (!confirm('Замінити поточне дерево вмістом файлу?')) return
    setFamily(next)
    setSelected(next.start ?? next.people[0]?.id)
    const l = layoutFamily(next)
    previous.current = l
    fit(l.width || 1, l.height + TAB_H, LEVELS_W)
  }

  const saveImage = async () => {
    try {
      download(await renderTreePng(family, selected), 'family-tree.png')
    } catch (e) {
      console.error(e)
      setNotice('Не вдалося створити зображення.')
    }
  }

  const focus = selected ? find(family, selected) : undefined
  const editing = open?.kind === 'edit' ? find(family, open.id) : undefined
  const adding = open?.kind === 'add' ? open : undefined

  return (
    <>
      <header className="bar">
        <h1>Родинне дерево</h1>
        <button onClick={() => setOpen({ kind: 'add' })}>Додати людину</button>
        <button onClick={() => downloadFamily(family)}>Зберегти у файл</button>
        <button disabled={!family.people.length} onClick={() => void saveImage()}>Зберегти зображення</button>
        <label className="button">
          Відкрити файл
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void importFile(file)
              e.target.value = ''
            }}
          />
        </label>
      </header>
      {notice && (
        <p className="notice" role="alert">
          {notice} <button onClick={() => setNotice('')}>Зрозуміло</button>
        </p>
      )}
      <main ref={canvas} className="canvas">
        <Levels
          count={family.people.length ? Math.round((layout.height - CARD_H) / ROW) + 1 : 0}
          view={view}
          selected={focus && { level: Math.round(layout.cards.get(focus.id)!.y / ROW), name: focus.first || fullName(focus) }}
        />
        <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="lines" width={layout.width || 1} height={layout.height || CARD_H} aria-hidden>
            {layout.lines.map((d, i) => <path key={i} d={d} />)}
          </svg>
          {family.people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              family={family}
              {...layout.cards.get(p.id)!}
              selected={selected === p.id}
              menuOpen={menu === p.id}
              onSelect={() => setSelected(p.id)}
              onEdit={() => { setSelected(p.id); setOpen({ kind: 'edit', id: p.id }) }}
              onToggleMenu={() => { setSelected(p.id); setMenu(menu === p.id ? null : p.id) }}
              onAdd={(relation) => { setMenu(null); setOpen({ kind: 'add', id: p.id, relation }) }}
            />
          ))}
        </div>
        {!family.people.length && <p className="empty">Дерево порожнє. Додайте першу людину.</p>}
      </main>
      <div className="zoom">
        <button aria-label="Збільшити" onClick={() => zoomBy(1.25)}>+</button>
        <button aria-label="Зменшити" onClick={() => zoomBy(0.8)}>−</button>
        <button onClick={fitAll}>Усе</button>
      </div>

      {editing && (
        <EditDialog
          key={editing.id}
          family={family}
          person={editing}
          onSave={(p) => { setFamily(upsert(family, p)); setOpen(null) }}
          onDelete={() => { setFamily(removePerson(family, editing.id)); setSelected(undefined); setOpen(null) }}
          onUnlinkParent={(child, parent) => setFamily(unlinkParent(family, child, parent))}
          onUnlinkPartner={(id) => setFamily(unlinkPartner(family, editing.id, id))}
          onClose={() => setOpen(null)}
        />
      )}
      {adding && (
        <AddDialog
          family={family}
          person={adding.id ? find(family, adding.id) : undefined}
          relation={adding.relation}
          onCreate={(p, coParent) => {
            const next = upsert(family, p)
            setFamily(adding.id && adding.relation ? link(next, adding.id, adding.relation, p.id, coParent) : next)
            setOpen(null)
          }}
          onLink={(id, coParent) => {
            setFamily(link(family, adding.id!, adding.relation!, id, coParent))
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
