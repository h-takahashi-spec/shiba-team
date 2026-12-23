let dirty = false; window.isDirty = () => dirty;
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
const main = $('main');
const act = (btn, label, action, q, msg) => busy(btn, label, async () => { S = await api(action, q); dirty = false; render(); toast(msg); });

function hero() {
  const dogs = [['sit', 'black', '#3B7DC4'], ['happy', 'red', '#D94B4B'], ['sit', 'white', '#2F8F6B']];
  return h('section', { class: 'hero' }, h('div', null, h('p', { class: 'course' }, S?.settings.courseTitle || 'HCI授業 最終課題'), h('h1', null, '未来のプロダクトを、', h('br'), 'ひとりでも、みんなでも。'),
    h('p', null, '自由に考えたHCIプロダクトの「取扱説明書」と、それが登場する「創作」をつくって、最後の授業で発表します。')), h('div', { class: 'trio' }, dogs.map(([pose, coat, band]) => Shiba.svg({ pose, coat, band }))));
}

function startCards() {
  const make = (kind) => { const g = kind === 'group', b = h('button', { class: 'btn' }, g ? 'グループをつくる' : 'ひとりではじめる');
    const f = h('form', { onsubmit: e => { e.preventDefault(); act(b, '作成中…', 'createTeam', { ...vals(f), kind }, 'チームができました！'); } },
      field('チーム名', input('name', '', { required: true, maxLength: 40 }), 'あとから変えられます'), g ? check('recruiting', false, 'メンバーを募集する', '募集しない場合は、合言葉を知っている人だけが入れます') : null, b); return f; };
  const jb = h('button', { class: 'btn' }, '参加する');
  const jf = h('form', { onsubmit: e => { e.preventDefault(); act(jb, '参加中…', 'joinTeam', vals(jf), 'グループに入りました！'); } }, field('合言葉', input('code', '', { required: true, autocomplete: 'off', autocapitalize: 'characters' }), 'グループの人に教えてもらってください'), jb);
  return h('section', null, h('h2', null, 'つくり方をえらぶ'), h('p', null, 'ひとりでも、グループでも、好きな方で大丈夫です。あとから変えることもできます。'), h('div', { class: 'choices' },
    card({}, Shiba.svg({ pose: 'sit', coat: 'white', band: '#2F8F6B' }), h('h3', null, 'ひとりでつくる'), make('solo')),
    card({}, h('div', { class: 'pair' }, Shiba.svg({ pose: 'happy' }), Shiba.svg({ pose: 'sit', coat: 'black', band: '#3B7DC4' })), h('h3', null, 'グループをつくる'), make('group')),
    card({}, Shiba.svg({ pose: 'run', coat: 'sesame', band: '#8A5CB8' }), h('h3', null, '合言葉で参加する'), jf)));
}

function myTeam(t) {
  const st = S.settings, group = t.kind === 'グループ', save = h('button', { class: 'btn' }, '保存する'), note = h('span', { class: 'unsaved', hidden: true }, '保存していない変更があります');
  const status = (key, label, due) => {
    const pic = h('div', { class: 'pic' }, Shiba.status(t[key], t.id)), sel = select(key, st.statuses, t[key]);
    sel.addEventListener('change', () => pic.replaceChildren(Shiba.status(sel.value, t.id)));
    return h('div', { class: 'status' }, pic, h('div', null, field(label + 'の状況', sel), due ? h('p', { class: 'hint' }, '締切 ' + dueText(due)) : null)); };
  const f = h('form', { oninput: () => { dirty = true; note.hidden = false; }, onsubmit: e => {
    e.preventDefault(); const v = vals(f), patch = {}, roles = {};
    for (const [k, x] of Object.entries(v)) { if (k.startsWith('role:')) { const m = t.members.find(m => m.uid === k.slice(5)); if (m.role !== x) roles[m.uid] = x; } else if (String(t[k] ?? '') !== String(x)) patch[k] = x; }
    act(save, '保存中…', 'saveTeam', { patch, roles }, '保存しました！');
  } },
    h('h3', null, '提出状況'), h('div', { class: 'statuses' }, status('manualStatus', '取扱説明書', st.manualDue), status('creativeStatus', '創作', st.creativeDue)),
    h('p', null, h('a', { class: 'btn sub', href: 'works.html#submit' }, '作品ひろばで提出する'), ' 提出すると、状況は自動で「提出済」になります。'),
    h('h3', null, 'プロダクト'), field('チーム名', input('name', t.name, { required: true, maxLength: 40 })), field('プロダクト名', input('product', t.product, { maxLength: 80 })),
    field('プロダクトの概要', area('overview', t.overview, { rows: 6, maxLength: 3000 }), 'だれが、どんな場面で、どう使うもの？　いまの技術と違うところは？'), field('創作の形式', select('format', st.formats, t.format)),
    h('h3', null, group ? 'メンバーと役割分担' : 'ひとりで制作中'),
    group ? [h('p', null, 'だれが何を担当するか、全員分を書いてください。'), h('ul', { class: 'members' }, t.members.map(m => h('li', null, Shiba.of(m.uid), h('div', null, field(m.name + (m.me ? '（自分）' : ''), input('role:' + m.uid, m.role, { maxLength: 100, placeholder: '例：脚本、取扱説明書のデザイン' })), m.role ? null : h('p', { class: 'need' }, '役割がまだ書かれていません'))))),
      h('p', { class: 'code' }, '参加用の合言葉 ', h('strong', null, t.code), h('small', null, `いっしょにつくる人に伝えてください（${t.members.length} / ${st.maxMembers}人）`)),
      check('recruiting', t.recruiting, 'メンバーを募集する', 'クラスのだれでも参加できるようになります'), field('募集メッセージ', input('recruitNote', t.recruitNote, { maxLength: 200 })),
    ] : h('p', null, 'だれかと組みたくなったら、グループに切り替えられます。'),
    st.gallery === '一般公開' ? check('publicOk', t.publicOk, '作品をクラスの外にも公開してよい', 'チーム名・プロダクトの情報・作品が、ログインしていない人にも見えます。氏名は出ません。') : null,
    h('div', { class: 'savebar' }, save, note));
  const kb = t.members.length === 1 ? h('button', { class: 'btn sub', onclick: () => { if (dirty) return toast('先に変更を保存してください。', true); act(kb, '変更中…', 'saveTeam', { patch: { kind: group ? 'ソロ' : 'グループ' } }, '切り替えました！'); } }, group ? 'ソロに切り替える' : 'グループに切り替える') : null;
  const lb = h('button', { class: 'link', onclick: () => { if (confirm(t.members.length === 1 ? 'このチームは解散になります。よろしいですか？' : 'このチームを抜けますか？')) act(lb, '処理中…', 'leaveTeam', {}, 'チームを抜けました'); } }, t.members.length === 1 ? 'チームを解散する' : 'チームを抜ける');
  return card({ class: 'mine' }, peek(t.id), h('h2', null, t.name, h('span', { class: 'kind' }, t.kind)), f, h('div', { class: 'teamops' }, kb, lb));
}

