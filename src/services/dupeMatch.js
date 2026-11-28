// How closely does a candidate product copy the target's formula? Pure — no network.
//
//   actives (75%) → the target's hero actives the candidate also has, weighted by label position.
//                   Same ingredient = full credit. A different ingredient doing the same job
//                   (another UV filter, another ceramide, another vitamin C…) = 70% credit.
//   formula (25%) → the rest of the target's list the candidate also has.
// 100% = the candidate contains everything the target does. Water is ignored (every product has it).
import { positionWeight } from './scoring.js'

const IGNORE = new Set(['aqua', 'water', 'eau'])
export const SIMILAR_CREDIT = 0.7

// Ingredients that do the same job, whatever their name.
const FAMILIES = [
  ['UV filter', /avobenzone|butyl methoxydibenzoylmethane|octocrylene|homosalate|octisalate|ethylhexyl salicylate|methoxycinnamate|benzophenone|oxybenzone|uvinul|tinosorb|triazine|triazone|bemotrizinol|bisoctrizole|methylene bis|drometrizole|ensulizole|ecamsule|diethylamino hydroxybenzoyl|zinc oxide|titanium dioxide|suncat|parsol|mexoryl/i],
  ['ceramide', /ceramide|phytosphingosine|sphingolipid/i],
  ['hyaluronic acid', /hyaluron/i],
  ['vitamin C', /ascorb/i],
  ['retinoid', /retinol|retinal|retinoate|bakuchiol/i],
  ['peptide', /peptide|matrixyl|argireline|hexapeptide/i],
  ['AHA', /glycolic|lactic acid|mandelic|gluconolactone/i],
  ['BHA', /salicylic/i],
]

export const familyOf = (name) => FAMILIES.find(([, re]) => re.test(String(name ?? '')))?.[0] ?? null
const isActive = (i) => Boolean(i.is_active) || familyOf(i.inci_name) === 'UV filter' || familyOf(i.inci_name) === 'ceramide'

// target: [{ id, inci_name, is_active, position }]; candidate: [{ id, inci_name }]
export function matchPercent(target, candidate, { sameCategory = true } = {}) {
  const list = target.filter((i) => !IGNORE.has(String(i.inci_name ?? '').toLowerCase().trim()))
  if (!list.length) return { percent: 0, similarActives: [], missingActives: [] }

  const have = new Set(candidate.map((c) => c.id))
  const haveFamilies = new Set(candidate.map((c) => familyOf(c.inci_name)).filter(Boolean))

  const credit = (i, allowSimilar) => {
    if (have.has(i.id)) return 1
    const fam = allowSimilar ? familyOf(i.inci_name) : null
    return fam && haveFamilies.has(fam) ? SIMILAR_CREDIT : 0
  }
  const weighted = (items, allowSimilar) => {
    let total = 0
    let got = 0
    for (const i of items) {
      const w = positionWeight(i.position)
      total += w
      got += w * credit(i, allowSimilar)
    }
    return total ? got / total : null
  }

  const actives = list.filter(isActive)
  const activeScore = weighted(actives, true)
  const formulaScore = weighted(list, false)
  let score = activeScore == null ? formulaScore : 0.75 * activeScore + 0.25 * formulaScore
  if (!sameCategory) score *= 0.75

  return {
    percent: Math.max(0, Math.min(100, Math.round(score * 100))),
    similarActives: actives.filter((i) => !have.has(i.id) && credit(i, true) > 0),
    missingActives: actives.filter((i) => credit(i, true) === 0),
  }
}
