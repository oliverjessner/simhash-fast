import npm from '@biu/simhash'
import git from 'simhash-upstream'
import { fixture, sizes } from './data.js'
import { measure, save } from './measure.js'

const config = { mode: 'baseline', rounds: 5, targetMs: 8 }
const rows = []
for (const size of sizes) {
  const { tokens } = fixture('english', size)
  rows.push(...measure([npm, git].map((api, i) => ({
    name: i ? 'github' : '@biu', operation: 'hash', tokenCount: size,
    run: () => api.simhash(tokens).charCodeAt(1)
  })), config, { dataset: 'english', size }))
}
save(config, rows)
console.table(rows.map(({ name, size, ops, medianMs }) => ({ name, size, ops, medianMs })))
