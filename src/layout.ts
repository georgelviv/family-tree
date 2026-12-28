import type { Family, Person } from './model'

export const CARD_W = 224
export const CARD_H = 96
const GAP = 36
const COMPONENT_GAP = 72
export const ROW = 190
const STEP = CARD_W + GAP

export interface Layout {
  /** Top-left corner of each card */
  cards: Map<string, { x: number; y: number }>
  /** SVG path data for the connecting lines */
  lines: string[]
  width: number
  height: number
}

/** Partners drawn side by side; moves as one unit. */
interface Block {
  members: string[]
  gen: number
  x: number
}

interface Unit {
  parents: string[]
  children: string[]
}

const blockWidth = (b: Block) => b.members.length * STEP - GAP
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export function layoutFamily(family: Family): Layout {
  const cards: Layout['cards'] = new Map()
  const lines: string[] = []
  const byId = new Map(family.people.map((p) => [p.id, p]))

  // Units: every distinct set of parents with its children, plus childless couples.
  const units = new Map<string, Unit>()
  const unitFor = (parents: string[]) => {
    const key = [...parents].sort().join('|')
    if (!units.has(key)) units.set(key, { parents: [...parents], children: [] })
    return units.get(key)!
  }
  for (const c of family.couples) unitFor(c)
  for (const p of family.people) if (p.parents.length) unitFor(p.parents).children.push(p.id)

  let offset = 0
  let height = 0
  for (const component of components(family.people, [...units.values()])) {
    const own = [...units.values()].filter((u) => component.has(u.parents[0]))
    const people = family.people.filter((p) => component.has(p.id))
    const blocks = placeComponent(people, own, byId)

    const left = Math.min(...blocks.map((b) => b.x))
    const right = Math.max(...blocks.map((b) => b.x + blockWidth(b)))
    for (const b of blocks) {
      b.x += offset - left
      b.members.forEach((id, i) => cards.set(id, { x: b.x + i * STEP, y: b.gen * ROW }))
      height = Math.max(height, b.gen * ROW + CARD_H)
    }
    lines.push(...connect(own, blocks))
    offset += right - left + COMPONENT_GAP
  }
  return { cards, lines, width: Math.max(0, offset - COMPONENT_GAP), height }
}

/** Splits people into connected groups, in input order. */
function components(people: Person[], units: Unit[]): Set<string>[] {
  const next = new Map<string, string[]>(people.map((p) => [p.id, []]))
  for (const u of units) {
    const all = [...u.parents, ...u.children]
    for (const id of all) next.get(id)!.push(...all)
  }
  const seen = new Set<string>()
  const result: Set<string>[] = []
  for (const p of people) {
    if (seen.has(p.id)) continue
    const group = new Set([p.id])
    // A Set visits items added while it is being iterated.
    for (const id of group) for (const n of next.get(id)!) group.add(n)
    group.forEach((id) => seen.add(id))
    result.push(group)
  }
  return result
}

