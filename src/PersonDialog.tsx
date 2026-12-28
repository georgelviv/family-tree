import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  MONTHS,
  childrenOf,
  find,
  fullName,
  isWebLink,
  linkCandidates,
  nameWithYear,
  partnersOf,
  type Family,
  type Person,
  type Relation,
} from './model'
import { RELATION_LABELS } from './PersonCard'

export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    // showModal() would otherwise focus the close button.
    el.querySelector<HTMLElement>('form input, form select')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="close" aria-label="Закрити" onClick={onClose}>×</button>
      </header>
      {children}
    </dialog>
  )
}

interface DateParts { d: string; m: string; y: string }

const split = (date = ''): DateParts => {
  const [y = '', m = '', d = ''] = date.split('-')
  return { y, m: m && String(Number(m)), d: d && String(Number(d)) }
}

/** Undefined when empty, null when the parts don't make a date. */
function join({ d, m, y }: DateParts): string | undefined | null {
  if (!d && !m && !y) return undefined
  const year = Number(y)
  if (!/^\d{4}$/.test(y) || year < 1000 || (d && !m)) return null
  if (d) {
    const day = Number(d)
    const daysInMonth = new Date(Date.UTC(year, Number(m), 0)).getUTCDate()
    if (!Number.isInteger(day) || day < 1 || day > daysInMonth) return null
  }
  return [y, m && m.padStart(2, '0'), d && d.padStart(2, '0')].filter(Boolean).join('-')
}

function DateField({ label, value, onChange }: { label: string; value: DateParts; onChange(v: DateParts): void }) {
  return (
    <fieldset className="date">
      <legend>{label}</legend>
      <input inputMode="numeric" maxLength={2} placeholder="День" aria-label="День" value={value.d}
        onChange={(e) => onChange({ ...value, d: e.target.value.trim() })} />
      <select aria-label="Місяць" value={value.m} onChange={(e) => onChange({ ...value, m: e.target.value })}>
        <option value="">Місяць</option>
        {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </select>
      <input inputMode="numeric" maxLength={4} placeholder="Рік" aria-label="Рік" value={value.y}
        onChange={(e) => onChange({ ...value, y: e.target.value.trim() })} />
    </fieldset>
  )
}

function PersonForm({ initial, submitLabel, onSubmit, extra }: {
  initial: Person
  submitLabel: string
  onSubmit(p: Person): void
  extra?: ReactNode
}) {
  const [p, setP] = useState(initial)
  const [birth, setBirth] = useState(split(initial.birth))
  const [death, setDeath] = useState(split(initial.death))
  const [error, setError] = useState('')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const b = join(birth)
        const d = p.deceased ? join(death) : undefined
        if (b === null || d === null) return setError('Перевірте дату. Можна вказати лише рік або місяць і рік.')
        if (b && d && d < b.slice(0, d.length)) return setError('Дата смерті раніша за дату народження.')
        const link = p.link?.trim() || undefined
        if (link && !isWebLink(link)) return setError('Посилання має починатися з https:// або http://')
        onSubmit({ ...p, link, note: p.note?.trim() || undefined, first: p.first.trim(), last: p.last.trim(), birthPlace: p.birthPlace?.trim() || undefined, birth: b, death: d })
      }}
    >
      <div className="pair">
        <label>Ім’я
          <input required value={p.first} onChange={(e) => setP({ ...p, first: e.target.value })} />
        </label>
        <label>Прізвище
          <input value={p.last} onChange={(e) => setP({ ...p, last: e.target.value })} />
        </label>
      </div>
      <div className="choices" role="radiogroup" aria-label="Стать">
        {(['M', 'F'] as const).map((s) => (
          <label key={s}>
            <input type="radio" name="sex" checked={p.sex === s} onChange={() => setP({ ...p, sex: s })} />
            {s === 'M' ? 'Чоловік' : 'Жінка'}
          </label>
        ))}
      </div>
      <DateField label="Дата народження" value={birth} onChange={setBirth} />
      <label>Місце народження
        <input value={p.birthPlace ?? ''} placeholder="Місто або село" onChange={(e) => setP({ ...p, birthPlace: e.target.value })} />
      </label>
      <div className="choices">
        <label>
          <input type="checkbox" checked={Boolean(p.deceased)} onChange={(e) => setP({ ...p, deceased: e.target.checked })} />
          Помер / померла
        </label>
      </div>
      {p.deceased && <DateField label="Дата смерті" value={death} onChange={setDeath} />}
      <label>Нотатки
        <textarea rows={5} value={p.note ?? ''} onChange={(e) => setP({ ...p, note: e.target.value })} />
      </label>
      <label>Посилання на джерело
        <input inputMode="url" placeholder="https://…" value={p.link ?? ''} onChange={(e) => setP({ ...p, link: e.target.value })} />
      </label>
      {initial.link && <a href={initial.link} target="_blank" rel="noreferrer">Відкрити джерело</a>}
      {extra}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">{submitLabel}</button>
    </form>
  )
}