function others() {
  const free = !S.me.teamId, list = S.teams.filter(t => !t.mine).sort((a, b) => b.recruiting - a.recruiting);
  return h('section', null, h('h2', null, 'みんなのチーム'), list.length ? h('div', { class: 'grid' }, list.map(t => {
    const b = h('button', { class: 'btn', onclick: () => act(b, '参加中…', 'joinTeam', { teamId: t.id }, 'グループに入りました！') }, 'このグループに入る'), can = t.recruiting && t.members.length < S.settings.maxMembers;
    return card({ class: 'team' }, h('div', { class: 'pack' }, t.members.map(m => Shiba.of(m.uid))), h('h3', null, t.name, h('span', { class: 'kind' }, t.kind)), t.product ? h('p', { class: 'product' }, t.product) : null,
      h('p', { class: 'overview' }, t.overview || 'プロダクトはこれから考えます'), h('p', { class: 'hint' }, t.members.map(m => m.name + (m.role && t.kind === 'グループ' ? `（${m.role}）` : '')).join('、')),
      can ? h('div', { class: 'recruit' }, h('p', null, h('b', null, 'メンバー募集中 '), t.recruitNote), free ? b : null) : null); })) : empty('sleep', 'まだほかのチームはありません。'));
}
const empty = (pose, text) => h('div', { class: 'empty' }, Shiba.svg({ pose }), h('p', null, text));
function seekers() { return S.seekers.length ? h('section', null, h('h2', null, '仲間をさがしています'), h('div', { class: 'grid' }, S.seekers.map(p => card({ class: 'seeker' }, Shiba.of(p.uid, 'happy'), h('div', null, h('h3', null, p.name), p.dept ? h('p', { class: 'hint' }, p.dept) : null, p.skills ? h('p', null, '得意：' + p.skills) : null, p.interest ? h('p', null, p.interest) : null))))) : null; }
function profile() {
  const b = h('button', { class: 'btn' }, '登録情報を保存'), f = h('form', { oninput: () => { dirty = true; }, onsubmit: e => { e.preventDefault(); act(b, '保存中…', 'saveProfile', vals(f), '保存しました！'); } }, h('p', null, '学籍番号：' + S.me.sid), profileFields(S.me), b);
  return h('details', { class: 'card' }, h('summary', null, '自分の登録情報を見る・直す'), f);
}
function render() {
  who(); const mine = S && S.teams.find(t => t.mine);
  main.replaceChildren(...(S ? [mine ? myTeam(mine) : hero(), mine ? null : startCards(), seekers(), others(), profile()].filter(Boolean) : [h('div', { class: 'welcome' }, hero(), authView(() => { render(); scrollTo(0, 0); }))]));
}
async function start() {
  dirty = false; if (!token) { S = null; return render(); }
  main.replaceChildren(loading());
  try { S = await api('state'); render(); } catch (e) {
    if (e.code === 'AUTH') { S = null; render(); } else main.replaceChildren(empty('sleep', e.message), h('button', { class: 'btn center', onclick: start }, 'もう一度読み込む'));
  }
}
shell('team'); start();