function placeComponent(people: Person[], units: Unit[], byId: Map<string, Person>): Block[] {
  const blocks = makeBlocks(people, units)
  const blockOf = new Map(blocks.flatMap((b) => b.members.map((m) => [m, b] as const)))
  const parentUnit = new Map(units.flatMap((u) => u.children.map((c) => [c, u] as const)))
  const unitsOf = new Map<Block, Unit[]>(blocks.map((b) => [b, []]))
  for (const u of units) if (u.children.length) unitsOf.get(blockOf.get(u.parents[0])!)!.push(u)

  assignGenerations(blocks, blockOf, units)

  const birth = (id: string) => byId.get(id)?.birth ?? '9999'
  const centre = (id: string) => {
    const b = blockOf.get(id)!
    return b.x + b.members.indexOf(id) * STEP + CARD_W / 2
  }
  const anchor = (u: Unit) => anchorX(u, blockOf.get(u.parents[0])!)

  // Initial order: walk the tree so relatives start near each other.
  const rows: Block[][] = Array.from({ length: Math.max(...blocks.map((b) => b.gen)) + 1 }, () => [])
  const visited = new Set<Block>()
  const visit = (b: Block) => {
    if (visited.has(b)) return
    visited.add(b)
    rows[b.gen].push(b)
    for (const u of unitsOf.get(b)!) {
      const kids = [...u.children].sort((a, c) => birth(a).localeCompare(birth(c)))
      for (const k of kids) visit(blockOf.get(k)!)
    }
    for (const m of b.members) for (const p of parentUnit.get(m)?.parents ?? []) visit(blockOf.get(p)!)
  }
  // Starting from the youngest and going up father first keeps the paternal side on the left,
  // whatever order people were added in.
  ;[...blocks].sort((a, b) => b.gen - a.gen).forEach(visit)
  for (const row of rows) {
    let x = 0
    for (const b of row) {
      b.x = x
      x += blockWidth(b) + GAP
    }
  }

  // Where a block would like to sit, judged by its parents (up) and children (down).
  const upTargets = (b: Block) =>
    b.members.flatMap((m) => {
      const u = parentUnit.get(m)
      return u ? [b.x + anchor(u) - centre(m)] : []
    })
  const downTargets = (b: Block) =>
    unitsOf.get(b)!.map((u) => b.x + mean(u.children.map(centre)) - anchor(u))

  const sortRow = (row: Block[], key: (b: Block) => number[]) => {
    const keyed = row.map((b) => {
      const ks = key(b)
      return {
        b,
        k: Math.round(ks.length ? mean(ks) : b.x + blockWidth(b) / 2),
        born: birth(b.members.find((m) => parentUnit.has(m)) ?? b.members[0]),
      }
    })
    keyed.sort((p, q) => p.k - q.k || p.born.localeCompare(q.born))
    row.splice(0, row.length, ...keyed.map((e) => e.b))
  }
  const settle = (row: Block[], targets: (b: Block) => number[]) =>
    spread(row, row.map((b) => { const t = targets(b); return t.length ? mean(t) : b.x }))

  for (let i = 0; i < 12; i++) {
    for (const row of rows) {
      for (const b of row) {
        // Keep each partner on the side their own parents are on.
        const placed = b.members.filter((m) => parentUnit.has(m))
        if (placed.length > 1) {
          const first = anchor(parentUnit.get(placed[0])!)
          const last = anchor(parentUnit.get(placed.at(-1)!)!)
          if (first > last + 1) b.members.reverse()
        }
      }
      sortRow(row, (b) => b.members.flatMap((m) => (parentUnit.has(m) ? [anchor(parentUnit.get(m)!)] : [])))
      settle(row, upTargets)
    }
    for (const row of [...rows].reverse()) {
      sortRow(row, (b) => unitsOf.get(b)!.flatMap((u) => u.children.map(centre)))
      settle(row, downTargets)
    }
  }
  for (let i = 0; i < 100; i++) {
    for (const row of i % 2 ? rows : [...rows].reverse()) {
      settle(row, (b) => [...upTargets(b), ...downTargets(b)])
    }
  }
  // Finish by centring every parent exactly over their children where there is room.
  for (const row of [...rows].reverse()) settle(row, downTargets)
  return blocks
}

function makeBlocks(people: Person[], units: Unit[]): Block[] {
  const partners = new Map<string, string[]>(people.map((p) => [p.id, []]))
  for (const { parents: [a, b] } of units) {
    if (!b) continue
    partners.get(a)!.push(b)
    partners.get(b)!.push(a)
  }
  const done = new Set<string>()
  const blocks: Block[] = []
  for (const p of people) {
    if (done.has(p.id)) continue
    const group = new Set([p.id])
    for (const id of group) for (const n of partners.get(id)!) group.add(n)
    group.forEach((id) => done.add(id))

    // The most-married person goes first; partners are then added on alternating sides.
    const sex = new Map(people.map((q) => [q.id, q.sex]))
    const order = [...group].sort(
      (a, b) =>
        partners.get(b)!.length - partners.get(a)!.length ||
        Number(sex.get(a) === 'F') - Number(sex.get(b) === 'F'),
    )
    const members = [order[0]]
    for (let i = 0, queue = [order[0]]; i < queue.length; i++) {
      for (const n of partners.get(queue[i])!) {
        if (members.includes(n)) continue
        const at = members.indexOf(queue[i])
        // Join whichever end is closer, so two partners always sit either side.
        if (members.length - 1 - at <= at) members.push(n)
        else members.unshift(n)
        queue.push(n)
      }
    }
    blocks.push({ members, gen: 0, x: 0 })
  }
  return blocks
}