export function EditDialog({ family, person, onSave, onDelete, onUnlinkParent, onUnlinkPartner, onClose }: {
  family: Family
  person: Person
  onSave(p: Person): void
  onDelete(): void
  onUnlinkParent(child: string, parent: string): void
  onUnlinkPartner(id: string): void
  onClose(): void
}) {
  const kids = childrenOf(family, person.id)
  const relations = [
    ...person.parents.map((id) => ({ id, label: 'батько / мати', remove: () => onUnlinkParent(person.id, id) })),
    ...partnersOf(family, person.id).map((id) => ({
      id,
      label: 'у парі',
      // Shared children keep a couple connected, so there is nothing to remove yet.
      remove: kids.some((k) => k.parents.includes(id)) ? undefined : () => onUnlinkPartner(id),
    })),
    ...kids.map((k) => ({ id: k.id, label: 'дитина', remove: () => onUnlinkParent(k.id, person.id) })),
  ]
  return (
    <Dialog title={fullName(person)} onClose={onClose}>
      <PersonForm
        initial={person}
        submitLabel="Зберегти"
        // Relations may have changed while the form was open.
        onSubmit={(p) => onSave({ ...p, parents: person.parents })}
        extra={
          <>
            {relations.length > 0 && (
              <ul className="relations">
                {relations.map(({ id, label, remove }) => {
                  const name = nameWithYear(find(family, id)!)
                  return (
                    <li key={label + id}>
                      <span>{name} <small>{label}</small></span>
                      {remove && (
                        <button type="button" onClick={remove} aria-label={`Прибрати зв’язок: ${name}`}>
                          Прибрати зв’язок
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        }
      />
      <button
        className="danger"
        onClick={() => {
          if (confirm(`Видалити «${fullName(person)}» з дерева? Це не можна скасувати.`)) onDelete()
        }}
      >
        Видалити з дерева
      </button>
    </Dialog>
  )
}

export function AddDialog({ family, person, relation, onCreate, onLink, onClose }: {
  family: Family
  person?: Person
  relation?: Relation
  onCreate(p: Person, coParent?: string): void
  onLink(id: string, coParent?: string): void
  onClose(): void
}) {
  const candidates = person && relation ? linkCandidates(family, person.id, relation) : []
  const partners = person && relation === 'child' ? partnersOf(family, person.id) : []
  const [existing, setExisting] = useState(false)
  const [linkId, setLinkId] = useState('')
  const [coParent, setCoParent] = useState(partners[0] ?? '')
  const [blank] = useState<Person>(() => ({
    id: crypto.randomUUID(),
    first: '',
    last: person && relation !== 'partner' ? person.last : '',
    sex: relation === 'mother' || (relation === 'partner' && person?.sex === 'M') ? 'F' : 'M',
    parents: [],
  }))

  const coParentField = partners.length > 0 && (
    <label>Другий з батьків
      <select value={coParent} onChange={(e) => setCoParent(e.target.value)}>
        {partners.map((id) => <option key={id} value={id}>{nameWithYear(find(family, id)!)}</option>)}
        <option value="">Не вказано</option>
      </select>
    </label>
  )

  return (
    <Dialog title={person && relation ? `${RELATION_LABELS[relation]}: ${fullName(person)}` : 'Нова людина'} onClose={onClose}>
      {candidates.length > 0 && (
        <div className="tabs">
          <button type="button" aria-pressed={!existing} onClick={() => setExisting(false)}>Нова людина</button>
          <button type="button" aria-pressed={existing} onClick={() => setExisting(true)}>Вже є в дереві</button>
        </div>
      )}
      {existing ? (
        <form onSubmit={(e) => { e.preventDefault(); onLink(linkId, coParent || undefined) }}>
          <label>Людина
            <select required value={linkId} onChange={(e) => setLinkId(e.target.value)}>
              <option value="">Оберіть…</option>
              {candidates.filter((c) => c.id !== coParent || relation !== 'child').map((c) => (
                <option key={c.id} value={c.id}>{nameWithYear(c)}</option>
              ))}
            </select>
          </label>
          {coParentField}
          <button className="primary">Зв’язати</button>
        </form>
      ) : (
        <PersonForm
          initial={blank}
          submitLabel="Додати"
          onSubmit={(p) => onCreate(p, coParent || undefined)}
          extra={coParentField}
        />
      )}
    </Dialog>
  )
}
