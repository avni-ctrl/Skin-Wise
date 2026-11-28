import test from 'node:test'
import assert from 'node:assert/strict'
import { matchPercent } from '../src/services/dupeMatch.js'

const target = [
  { id: 1, inci_name: 'Aqua', position: 1 },
  { id: 2, inci_name: 'Avobenzone', is_active: true, position: 2 },
  { id: 3, inci_name: 'Octocrylene', is_active: true, position: 3 },
  { id: 4, inci_name: 'Niacinamide', is_active: true, position: 15 },
  { id: 5, inci_name: 'Glycerin', position: 8 },
  { id: 6, inci_name: 'Phenoxyethanol', position: 19 },
]

test('same formula = 100%, water is ignored', () => {
  assert.equal(matchPercent(target, new Set([2, 3, 4, 5, 6])).percent, 100)
  assert.equal(matchPercent(target, new Set([1, 2, 3, 4, 5, 6])).percent, 100)
})

test('keeping the hero actives scores far higher than keeping only filler', () => {
  const actives = matchPercent(target, new Set([2, 3, 4])).percent
  const filler = matchPercent(target, new Set([5, 6])).percent
  assert.ok(actives > 70, `actives ${actives}`)
  assert.ok(filler < 25, `filler ${filler}`)
})

test('lists the actives a dupe is missing, and a different product type is discounted', () => {
  const r = matchPercent(target, new Set([2, 5]))
  assert.deepEqual(r.missingActives.map((i) => i.inci_name), ['Octocrylene', 'Niacinamide'])
  const same = matchPercent(target, new Set([2, 3, 4])).percent
  const other = matchPercent(target, new Set([2, 3, 4]), { sameCategory: false }).percent
  assert.ok(other < same)
})

test('empty target gives 0, not a crash', () => {
  assert.equal(matchPercent([], new Set([1])).percent, 0)
})
