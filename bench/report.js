import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const pretty = number => number.toLocaleString('en-US', { maximumFractionDigits: 2 })
const ratio = number => number.toFixed(1) + '×'

export function summary({ metadata, rows }) {
  const { config, cpu, os, arch, node, date } = metadata
  const lines = [
    'Measured on ' + date.slice(0, 10) + ' with Node ' + node + ' on ' + cpu + ' (' + os + ', ' + arch + ').',
    'Hash rates are medians across ' + config.datasets.length + ' datasets, using the median of ' +
      config.rounds + ' rounds per dataset. Speedups are medians of paired ratios.',
    '',
    '| Tokens | @biu docs/s | GitHub docs/s | Compatible docs/s | vs @biu | v1 packed docs/s¹ |',
    '| ---: | ---: | ---: | ---: | ---: | ---: |'
  ]
  function median(xs) {
    const s = xs.toSorted((a, b) => a - b)
    return (s[Math.floor(s.length / 2)] + s[Math.floor((s.length - 1) / 2)]) / 2
  }
  for (const size of config.sizes) {
    const items = rows.filter(r => r.size === size && r.operation === 'hash')
    const rates = name => items.filter(r => r.name === name).map(r => r.ops)
    const values = ['@biu', 'github', 'compatible'].map(name => pretty(median(rates(name))))
    const ratios = rates('compatible').map((rate, i) => rate / rates('@biu')[i])
    lines.push('| ' + [pretty(size), ...values, ratio(median(ratios)), pretty(median(rates('v1-packed')))].join(' | ') + ' |')
  }
  lines.push('', '¹ v1 uses a different algorithm. Only the compatible column is a drop-in comparison.', '',
    '| Comparisons per round | @biu string pairs/s | Packed pairs/s | Speedup |',
    '| ---: | ---: | ---: | ---: |')
  for (const size of config.comparisons) {
    const rate = name => rows.find(r => r.operation === 'compare' && r.size === size && r.name === name).ops
    lines.push('| ' + [pretty(size), pretty(rate('@biu')), pretty(rate('packed')), ratio(rate('packed') / rate('@biu'))].join(' | ') + ' |')
  }
  lines.push('', 'Both comparison paths use the same 64 bits. Inputs are already encoded. Conversion and hashing are excluded.')
  return lines.join('\n')
}

export function report(result, update = false) {
  const { metadata, rows, size, skipped } = result
  mkdirSync('bench/results', { recursive: true })
  const base = 'bench/results/' + metadata.config.mode
  const keys = Object.keys(rows[0]).filter(k => k !== 'samples')
  const csv = [keys.join(','), ...rows.map(row => keys.map(k => JSON.stringify(row[k] ?? '')).join(','))]
  writeFileSync(base + '.csv', csv.join('\n') + '\n')
  const intro = summary(result)
  const md = ['# Benchmark results', '', intro, '', '## Configuration and package bytes', '', '```json',
    JSON.stringify({ metadata, size, skipped }, null, 2), '```', '',
    '## Detailed results', '',
    'Alternative algorithms have different features and widths. No speed ratios apply to them.', '',
    '| Dataset | Size | Task | Implementation | Ops/s | Tokens/s | Docs/s | Median ms | P95 ms | P99 ms |',
    '| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |']
  for (const r of rows) {
    const rates = [r.ops, r.tokensPerSecond, r.documentsPerSecond].map(n => n == null ? '—' : pretty(n))
    const times = [r.medianMs, r.p95Ms, r.p99Ms].map(n => n.toPrecision(4))
    md.push('| ' + [r.dataset, r.size, r.operation, r.name, ...rates, ...times].join(' | ') + ' |')
  }
  writeFileSync(base + '.md', md.join('\n') + '\n')
  console.log(intro)
  if (update) {
    if (metadata.config.mode !== 'full') throw new Error('Use full results for README')
    const source = readFileSync('README.md', 'utf8')
    const block = /<!-- bench:start -->[^]*?<!-- bench:end -->/
    if (!block.test(source)) throw new Error('Missing README benchmark markers')
    writeFileSync('README.md', source.replace(block, '<!-- bench:start -->\n' + intro + '\n<!-- bench:end -->'))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const modes = ['full', 'compare', 'standard', 'quick']
  const source = process.argv.includes('--reference') ? 'bench/reference/' : 'bench/results/'
  const mode = modes.find(m => process.argv.includes(m)) ?? modes.find(m => existsSync(source + m + '.json'))
  if (!mode) throw new Error('First run npm run bench')
  report(JSON.parse(readFileSync(source + mode + '.json')), process.argv.includes('--readme'))
}
