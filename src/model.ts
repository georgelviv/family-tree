export type Sex = 'M' | 'F'

export interface Person {
  id: string
  first: string
  last: string
  sex: Sex
  /** Partial ISO date: YYYY, YYYY-MM or YYYY-MM-DD */
  birth?: string
  birthPlace?: string
  note?: string
  /** Web page the information came from */
  link?: string
  deceased?: boolean
  death?: string
  /** Up to two ids */
  parents: string[]
}

export interface Family {
  /** Who is selected when the site opens */
  start?: string
  people: Person[]
  couples: [string, string][]
}

export type Relation = 'father' | 'mother' | 'partner' | 'child' | 'sibling'

export const fullName = (p: Person) => `${p.first} ${p.last}`.trim() || 'Без імені'

/** Name plus birth year, to tell namesakes apart in lists. */
export const nameWithYear = (p: Person) =>
  p.birth ? `${fullName(p)} (${p.birth.slice(0, 4)})` : fullName(p)

const MONTHS = ['Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер', 'Лип', 'Сер', 'Вер', 'Жов', 'Лис', 'Гру']
export { MONTHS }

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-')
  return [d && String(Number(d)), m && MONTHS[Number(m) - 1], y].filter(Boolean).join(' ')
}

/** Dates as shown on a card, one entry per line. */
export function dateLines(p: Person): string[] {
  if (!p.deceased) return p.birth ? [formatDate(p.birth)] : []
  if (!p.birth && !p.death) return [p.sex === 'F' ? 'Померла' : 'Помер']
  // Years alone are short enough for one line.
  if (p.birth?.length === 4 && p.death?.length === 4) return [`${p.birth} – ${p.death}`]
  const death = p.death ? formatDate(p.death) : '†'
  return p.birth ? [formatDate(p.birth), death] : [`† ${death}`]
}

export const find = (f: Family, id: string) => f.people.find((p) => p.id === id)

export const childrenOf = (f: Family, id: string) => f.people.filter((p) => p.parents.includes(id))

export const partnersOf = (f: Family, id: string) =>
  f.couples.filter((c) => c.includes(id)).map(([a, b]) => (a === id ? b : a))

