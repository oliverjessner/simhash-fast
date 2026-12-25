import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

for (const file of ['README.md', 'docs/api.md', 'docs/examples.md', 'docs/migration.md', 'docs/agent-integration.md']) {
  test(file + ' examples run without hidden setup', () => {
    const source = readFileSync(file, 'utf8')
    const blocks = [...source.matchAll(/```(js|cjs)\n([^]*?)```/g)]
    assert.ok(blocks.length > 0)
    for (const [, language, code] of blocks) {
      const mode = language === 'js' ? 'module' : 'commonjs'
      const output = execFileSync(process.execPath, ['--input-type=' + mode, '-e', code], { encoding: 'utf8' })
      assert.ok(output.trim(), code)
      if (file === 'README.md') {
        const expected = [...code.matchAll(/\/\/ (.+)$/gm)].map(match => match[1])
        if (expected.length) assert.equal(output.replace(/\s/g, ''), expected.join('').replace(/\s/g, ''))
      }
    }
  })
}
