import { expect, test } from 'vitest'
import { levelName } from './Levels'

test('level names', () => {
  expect([5, 4, 3, 2, 1, 0, -1, -2, -3, -4].map((n) => levelName(n, 'Максим'))).toEqual([
    'Прапрапрадіди', 'Прапрадіди', 'Прадіди', 'Діди', 'Батьки', 'Максим', 'Діти', 'Онуки', 'Правнуки', 'Праправнуки',
  ])
})
