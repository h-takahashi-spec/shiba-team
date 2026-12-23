// gas/Code.gs を変更したら `node tools/build-demo.mjs` でデモに反映します（本番には不要）
import fs from 'node:fs';
const r = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
fs.writeFileSync(new URL('../assets/demo-backend.js', import.meta.url), `/* 自動生成：tools/build-demo.mjs。デモ専用 */
${r('tools/shim.js')}
window.createDemo = store => { const g = makeGas(store);
  const api = new Function(...Object.keys(g), ${JSON.stringify(r('gas/Code.gs') + '\nreturn { setup, doPost };')})(...Object.values(g));
  return { setup: api.setup, call: req => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(req) } }).text) }; };
`);
