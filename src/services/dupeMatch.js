// How closely does a candidate product copy the target's formula? Pure — no imports from the network.
//
//   actives  (65%) → the target's hero actives (UV filters, niacinamide, ceramides…) that the candidate also has,
//                    weighted by where they sit on the target's label (earlier = more of it)
//   formula  (35%) → the rest of the target's list the candidate also has, same weighting
// 100% means the candidate contains everything the target does. Water is ignored (every product has it).
import { positionWeight } from './scoring.js'

const IGNORE = new Set(['aqua', 'water', 'eau'])
const key = (ing) => String(ing.inci_name ?? '').toLowerCase().trim()

// targetIngredients: [{ id, inci_name, is_active, position }]; candidateIds: Set of ingredient ids
export function matchPercent(targetIngredients, candidateIds, { sameCategory = true } = {}) {
  const list = targetIngredients.filter((i) => !IGNORE.has(key(i)))
  if (!list.length) return { percent: 0, missingActives: [] }

  const covered = (items) => {
    let total = 0
    let have = 0
    for (const i of items) {
      const w = positionWeight(i.position)
      total += w
      if (candidateIds.has(i.id)) have += w
    }
    return total ? have / total : null
  }

  const actives = list.filter((i) => i.is_active)
  const activeScore = covered(actives)
  const formulaScore = covered(list)
  let score = activeScore == null ? formulaScore : 0.65 * activeScore + 0.35 * formulaScore
  if (!sameCategory) score *= 0.75
  return {
    percent: Math.max(0, Math.min(100, Math.round(score * 100))),
    missingActives: actives.filter((i) => !candidateIds.has(i.id)),
  }
}
