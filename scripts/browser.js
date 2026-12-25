import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { hashBatch, simhash } from '../index.js'

test('unbundled core runs offline in Chromium and agrees with Node', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  t.diagnostic('Chromium ' + browser.version())
  const page = await browser.newPage()
  const requests = []
  page.on('request', request => requests.push(request.url()))
  await page.context().setOffline(true)
  const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  const docs = ['Olá Nürnberg', '你好日本語', '🦊 🌐', '', 'A\u0308', 'Ä']
  const result = await page.evaluate(async ({ source, docs }) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const api = await import(url)
    URL.revokeObjectURL(url)
    const pairs = api.hashBatch(docs, { packed: true })
    return {
      pairs, same: api.isSimilar(pairs[4], pairs[5], 1),
      distance: api.hammingPacked([0, 0], [0xffffffff, 0xffffffff]),
      legacy: api.simhash(['case15', 'Ä', '🌐'])
    }
  }, { source, docs })
  assert.deepEqual(result, { pairs: hashBatch(docs, { packed: true }), same: true,
    distance: 64, legacy: simhash(['case15', 'Ä', '🌐']) })
  assert.deepEqual(requests.filter(url => !url.startsWith('blob:')), [])
})
