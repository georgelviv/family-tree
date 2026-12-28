import { expect, test } from 'vitest'
import { dateLines, type Person } from './model'
import { wrap } from './TreeImage'

const fits = (n: number) => (s: string) => s.length <= n

test('names wrap to the card and never overflow', () => {
  expect(wrap('Олег Приклад', 2, fits(20))).toEqual(['Олег Приклад'])
  expect(wrap('Святослав Зразковий', 2, fits(10))).toEqual(['Святослав', 'Зразковий'])
  expect(wrap('Дуже довге імя та прізвище', 2, fits(10))).toEqual(['Дуже довге', 'імя та пр…'])
  expect(wrap('Нерозривнедовге', 2, fits(8))).toEqual(['Нерозрив', 'недовге'])
  expect(wrap('', 2, fits(8))).toEqual([])
})

test('date lines', () => {
  const p: Person = { id: 'x', first: '', last: '', sex: 'F', parents: [] }
  expect(dateLines(p)).toEqual([])
  expect(dateLines({ ...p, birth: '1925' })).toEqual(['1925'])
  expect(dateLines({ ...p, deceased: true })).toEqual(['Померла'])
  expect(dateLines({ ...p, deceased: true, birth: '1920', death: '1999' })).toEqual(['1920 – 1999'])
  expect(dateLines({ ...p, deceased: true, birth: '1950-03-15', death: '2010-11-20' })).toEqual(['15 Бер 1950', '20 Лис 2010'])
  expect(dateLines({ ...p, deceased: true, birth: '1920' })).toEqual(['1920', '†'])
  expect(dateLines({ ...p, deceased: true, death: '1970' })).toEqual(['† 1970'])
})
