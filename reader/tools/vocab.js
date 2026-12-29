// 앱과 같은 방식(Intl.Segmenter)으로 책에 나오는 단어만 모은다. 사용: node vocab.js <data_dir> > vocab.json
const fs = require('fs'), D = process.argv[2], V = {};
const add = (l, t) => { const o = V[l] = V[l] || {}; for (const x of new Intl.Segmenter(l === 'yue' ? 'zh-HK' : l, {granularity: 'word'}).segment(t)) if (x.isWordLike && !/^[\d.,]+$/.test(x.segment)) o[x.segment] = (o[x.segment] || 0) + 1; };
for (const f of fs.readdirSync(D + '/stories')) for (const e of Object.values(JSON.parse(fs.readFileSync(D + '/stories/' + f)))) e.p.forEach(p => add(f.slice(0, -5), p));
for (const c of JSON.parse(fs.readFileSync(D + '/classics/index.json'))) for (const x of JSON.parse(fs.readFileSync(D + '/classics/' + c.id + '.json')).ch) x.p.forEach(p => add(c.l, p));
process.stdout.write(JSON.stringify(V));