/** Everyone reachable by repeatedly applying `step`, excluding the start. */
function reach(id: string, step: (id: string) => string[]): Set<string> {
  const seen = new Set<string>()
  const queue = [id]
  while (queue.length) {
    for (const next of step(queue.pop()!)) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

export const ancestorsOf = (f: Family, id: string) => reach(id, (i) => find(f, i)?.parents ?? [])
export const descendantsOf = (f: Family, id: string) =>
  reach(id, (i) => childrenOf(f, i).map((c) => c.id))

export const upsert = (f: Family, person: Person): Family => ({
  ...f,
  people: find(f, person.id)
    ? f.people.map((p) => (p.id === person.id ? person : p))
    : [...f.people, person],
})

export const removePerson = (f: Family, id: string): Family => ({
  start: f.start === id ? undefined : f.start,
  people: f.people
    .filter((p) => p.id !== id)
    .map((p) => ({ ...p, parents: p.parents.filter((x) => x !== id) })),
  couples: f.couples.filter((c) => !c.includes(id)),
})

const addCouple = (f: Family, a: string, b: string): Family =>
  partnersOf(f, a).includes(b) ? f : { ...f, couples: [...f.couples, [a, b]] }

const setParents = (f: Family, id: string, parents: string[]): Family => {
  const next = { ...f, people: f.people.map((p) => (p.id === id ? { ...p, parents } : p)) }
  return parents.length === 2 ? addCouple(next, parents[0], parents[1]) : next
}

/** Is this relation available for the person at all? */
export function canAdd(f: Family, id: string, relation: Relation): boolean {
  const parents = (find(f, id)?.parents ?? []).map((p) => find(f, p))
  switch (relation) {
    case 'father':
      return parents.length < 2 && !parents.some((p) => p?.sex === 'M')
    case 'mother':
      return parents.length < 2 && !parents.some((p) => p?.sex === 'F')
    case 'sibling':
      return parents.length > 0
    default:
      return true
  }
}

/** People already in the tree who could be linked to `id` with this relation. */
export function linkCandidates(f: Family, id: string, relation: Relation): Person[] {
  const up = ancestorsOf(f, id)
  const down = descendantsOf(f, id)
  const self = find(f, id)
  if (!self) return []
  return f.people.filter((p) => {
    if (p.id === id) return false
    switch (relation) {
      case 'father':
      case 'mother':
        return (
          p.sex === (relation === 'father' ? 'M' : 'F') &&
          !down.has(p.id) &&
          !self.parents.includes(p.id)
        )
      case 'child':
        return !up.has(p.id) && p.parents.length === 0
      case 'sibling':
        return !up.has(p.id) && p.parents.length === 0 && !self.parents.some((x) => descendantsOf(f, p.id).has(x))
      case 'partner':
        return !up.has(p.id) && !down.has(p.id) && !partnersOf(f, id).includes(p.id)
    }
  })
}

/** Connect an existing person `otherId` as the `relation` of `id`. */
export function link(
  f: Family,
  id: string,
  relation: Relation,
  otherId: string,
  coParent?: string,
): Family {
  const self = find(f, id)
  if (!self) return f
  switch (relation) {
    case 'father':
    case 'mother':
      return setParents(f, id, [...self.parents, otherId])
    case 'partner':
      return addCouple(f, id, otherId)
    case 'child':
      return setParents(f, otherId, coParent && coParent !== otherId ? [id, coParent] : [id])
    case 'sibling':
      return setParents(f, otherId, [...self.parents])
  }
}

export const unlinkParent = (f: Family, childId: string, parentId: string): Family => ({
  ...f,
  people: f.people.map((p) =>
    p.id === childId ? { ...p, parents: p.parents.filter((x) => x !== parentId) } : p,
  ),
})

export const unlinkPartner = (f: Family, a: string, b: string): Family => ({
  ...f,
  couples: f.couples.filter((c) => !(c.includes(a) && c.includes(b))),
})

export const isWebLink = (s: string) => /^https?:\/\/\S+$/i.test(s)

const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/

/** Validates untrusted JSON (imported file or stored data). Throws if it isn't a family. */
export function parseFamily(raw: unknown): Family {
  const data = raw as { start?: unknown; people?: unknown; couples?: unknown } | null
  if (!data || !Array.isArray(data.people)) throw new Error('Not a family tree file')
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const date = (v: unknown) => (typeof v === 'string' && DATE.test(v) ? v : undefined)
  const seen = new Set<string>()
  const people: Person[] = data.people.map((p) => {
    if (!p || typeof p.id !== 'string' || !p.id || seen.has(p.id)) throw new Error('Bad person record')
    seen.add(p.id)
    return {
      id: p.id,
      first: text(p.first),
      last: text(p.last),
      sex: p.sex === 'F' ? 'F' : 'M',
      birth: date(p.birth),
      birthPlace: text(p.birthPlace).trim() || undefined,
      note: text(p.note).trim() || undefined,
      link: isWebLink(text(p.link)) ? p.link : undefined,
      deceased: Boolean(p.deceased || p.death) || undefined,
      death: date(p.death),
      parents: Array.isArray(p.parents) ? p.parents : [],
    }
  })
  for (const p of people) {
    p.parents = [...new Set(p.parents)].filter((x) => seen.has(x) && x !== p.id).slice(0, 2)
  }
  let family: Family = { start: seen.has(text(data.start)) ? text(data.start) : undefined, people, couples: [] }
  for (const c of Array.isArray(data.couples) ? data.couples : []) {
    if (Array.isArray(c) && seen.has(c[0]) && seen.has(c[1]) && c[0] !== c[1]) {
      family = addCouple(family, c[0], c[1])
    }
  }
  return family
}