function assignGenerations(blocks: Block[], blockOf: Map<string, Block>, units: Unit[]) {
  const edges = units.flatMap((u) =>
    u.children.map((c) => [blockOf.get(u.parents[0])!, blockOf.get(c)!] as const),
  )
  const known = new Set([blocks[0]])
  for (const b of known) {
    for (const [p, c] of edges) {
      if (p === b && !known.has(c)) { c.gen = b.gen + 1; known.add(c) }
      if (c === b && !known.has(p)) { p.gen = b.gen - 1; known.add(p) }
    }
  }
  // Relatives can marry across generations: push children below all their parents.
  for (let i = 0; i < blocks.length; i++) {
    for (const [p, c] of edges) if (p !== c && c.gen <= p.gen) c.gen = p.gen + 1
  }
  // Compact to consecutive rows starting at zero.
  const used = [...new Set(blocks.map((b) => b.gen))].sort((a, b) => a - b)
  for (const b of blocks) b.gen = used.indexOf(b.gen)
}

/** Middle of the gap next to the outer partner, or the centre of a single parent. */
function anchorX(u: Unit, block: Block): number {
  const idx = u.parents.map((p) => block.members.indexOf(p)).sort((a, b) => a - b)
  if (idx.length === 1) return block.x + idx[0] * STEP + CARD_W / 2
  const leftSide = idx[1] <= (block.members.length - 1) / 2
  const gapAfter = leftSide ? idx[0] : idx[1] - 1
  return block.x + gapAfter * STEP + CARD_W + GAP / 2
}

/** Least-squares placement of an ordered row without overlaps (pool adjacent violators). */
function spread(row: Block[], targets: number[]) {
  const offsets: number[] = []
  let acc = 0
  for (const b of row) {
    offsets.push(acc)
    acc += blockWidth(b) + GAP
  }
  const pools: { sum: number; n: number }[] = []
  targets.forEach((t, i) => {
    pools.push({ sum: t - offsets[i], n: 1 })
    while (pools.length > 1) {
      const last = pools[pools.length - 1]
      const prev = pools[pools.length - 2]
      if (prev.sum / prev.n <= last.sum / last.n) break
      pools.pop()
      prev.sum += last.sum
      prev.n += last.n
    }
  })
  let i = 0
  for (const pool of pools) {
    for (let k = 0; k < pool.n; k++, i++) row[i].x = pool.sum / pool.n + offsets[i]
  }
}

function connect(units: Unit[], blocks: Block[]): string[] {
  const at = new Map(
    blocks.flatMap((b) =>
      b.members.map((m, i) => [m, { cx: b.x + i * STEP + CARD_W / 2, top: b.gen * ROW, block: b }] as const),
    ),
  )
  const paths: string[] = []
  // Horizontal runs that would overlap in the same gap get their own height.
  const lanes = new Map<number, { from: number; to: number; lane: number }[]>()

  for (const u of units) {
    const parents = u.parents.map((p) => at.get(p)!)
    const mid = parents[0].top + CARD_H / 2
    if (parents.length === 2) paths.push(`M${parents[0].cx} ${mid}H${parents[1].cx}`)
    if (!u.children.length) continue

    const ax = anchorX(u, parents[0].block)
    const kids = u.children.map((c) => at.get(c)!)
    const xs = [ax, ...kids.map((k) => k.cx)]
    const from = Math.min(...xs)
    const to = Math.max(...xs)
    const gen = parents[0].block.gen
    const taken = lanes.get(gen) ?? []
    let lane = 0
    while (taken.some((t) => t.lane === lane && t.from <= to && from <= t.to)) lane++
    lanes.set(gen, [...taken, { from, to, lane }])

    const busY = parents[0].top + ROW - 48 + [0, 9, -9, 18][lane % 4]
    for (const k of kids) {
      const dx = k.cx - ax
      if (Math.abs(dx) < 1) {
        paths.push(`M${ax} ${mid}V${k.top}`)
        continue
      }
      const r = Math.min(24, Math.abs(dx))
      paths.push(
        `M${ax} ${mid}V${busY}H${k.cx - Math.sign(dx) * r}Q${k.cx} ${busY} ${k.cx} ${busY + r}V${k.top}`,
      )
    }
  }
  return paths
}
