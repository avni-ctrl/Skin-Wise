import test from 'node:test'
import assert from 'node:assert/strict'
import { parseIntent } from '../src/services/searchIntent.js'
import { buyLinks } from '../src/services/retailers.js'

test('parses a need into category + skin type', () => {
  const i = parseIntent('Face wash for oily skin')
  assert.equal(i.category, 'Cleanser'); assert.equal(i.skinType, 'oily'); assert.deepEqual(i.words, [])
})
test('sunscreen for acne', () => {
  const i = parseIntent('sunscreen for acne')
  assert.equal(i.category, 'Sunscreen'); assert.equal(i.concern, 'acne')
})
test('brand words kept', () => {
  assert.deepEqual(parseIntent('cetaphil cleanser').words, ['cetaphil'])
})
test('buy links are encoded retailer searches', () => {
  const l = buyLinks({ name: 'Gentle Cleanser', brand: { name: 'Cetaphil' } })
  assert.equal(l.length, 4); assert.ok(l[0].href.includes('Cetaphil%20Gentle%20Cleanser'))
})
