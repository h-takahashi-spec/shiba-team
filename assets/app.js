/* 共通：通信・ログイン・部品 */
const $ = s => document.querySelector(s);
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return e;
};
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* 保存できない環境 */ } } };
const API_URL = (window.SHIBA_CONFIG || {}).API_URL || '', DEMO = !API_URL, TOKEN = DEMO ? 'shiba.demo.token' : 'shiba.token:' + API_URL;
let token = store.get(TOKEN), S = null;

/* ---- デモ（API_URL が空のとき。サーバーと同じコードをブラウザ内で動かす） ---- */
let demo;
async function demoCall(req) {
  if (!demo) {
    await new Promise((ok, ng) => document.head.append(h('script', { src: 'assets/demo-backend.js', onload: ok, onerror: ng })));
    let data = {}; try { data = JSON.parse(store.get('shiba.demo.db')) || {}; } catch { /* 初回 */ }
    demo = createDemo(data); demo.data = data;
    if (!data.seeded) {
      demo.setup(); data.seeded = 1; const set = data.sheets['設定']; set[2][1] = 'SHIBA';
      const d = new Date(Date.now() + 28 * 864e5), day = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} 23:59`; set[4][1] = set[5][1] = day; set[6][1] = '一般公開';
      const go = (action, q) => demo.call({ action, ...q }).data;
      const reg = (sid, name, skills, interest, seeking) => { const r = go('register', { classCode: 'SHIBA', sid, name, pin: 'demo', dept: '情報メディア 3年', skills, interest, seeking }); r.uid = r.state.me.uid; return r; };
      const a = reg('D001', '小麦 さくら', 'イラスト、漫画'), b = reg('D002', '茶谷 げん', '文章、企画'), c = reg('D003', '黒田 まめ', 'Unity'); reg('D004', '白川 ゆき', '動画編集、音楽', '音で操作するものをつくってみたいです', true);
      const t = go('createTeam', { token: a.token, name: 'しっぽ翻訳研究所', kind: 'group', recruiting: true }).teams[0]; go('joinTeam', { token: b.token, teamId: t.id });
      go('saveTeam', { token: a.token, patch: { product: 'シッポーグ', overview: '気持ちに合わせて動く、装着型のしっぽ。言葉にしにくい感情を、まわりの人にそっと伝えます。', format: '漫画', manualStatus: 'ほぼ完成', recruitNote: '音をつくれる人がいるとうれしいです！', publicOk: true }, roles: { [a.uid]: '作画・取説デザイン', [b.uid]: '脚本・取説の文章' } });
      go('addLink', { token: a.token, category: 'manual', title: 'シッポーグ 取扱説明書 第1版', note: 'はじめてのしっぽ生活ガイド', url: 'https://example.com/manual' });
      go('createTeam', { token: c.token, name: 'まめ工房', kind: 'solo' }); go('saveTeam', { token: c.token, patch: { product: '夢の再生プレーヤー', overview: '昨夜の夢を、手のひらサイズの立体映像で見返せる装置。', format: 'ゲーム', publicOk: true } });
      go('addLink', { token: c.token, category: 'creative', title: 'ゆめのつづき', note: '夢の中を歩く短編ゲーム', url: 'https://example.com/game' });
    }
  }
  await new Promise(r => setTimeout(r, 250));
  const r = demo.call(req); store.set('shiba.demo.db', JSON.stringify(demo.data)); return r;
}

async function api(action, q = {}) {
  const req = { action, token, ...q }; let r;
  if (DEMO) r = await demoCall(req);
  else {
    try {
      // Content-Type を text/plain にして CORS の事前確認を避ける（Apps Script が対応していないため）
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req) });
      r = await res.json();
    } catch { throw Error('サーバーにつながりませんでした。通信環境を確認して、もう一度お試しください。'); }
  }
  if (!r.ok) { const e = Error(r.error); e.code = r.code; if (r.code === 'AUTH') setToken(null); throw e; }
  return r.data;
}
function setToken(t) { token = t; store.set(TOKEN, t); }

/* ---- 部品 ---- */
let toastTimer;
function toast(msg, bad) {
  $('.toast')?.remove(); clearTimeout(toastTimer);
  const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status' }, Shiba.svg({ pose: bad ? 'head' : 'happy' }), h('span', null, msg));
  document.body.append(t); toastTimer = setTimeout(() => t.remove(), bad ? 9000 : 4000);
}
/** ボタンを押せない状態にして処理し、失敗したら入力を残したままお知らせする */
async function busy(btn, label, fn) {
  if (btn.disabled) return; const kids = [...btn.childNodes]; btn.disabled = true; btn.replaceChildren(label);
  try { return await fn(); } catch (e) { if (e.code === 'AUTH') start(); toast(e.message, true); } finally { btn.disabled = false; btn.replaceChildren(...kids); }
}
const uidGen = (() => { let n = 0; return () => 'f' + ++n; })();
function field(label, input, hint) {
  const id = input.id = input.id || uidGen(); let hid = null;
  if (hint) { hid = id + 'h'; input.setAttribute('aria-describedby', hid); }
  return h('div', { class: 'field' }, h('label', { htmlFor: id }, label, input.required ? h('span', { class: 'req' }, '必須') : null), hint ? h('p', { class: 'hint', id: hid }, hint) : null, input);
}
const input = (name, value = '', p = {}) => h('input', { name, value, type: 'text', ...p });
const area = (name, value = '', p = {}) => h('textarea', { name, value, rows: 3, ...p });
const select = (name, opts, value) => h('select', { name }, opts.map(o => h('option', { value: o, selected: o === value }, o)));
const check = (name, checked, label, hint) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked }), h('span', null, label, hint ? h('small', null, hint) : null));
const card = (props, ...k) => h('section', { ...props, class: 'card ' + (props?.class || '') }, ...k);
const peek = seed => h('div', { class: 'peek' }, Shiba.of(seed, 'peek'));
const vals = f => { const o = Object.fromEntries(new FormData(f)); f.querySelectorAll('input[type=checkbox]').forEach(c => { o[c.name] = c.checked; }); return o; };
const loading = () => h('div', { class: 'loading', role: 'status' }, Shiba.svg({ pose: 'run' }), h('p', null, '読み込んでいます'));
const dueText = ms => { if (!ms) return ''; const d = new Date(ms), left = Math.ceil((ms - Date.now()) / 864e5);
  return d.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }) + (left < 0 ? '（締切を過ぎました）' : left <= 1 ? '（もうすぐ締切）' : `（あと${left}日）`); };

function profileFields(m = {}) {
  return [field('氏名', input('name', m.name, { required: true, maxLength: 40, autocomplete: 'name' })), field('学科・学年', input('dept', m.dept, { maxLength: 60 })),
    field('得意なこと', input('skills', m.skills, { maxLength: 200 }), '例：文章、イラスト、プログラミング、動画編集、調べもの'),
    field('やってみたいこと', area('interest', m.interest, { maxLength: 300, rows: 2 })),
    check('seeking', m.seeking, '「仲間をさがしています」に載せる', 'チェックしたときだけ、氏名・学科・得意なこと・やってみたいことがクラスの人に見えます。ひとりでつくる人や、もう組む人が決まっている人はそのままで大丈夫です。')];
}

/* 登録・ログイン画面。done() は成功後に呼ばれる */
function authView(done) {
  const box = h('div'); let mode = store.get('shiba.known') ? 'login' : 'register';
  const draw = () => {
    const isReg = mode === 'register';
    const tab = (m, t) => h('button', { type: 'button', class: 'tab', 'aria-pressed': String(mode === m), onclick: () => { mode = m; draw(); } }, t);
    const btn = h('button', { class: 'btn' }, isReg ? '登録する' : 'ログイン');
    const f = h('form', { onsubmit: e => { e.preventDefault(); busy(btn, '送信中…', async () => { const r = await api(mode, vals(f)); setToken(r.token); store.set('shiba.known', '1'); S = r.state; toast(isReg ? '登録できました！' : 'おかえりなさい！'); done(); }); } },
      isReg ? field('授業コード', input('classCode', '', { required: true, autocomplete: 'off' }), DEMO ? 'デモの授業コードは SHIBA です' : '授業でお知らせしたコードです') : null,
      field('学籍番号', input('sid', '', { required: true, autocomplete: 'username', autocapitalize: 'characters' }), isReg ? 'ほかの学生には表示されません' : null),
      field('暗証番号', input('pin', '', { type: 'password', required: true, minLength: 4, maxLength: 30, autocomplete: isReg ? 'new-password' : 'current-password' }), isReg ? '4文字以上で自分で決めてください。大学のパスワードなど、ほかで使っているものは使わないでください。' : '忘れたときは教員に知らせてください'),
      isReg ? profileFields() : null, btn);
    box.replaceChildren(h('div', { class: 'tabs' }, tab('register', 'はじめての人'), tab('login', 'ログイン')), f);
  };
  draw(); return card({ class: 'auth' }, peek('welcome-4'), box);
}

function shell(page) {
  const link = (href, t, on) => h('a', { href, 'aria-current': on ? 'page' : null }, t);
  document.body.prepend(h('header', { class: 'top' }, h('a', { class: 'brand', href: 'index.html' }, Shiba.svg({ pose: 'head' }), 'しばチーム'),
    h('nav', null, link('index.html', 'チーム', page === 'team'), link('works.html', '作品ひろば', page === 'works')), h('div', { id: 'who' })),
    DEMO ? h('p', { class: 'demo' }, 'デモモード：データはこのブラウザの中だけに保存されます ', h('button', { onclick: () => { store.set('shiba.demo.db', null); store.set(TOKEN, null); store.set('shiba.known', null); location.reload(); } }, '最初に戻す')) : '');
  const dogs = ['walk', 'sit', 'run', 'sleep', 'walk', 'happy'];
  document.body.append(h('footer', null, h('div', { class: 'parade' }, dogs.map((p, i) => Shiba.svg({ pose: p, coat: ['red', 'black', 'white', 'sesame', 'red', 'white'][i], band: ['#D94B4B', '#3B7DC4', '#2F8F6B', '#8A5CB8', '#E0679A', '#D94B4B'][i] })))));
}
function who() { $('#who').replaceChildren(...(S && S.me ? [h('span', null, S.me.name), h('button', { class: 'link', onclick: () => { if (window.isDirty?.() && !confirm('保存していない変更があります。ログアウトしますか？')) return; setToken(null); S = null; start(); } }, 'ログアウト')] : [])); }
