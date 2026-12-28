import { expect, test } from 'vitest'
import seed from '../data/family.example.json'
import { CARD_H, CARD_W, layoutFamily } from './layout'
import { canAdd, link, linkCandidates, parseFamily, removePerson, upsert, type Family, type Person } from './model'

const person = (id: string, parents: string[] = [], sex: 'M' | 'F' = 'M', birth?: string): Person => ({
  id, first: id, last: '', sex, birth, parents,
})

function expectNoOverlap(f: Family) {
  const { cards } = layoutFamily(f)
  expect(cards.size).toBe(f.people.length)
  const all = [...cards.values()]
  all.forEach((a, i) =>
    all.slice(i + 1).forEach((b) => {
      const apart = Math.abs(a.x - b.x) >= CARD_W - 0.01 || Math.abs(a.y - b.y) >= CARD_H
      expect(apart).toBe(true)
    }),
  )
  return cards
}

test('seed is one connected tree in three generations', () => {
  const f = parseFamily(seed)
  const c = expectNoOverlap(f)
  const rows = [['gf-1', 'gm-1', 'gf-2', 'gm-2'], ['father', 'mother', 'uncle'], ['child-1', 'child-2']]
  expect(rows.flat().length).toBe(f.people.length)
  const tops = rows.map((row) => {
    const xs = row.map((id) => c.get(id)!.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    expect(new Set(row.map((id) => c.get(id)!.y)).size).toBe(1)
    return c.get(row[0])!.y
  })
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  expect(new Set(tops).size).toBe(3)
})

test('grandparents on both sides, in-laws, remarriage and cousins do not overlap', () => {
  const f = parseFamily({
    people: [
      person('gf1'), person('gm1', [], 'F'), person('gf2'), person('gm2', [], 'F'),
      person('dad', ['gf1', 'gm1']), person('uncle', ['gf1', 'gm1']), person('aunt', [], 'F'),
      person('mum', ['gf2', 'gm2'], 'F'), person('ex', [], 'F'),
      person('half', ['dad', 'ex']), person('me', ['dad', 'mum'], 'M', '1990'), person('sis', ['dad', 'mum'], 'F', '1992'),
      person('cousin', ['uncle', 'aunt']), person('wife', [], 'F'), person('kid', ['me', 'wife']),
      person('only', ['sis']),
    ],
    couples: [],
  })
  const c = expectNoOverlap(f)
  expect(new Set(['gf1', 'gm1', 'gf2', 'gm2'].map((i) => c.get(i)!.y)).size).toBe(1)
  for (const p of f.people) for (const q of p.parents) expect(c.get(p.id)!.y).toBeGreaterThan(c.get(q)!.y)
})

test('cousins who marry, and an empty tree, still lay out', () => {
  expectNoOverlap(parseFamily({
    people: [
      person('a'), person('b', [], 'F'), person('s1', ['a', 'b']), person('s2', ['a', 'b']),
      person('c1', ['s1']), person('c2', ['s2'], 'F'), person('x', ['c1', 'c2']),
    ],
  }))
  expect(layoutFamily({ people: [], couples: [] }).cards.size).toBe(0)
})

test('linking parents pairs them up and prevents cycles', () => {
  let f = parseFamily({ people: [person('k'), person('d'), person('m', [], 'F')] })
  expect(canAdd(f, 'k', 'sibling')).toBe(false)
  f = link(f, 'k', 'father', 'd')
  f = link(f, 'k', 'mother', 'm')
  expect(f.couples).toEqual([['d', 'm']])
  expect(canAdd(f, 'k', 'father')).toBe(false)
  expect(linkCandidates(f, 'd', 'father')).toEqual([])
  f = link(upsert(f, person('n')), 'd', 'child', 'n', 'm')
  expect(f.people.find((p) => p.id === 'n')!.parents).toEqual(['d', 'm'])
  f = removePerson(f, 'd')
  expect(f.couples).toEqual([])
  expect(f.people.find((p) => p.id === 'k')!.parents).toEqual(['m'])
})

test('import rejects files that are not a tree', () => {
  expect(() => parseFamily({ hello: 1 })).toThrow()
  expect(() => parseFamily({ people: [{ first: 'x' }] })).toThrow()
})

test('someone with two partners sits between them, straight below a lone parent', () => {
  const f = parseFamily({
    people: [
      person('top'), person('h', ['top']), person('w', [], 'F'), person('w2nd'),
      person('k1', ['h', 'w']), person('k2', ['h', 'w']), person('kw', [], 'F'), person('g', ['k1', 'kw']),
    ],
    couples: [['h', 'w'], ['w', 'w2nd']],
  })
  const c = expectNoOverlap(f)
  const [h, w, w2] = ['h', 'w', 'w2nd'].map((i) => c.get(i)!.x)
  expect((h - w) * (w2 - w)).toBeLessThan(0)
  expect(Math.abs(c.get('top')!.x - h)).toBeLessThan(1)
})

test('the order people were added in does not swap the sides of the tree', () => {
  const f = parseFamily(seed)
  const c = layoutFamily({ ...f, people: [...f.people].reverse() }).cards
  expect(c.get('gf-1')!.x).toBeLessThan(c.get('gf-2')!.x)
  expect(c.get('father')!.x).toBeLessThan(c.get('mother')!.x)
  expect(c.get('child-1')!.x).toBeLessThan(c.get('child-2')!.x)
})

test('notes and source links are kept, unsafe links are dropped', () => {
  const load = (link: string) => parseFamily({ people: [{ ...person('a'), note: ' x ', link }] }).people[0]
  expect(load('https://example.org/a')).toMatchObject({ note: 'x', link: 'https://example.org/a' })
  expect(load('javascript:alert(1)').link).toBeUndefined()
})

test('birthplace survives saving and loading', () => {
  const again = parseFamily(JSON.parse(JSON.stringify(parseFamily(seed))))
  expect(['child-1', 'child-2'].map((id) => again.people.find((p) => p.id === id)!.birthPlace)).toEqual(['Київ', undefined])
})

test('the starting person is kept, unless they are unknown or deleted', () => {
  const f = parseFamily(seed)
  expect(f.start).toBe('child-1')
  expect(link(f, 'uncle', 'child', 'child-2').start).toBe('child-1')
  expect(removePerson(f, 'uncle').start).toBe('child-1')
  expect(removePerson(f, 'child-1').start).toBeUndefined()
  expect(parseFamily({ ...seed, start: 'nobody' }).start).toBeUndefined()
})
