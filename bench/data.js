// Original, fictional news copy and synthetic inputs. All fixtures are MIT licensed.
const samples = {
  english: 'Crews reopen the north bridge after a week of repairs. The first tram crossed the river at dawn on Tuesday. Inspectors say cyclists can use the path again this afternoon.',
  german: 'Nach einer Woche Bauzeit ist die Brücke wieder offen. Die erste Straßenbahn überquerte am Dienstagmorgen den Fluss. Am Nachmittag soll auch der Radweg wieder frei sein.',
  chinese: '市 内 新 的 图 书 馆 今 天 开 放 读 者 可 以 在 这 里 借 书',
  japanese: '市 立 図 書 館 が 今 日 開 館 し た 本 を 借 り る こ と が で き る',
  unicode: 'Olá naïve e\u0301 Ελληνικά القاهرة 👩🏽‍💻 नमस्ते 🦊 🧑‍🚀 한국어 🌙',
  code: 'export function first(items) { return items.find(value => value.ready) ?? null }',
  rss: '<item> <title>Late ferry restored</title> <description>Friday night trips resume between the two islands.</description> </item>',
  repeated: 'harbor',
  unique: 'parcel',
  weighted: 'title lead author body update correction weather east west',
  near: 'Crews reopen the north bridge after a week of repairs. The first tram crossed the river at dawn on Wednesday. Inspectors say cyclists can use the path again this afternoon.',
  worst: '🧪'.repeat(64) + 'x'
}

export const datasets = Object.keys(samples)
export const sizes = [1, 10, 100, 1000, 10000, 100000]
export const seed = 0x51a7

export function random(initial = seed) {
  let state = initial
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0)
}

export function fixture(name, size) {
  const next = random()
  const words = samples[name].split(' ')
  const strings = Array.from({ length: size }, (_, i) =>
    name === 'unique' || name === 'worst' ? words[0] + i + '-' + next() : words[i % words.length])
  const tokens = strings.map(text => ({ text, weight: name === 'weighted' ? (next() % 101) / 17 : 1 }))
  return { tokens, strings, text: strings.join(['chinese', 'japanese'].includes(name) ? '' : ' ') }
}
