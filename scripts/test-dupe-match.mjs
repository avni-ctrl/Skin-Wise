import test from 'node:test'
import assert from 'node:assert/strict'
import { matchPercent, familyOf, SIMILAR_CREDIT } from '../src/services/dupeMatch.js'

const target = [
  { id: 1, inci_name: 'Aqua', position: 1 },
  { id: 2, inci_name: 'Butyl Methoxydibenzoylmethane', is_active: true, position: 2 },
  { id: 3, inci_name: 'Octocrylene', is_active: true, position: 3 },
  { id: 4, inci_name: 'Niacinamide', is_active: true, position: 15 },
  { id: 5, inci_name: 'Glycerin', position: 8 },
  { id: 6, inci_name: 'Phenoxyethanol', position: 19 },
]
const c = (...ids) => ids.map((id) => ({ id, inci_name: target.find((t) => t.id === id)?.inci_name ?? `X${id}` }))

test('same formula = 100%, water is ignored', () => {
  assert.equal(matchPercent(target, c(2, 3, 4, 5, 6)).percent, 100)
  assert.equal(matchPercent(target, c(1, 2, 3, 4, 5, 6)).percent, 100)
})

test('hero actives matter far more than filler', () => {
  assert.ok(matchPercent(target, c(2, 3, 4)).percent > 80)
  assert.ok(matchPercent(target, c(5, 6)).percent < 20)
})

test('a different UV filter doing the same job earns partial credit and is reported as similar', () => {
  const other = [{ id: 90, inci_name: 'Homosalate' }, { id: 91, inci_name: 'Ethylhexyl Salicylate' }, { id: 4, inci_name: 'Niacinamide' }]
  const r = matchPercent(target, other)
  assert.ok(r.percent >= 50 && r.percent < 100, `got ${r.percent}`)
  assert.deepEqual(r.similarActives.map((i) => i.inci_name), ['Butyl Methoxydibenzoylmethane', 'Octocrylene'])
  assert.equal(r.missingActives.length, 0)
  assert.equal(SIMILAR_CREDIT, 0.7)
})

test('a product with no matching actives scores low and lists what it misses', () => {
  const r = matchPercent(target, [{ id: 5, inci_name: 'Glycerin' }, { id: 99, inci_name: 'Shea Butter' }])
  assert.ok(r.percent < 15)
  assert.equal(r.missingActives.length, 3)
})

test('families, different product type discount, empty target', () => {
  assert.equal(familyOf('Uvinul A Plus'), 'UV filter')
  assert.equal(familyOf('Ceramide NP'), 'ceramide')
  assert.equal(familyOf('Glycerin'), null)
  assert.ok(matchPercent(target, c(2, 3, 4), { sameCategory: false }).percent < matchPercent(target, c(2, 3, 4)).percent)
  assert.equal(matchPercent([], c(1)).percent, 0)
})
