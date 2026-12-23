const main = $('main'); let filter = 'all', dirty = false; window.isDirty = () => dirty;
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
const CAT = { manual: '取扱説明書', creative: '創作' };
const empty = (pose, text, ...k) => h('div', { class: 'empty' }, Shiba.svg({ pose }), h('p', null, text), ...k);
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
const yt = u => (u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const teamOf = w => S.teams.find(t => t.id === w.teamId) || { id: w.teamId, name: '' };

function thumb(w) {
  const dog = () => Shiba.of(w.teamId, w.category === 'manual' ? 'sit' : 'happy');
  const src = w.type === 'link' ? yt(w.url) && `https://i.ytimg.com/vi/${yt(w.url)}/hqdefault.jpg` : !DEMO && w.fileId && `https://drive.google.com/thumbnail?id=${encodeURIComponent(w.fileId)}&sz=w800`;
  const box = h('div', { class: 'thumb ' + w.category }); if (!src) { box.append(dog()); return box; }
  box.append(h('img', { src, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: () => box.replaceChildren(dog()) })); return box;
}
function openWork(w) {
  const t = teamOf(w), v = yt(w.url), src = v ? `https://www.youtube-nocookie.com/embed/${v}` : !DEMO && w.type === 'file' && w.fileId ? `https://drive.google.com/file/d/${encodeURIComponent(w.fileId)}/preview` : '';
  const d = h('dialog', { 'aria-label': w.title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, h('div', { class: 'viewer' }, h('button', { class: 'btn sub close', onclick: () => d.close() }, '閉じる'),
    h('p', { class: 'hint' }, `${CAT[w.category]}　${t.name}`), h('h2', null, w.title), src ? h('iframe', { src, title: w.title, allowFullscreen: true }) : null, w.note ? h('p', { class: 'overview' }, w.note) : null,
    DEMO && w.type === 'file' ? h('p', { class: 'need' }, `デモではファイルの中身は保存されません（${w.fileName}）`) : h('p', null, h('a', { class: 'btn', href: w.url, target: '_blank', rel: 'noopener noreferrer' }, w.type === 'file' ? `ファイルを開く（${fmtSize(w.size)}）` : 'リンク先を開く')),
    t.product ? [h('h3', null, t.product), h('p', { class: 'overview' }, t.overview)] : null));
  document.body.append(d); d.showModal();
}
const workCard = w => h('article', { class: 'card work' }, h('button', { class: 'cover', onclick: () => openWork(w) }, thumb(w), h('span', { class: 'cat ' + w.category }, CAT[w.category]), h('span', { class: 'wtitle' }, w.title), h('span', { class: 'wteam' }, teamOf(w).name)));

function submit(t) {
  const st = S.settings, b = h('button', { class: 'btn' }, '提出する'), how = h('div');
  const file = h('input', { type: 'file', name: 'file', required: true }), url = input('url', '', { type: 'url', required: true, placeholder: 'https://' });
  const drop = h('div', { class: 'drop', ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) { file.files = e.dataTransfer.files; dirty = true; } } },
    Shiba.svg({ pose: 'happy' }), field('ファイル', file, `ここにドロップもできます。1つ${st.maxMb}MBまで。複数あるときは1つずつ、または ZIP にまとめてください。`));
  const setHow = m => how.replaceChildren(m === 'file' ? drop : field('作品のURL', url, 'YouTube、Googleドライブ、ゲームの公開ページなど。見る人が開ける共有設定になっているか確認してください。'));
  const radio = (name, value, label, on, fn) => h('label', { class: 'pill' }, h('input', { type: 'radio', name, value, checked: on, onchange: fn }), h('span', null, label));
  setHow('file');
  const f = h('form', { oninput: () => { dirty = true; }, onsubmit: e => { e.preventDefault(); const v = vals(f), base = { category: v.category, title: v.title, note: v.note };
    const x = v.how === 'file' ? file.files[0] : null; if (x && x.size > st.maxMb * 1048576) return toast(`このファイルは${fmtSize(x.size)}あります。${st.maxMb}MBを超えるものはURLで提出してください。`, true); if (x && !x.size) return toast('ファイルの中身が空のようです。確認してください。', true);
    busy(b, x ? 'アップロード中… この画面を閉じないでください' : '送信中…', async () => {
      if (x) { const data = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => ng(Error('ファイルを読み込めませんでした。')); r.readAsDataURL(x); });
        S = await api('upload', { ...base, fileName: x.name, mime: x.type, data }); } else S = await api('addLink', { ...base, url: v.url });
      dirty = false; const warn = S.warning; render(); toast(warn || '提出できました！おつかれさまです！', !!warn); }); } },
    h('fieldset', null, h('legend', null, '提出するもの'), radio('category', 'manual', CAT.manual, true), radio('category', 'creative', CAT.creative)),
    h('fieldset', null, h('legend', null, '提出のしかた'), radio('how', 'file', 'ファイル', true, () => setHow('file')), radio('how', 'link', 'URL', false, () => setHow('link'))), how,
    field('作品のタイトル', input('title', '', { required: true, maxLength: 80 })), field('ひとこと説明', area('note', '', { maxLength: 1000 })), b);
  const mine = S.works.filter(w => w.teamId === t.id);
  const list = cat => { const ws = mine.filter(w => w.category === cat), due = st[cat + 'Due']; return h('div', null, h('h3', null, CAT[cat]), due ? h('p', { class: 'hint' }, '締切 ' + dueText(due)) : null,
    ws.length ? h('ul', { class: 'subs' }, ws.map(w => { const x = h('button', { class: 'link', 'aria-label': w.title + 'を削除', onclick: () => { if (confirm(`「${w.title}」を削除しますか？`)) busy(x, '削除中…', async () => { S = await api('deleteWork', { workId: w.id }); render(); toast('削除しました'); }); } }, '削除');
      return h('li', null, h('button', { class: 'link title', onclick: () => openWork(w) }, w.title), h('small', null, w.createdAt.slice(5, 16) + (w.late ? '　締切後の提出' : '')), x); })) : h('p', { class: 'none' }, Shiba.of(t.id, 'sleep'), 'まだ提出がありません')); };
  return h('section', { id: 'submit', class: 'two' }, card({}, peek(t.id), h('h2', null, '作品を提出する'), f), card({ class: 'progress' }, h('h2', null, t.name + ' の提出物'), list('manual'), list('creative')));
}
function gallery() {
  const ws = S.works.filter(w => filter === 'all' || w.category === filter).reverse(), pill = (v, t) => h('button', { class: 'tab', 'aria-pressed': String(filter === v), onclick: () => { filter = v; $('#gallery').replaceWith(gallery()); } }, t);
  return h('section', { id: 'gallery' }, h('h2', null, 'みんなの作品'), S.settings.gallery === '自分のチームのみ' ? h('p', null, 'ほかのチームの作品は、公開されるまで表示されません。') : null, h('div', { class: 'tabs' }, pill('all', 'すべて'), pill('manual', CAT.manual), pill('creative', CAT.creative)),
    ws.length ? h('div', { class: 'grid' }, ws.map(workCard)) : empty('sleep', 'まだ作品がありません。いちばん乗りはだれかな？'));
}
function render() {
  who(); const t = S.teams.find(t => t.mine), draft = dirty && $('#submit');
  const head = h('section', { class: 'hero small' }, h('div', null, h('p', { class: 'course' }, S.settings.courseTitle), h('h1', null, '作品ひろば'), h('p', null, '未来のプロダクトの取扱説明書と、そこから生まれた物語たち。')), h('div', { class: 'trio' }, Shiba.svg({ pose: 'run' }), Shiba.svg({ pose: 'walk', coat: 'black', band: '#3B7DC4' })));
  main.replaceChildren(head, !S.me ? card({ class: 'loginnote' }, h('p', null, '作品を提出する人は、先にログインしてください。'), h('a', { class: 'btn', href: 'index.html' }, 'ログイン・登録へ')) : draft || (t ? submit(t) : empty('sit', '提出するには、まずチームをつくるか参加してください（ひとりでもOK）。', h('a', { class: 'btn', href: 'index.html' }, 'チームのページへ'))), gallery());
}
async function start() {
  dirty = false; main.replaceChildren(loading());
  try { if (token) { try { S = await api('state'); } catch (e) { if (e.code !== 'AUTH') throw e; } } if (!token) S = await api('gallery'); render(); if (location.hash === '#submit') $('#submit')?.scrollIntoView(); }
  catch (e) { main.replaceChildren(empty('sleep', e.message, h('button', { class: 'btn', onclick: start }, 'もう一度読み込む'))); }
}
shell('works'); start();
