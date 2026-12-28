import { CARD_H, ROW } from './layout'
import type { View } from './usePanZoom'

/** Width of the label column, kept clear when fitting the tree. */
export const LEVELS_W = 96

/** Name of the level `up` generations above (negative: below) the selected person. */
export function levelName(up: number, self: string): string {
  if (up === 0) return self
  const n = Math.abs(up)
  if (n === 1) return up > 0 ? 'Батьки' : 'Діти'
  const base = up > 0 ? 'діди' : 'внуки'
  if (n > 5) return `Пра×${n - 2} ${base}`
  if (n === 2) return up > 0 ? 'Діди' : 'Онуки'
  return `П${'рап'.repeat(n - 3)}ра${base}`
}

interface Props {
  count: number
  view: View
  selected?: { level: number; name: string }
}

export function Levels({ count, view, selected }: Props) {
  return (
    <>
      <div className="bands" aria-hidden>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="band" style={{ top: view.y + (i * ROW - 24) * view.k, height: ROW * view.k }} />
        ))}
      </div>
      <div className="levels" style={{ width: LEVELS_W }}>
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={selected?.level === i ? 'current' : undefined}
            style={{ top: view.y + (i * ROW + CARD_H / 2) * view.k }}
          >
            {selected ? levelName(selected.level - i, selected.name) : `Рівень ${i + 1}`}
          </span>
        ))}
      </div>
    </>
  )
}
