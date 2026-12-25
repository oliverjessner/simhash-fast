import { readFileSync } from 'node:fs'

const load = path => JSON.parse(readFileSync(path))
const current = load('bench/results/quick.json')
const previous = load(process.argv[2] ?? 'bench/reference/quick.json')
console.log('## SimHash performance comparison\n')
for (const { metadata: m } of [previous, current]) {
  console.log('- ' + [m.commit.slice(0, 7), m.cpu, m.os, m.node].join(' · '))
}
console.log('\nChanges are relative to @biu on each machine. Investigate declines on controlled hardware.\n')
console.log('| Dataset | Input | Mode | Previous × | Current × | Relative change |')
console.log('| --- | ---: | --- | ---: | ---: | ---: |')
for (const row of current.rows) {
  if (!['compatible', 'packed'].includes(row.name)) continue
  function ratio({ rows }) {
    const rate = name => rows.find(r => r.dataset === row.dataset && r.size === row.size &&
      r.operation === row.operation && r.name === name).ops
    return rate(row.name) / rate('@biu')
  }
  const a = ratio(previous)
  const b = ratio(current)
  console.log('| ' + [row.dataset, row.size, row.name, a.toFixed(2), b.toFixed(2),
    ((b / a - 1) * 100).toFixed(1) + '%'].join(' | ') + ' |')
}
