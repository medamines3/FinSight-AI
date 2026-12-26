import assert from 'node:assert/strict'
import { calc, calcYearProjection, DEFAULT_RATES } from '../app/src/lib/finance.ts'

const [, base] = DEFAULT_RATES
assert.deepEqual(DEFAULT_RATES.map(r => calc(r)[6]), [1492000,1136000,454000])
assert.equal(calcYearProjection(base, 2026)[6], 1000000)
assert.equal(calcYearProjection(base, 2028)[0], 5408000)
assert.equal(calc(base)[7].toFixed(2), '21.85')
assert.equal(calc([4,2,3,5,2])[6],1096000)
assert.equal(calc(base,[6000000,1800000,1200000,400000,600000])[6],2176000)
console.log('Finance checks passed')
