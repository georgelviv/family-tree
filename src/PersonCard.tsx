import { NoteIcon, PencilIcon, PlusIcon, Silhouette } from './icons'
import { canAdd, dateLines, fullName, type Family, type Person, type Relation } from './model'

export const RELATION_LABELS: Record<Relation, string> = {
  father: 'Батько',
  mother: 'Мати',
  partner: 'Партнер / партнерка',
  child: 'Дитина',
  sibling: 'Брат / сестра',
}

interface Props {
  person: Person
  family: Family
  x: number
  y: number
  selected: boolean
  menuOpen: boolean
  onSelect(): void
  onEdit(): void
  onToggleMenu(): void
  onAdd(relation: Relation): void
}

export function PersonCard({ person: p, family, x, y, selected, menuOpen, ...on }: Props) {
  const name = fullName(p)
  return (
    <div
      className={`card ${p.sex === 'F' ? 'female' : 'male'}${selected ? ' selected' : ''}${menuOpen ? ' open' : ''}`}
      style={{ left: x, top: y }}
      data-id={p.id}
    >
      <div className="add">
        <button
          className="add-tab"
          aria-label={`Додати родича: ${name}`}
          aria-expanded={menuOpen}
          onClick={on.onToggleMenu}
        >
          <svg className="add-shape" viewBox="0 0 90 24" aria-hidden>
            <path d="M0 0C22 2 24 24 38 24H52C66 24 68 2 90 0Z" fill="#fff" />
          </svg>
          <PlusIcon />
        </button>
        {menuOpen && (
          <div className="menu">
            {(Object.keys(RELATION_LABELS) as Relation[]).map((r) => (
              <button
                key={r}
                disabled={!canAdd(family, p.id, r)}
                title={r === 'sibling' && !p.parents.length ? 'Спершу додайте батька або матір' : undefined}
                onClick={() => on.onAdd(r)}
              >
                {RELATION_LABELS[r]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="body" onClick={on.onSelect}>
        <div className="avatar"><Silhouette sex={p.sex} /></div>
        <div className="text">
          <button className="name" title={name}>{name}</button>
          {dateLines(p).map((line, i) => <span key={i}>{line}</span>)}
          {p.birthPlace && <span className="place" title={`Місце народження: ${p.birthPlace}`}>{p.birthPlace}</span>}
        </div>
        {(p.note || p.link) && (
          <button
            className="edit note"
            title={p.note}
            aria-label={`Нотатки: ${name}`}
            onClick={(e) => {
              e.stopPropagation()
              on.onEdit()
            }}
          >
            <NoteIcon />
          </button>
        )}
        <button
          className="edit"
          aria-label={`Редагувати: ${name}`}
          onClick={(e) => {
            e.stopPropagation()
            on.onEdit()
          }}
        >
          <PencilIcon />
        </button>
      </div>
    </div>
  )
}
