import { readFileSync, writeFileSync } from 'node:fs'

const files = ['llms.txt', 'docs/api.md', 'docs/examples.md', 'docs/agent-integration.md',
  'docs/cli.md', 'docs/architecture.md', 'docs/migration.md', 'docs/accuracy.md', 'docs/benchmarks.md']
const sections = files.map(file => {
  const content = readFileSync(file, 'utf8').trim()
  if (!file.startsWith('docs/')) return content
  return content.replace(/\]\((?!https?:)([^)]+)\)/g, (_, path) =>
    '](' + (path.startsWith('../') ? path.slice(3) : 'docs/' + path) + ')')
})
writeFileSync('llms-full.txt', sections.join('\n\n---\n\n') + '\n')
