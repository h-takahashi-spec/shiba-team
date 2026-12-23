/**
 * しばチーム：グループ管理・作品提出システム（サーバー側）
 * スプレッドシートに紐づいた Apps Script に貼り付け、setup() を1回実行してください。
 */

const STATUSES = ['未着手', '制作中', 'ほぼ完成', '提出済'];
const FORMATS = ['未定', '小説', 'アニメ・映像', '漫画', 'ゲーム', '音楽・音声', 'その他'];
const GALLERY_MODES = ['自分のチームのみ', 'クラス内', '一般公開'];
const SHARE_MODES = ['リンクを知っている全員', '大学ドメイン内', '共有しない'];

// key: プログラム内の名前 / 値: シートの見出し（見出しは変更しないでください。列の追加や並べ替えはOK）
const TABLES = {
  students: { sheet: '学生', cols: {
    uid: '内部ID', sid: '学籍番号', name: '氏名', dept: '学科・学年', skills: '得意なこと', interest: 'やってみたいこと',
    seeking: '仲間募集の表示', teamId: 'チームID', role: '役割分担', salt: 'salt', pinHash: '暗証番号（暗号化）',
    createdAt: '登録日時', updatedAt: '更新日時' } },
  teams: { sheet: 'チーム', cols: {
    id: 'チームID', name: 'チーム名', kind: '形態', recruiting: 'メンバー募集', recruitNote: '募集メッセージ', code: '合言葉',
    product: 'プロダクト名', overview: 'プロダクト概要', format: '創作の形式',
    manualStatus: '取扱説明書の状況', creativeStatus: '創作の状況', publicOk: '一般公開の同意',
    folderId: 'DriveフォルダID', createdAt: '作成日時', updatedAt: '更新日時', deleted: '解散' } },
  works: { sheet: '提出物', cols: {
    id: '提出物ID', teamId: 'チームID', teamName: 'チーム名（提出時）', category: '種別', title: 'タイトル', note: '説明',
    type: '形式', url: 'URL', fileId: 'ファイルID', fileName: 'ファイル名', mime: 'MIME', size: 'サイズ',
    uploader: '提出者', createdAt: '提出日時', deleted: '削除' } }
};
const SETTINGS_SHEET = '設定';
const OVERVIEW_SHEET = '教員用一覧';
const CATEGORY_LABEL = { manual: '取扱説明書', creative: '創作' };

/* ========== 初期設定・メニュー ========== */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🐕 しばチーム')
    .addItem('初期設定（最初に1回）', 'setup')
    .addItem('教員用一覧を更新', 'refreshOverview')
    .addItem('選択中の学生の暗証番号をリセット', 'resetPin')
    .addToUi();
}

/** 何度実行しても既存のデータは消えません */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (k) {
    const t = TABLES[k];
    if (ss.getSheetByName(t.sheet)) return;
    const heads = Object.keys(t.cols).map(function (c) { return t.cols[c]; });
    const sh = ss.insertSheet(t.sheet);
    sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold').setBackground('#f6d7b0');
    sh.setFrozenRows(1);
  });
  if (!ss.getSheetByName(SETTINGS_SHEET)) {
    const sh = ss.insertSheet(SETTINGS_SHEET);
    const rows = [
      ['項目', '値', '説明'],
      ['授業名', 'HCI授業 最終課題', 'サイトの見出しに表示されます'],
      ['授業コード', randomCode_(6), '学生が最初の登録で入力します。授業で伝えてください'],
      ['チーム上限人数', '5', '1チームの最大人数'],
      ['取扱説明書の締切', '', '例：2027/01/20 23:59（空欄なら締切表示なし。締切後も提出でき、「締切後」と記録されます）'],
      ['創作の締切', '', '例：2027/01/20 23:59'],
      ['作品の公開範囲', 'クラス内', GALLERY_MODES.join(' / ') + '。一般公開では、公開に同意したチームの作品だけが出ます'],
      ['ファイルの共有', SHARE_MODES[0], SHARE_MODES.join(' / ') + '。Driveに保存したファイルを見られる人'],
      ['ファイル上限MB', '30', '最大35。これより大きいものはURLで提出してもらいます'],
      ['名簿の学生のみ登録', 'いいえ', '「はい」にすると、「学生」シートに学籍番号を入れておいた人だけ登録できます']
    ].map(function (r) { return r.map(text_); });
    sh.getRange(1, 1, rows.length, 3).setValues(rows);
    sh.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#f6d7b0');
    sh.setFrozenRows(1);
    const rule = function (row, list) {
      sh.getRange(row, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).build());
    };
    rule(7, GALLERY_MODES); rule(8, SHARE_MODES); rule(10, ['はい', 'いいえ']);
  }
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('ROOT_FOLDER')) p.setProperty('ROOT_FOLDER', DriveApp.createFolder('しばチーム_提出物').getId());
  DB_ = {};
  writeOverview_();
  ss.toast('準備ができました。「設定」シートを確認してください。', '🐕 しばチーム');
}

function refreshOverview() { DB_ = {}; writeOverview_(); }

function resetPin() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== TABLES.students.sheet) { ui.alert('「学生」シートで、対象の学生の行を選んでから実行してください。'); return; }
  DB_ = {};
  const s = rows_('students').filter(function (r) { return r._row === sh.getActiveRange().getRow(); })[0];
  if (!s) { ui.alert('学生の行を選んでください。'); return; }
  if (ui.alert(s.name + ' さんの暗証番号をリセットしますか？', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  update_('students', s, { pinHash: '', salt: '' });
  ui.alert('リセットしました。学生に「はじめての人」から同じ学籍番号で登録し直してもらってください。チームなどの情報は残ります。');
}

/* ========== 入口 ========== */

function doGet() { return json_({ ok: true, data: 'しばチーム API は動いています' }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const a = ACTIONS.hasOwnProperty(req.action) ? ACTIONS[req.action] : null;
    if (!a) fail_('不明な操作です');
    DB_ = {};
    return json_({ ok: true, data: a.lock ? locked_(function () { return a.fn(req); }) : a.fn(req) });
  } catch (err) {
    if (err.isUser) return json_({ ok: false, error: err.message, code: err.code || '' });
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'サーバーで問題が起きました。少し待ってもう一度試し、直らなければ教員に知らせてください。', code: 'SERVER' });
  }
}

const ACTIONS = {
  register: { fn: register_, lock: true }, login: { fn: login_ }, state: { fn: state_ }, gallery: { fn: gallery_ },
  saveProfile: { fn: saveProfile_, lock: true }, createTeam: { fn: createTeam_, lock: true },
  joinTeam: { fn: joinTeam_, lock: true }, leaveTeam: { fn: leaveTeam_, lock: true }, saveTeam: { fn: saveTeam_, lock: true },
  addLink: { fn: addLink_, lock: true }, deleteWork: { fn: deleteWork_, lock: true },
  upload: { fn: upload_ } // ファイル保存に時間がかかるため、記録するときだけロックする
};

function locked_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('いま混み合っています。少し待ってもう一度お試しください。', 'BUSY');
  try { DB_ = {}; const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

/* ========== 登録・ログイン ========== */

function register_(q) {
  const set = settings_();
  if (str_(q.classCode, 40, '授業コード', true).toUpperCase() !== String(set['授業コード']).toUpperCase()) fail_('授業コードが違います。');
  const sid = sid_(q.sid), pin = pin_(q.pin);
  const prof = profile_(q);
  const old = rows_('students').filter(function (s) { return sid_(s.sid, true) === sid; })[0];
  if (old && old.pinHash) fail_('この学籍番号は登録済みです。「ログイン」から入ってください。');
  if (!old && set['名簿の学生のみ登録'] === 'はい') fail_('名簿にない学籍番号です。教員に確認してください。');
  const salt = Utilities.getUuid(), now = now_();
  const auth = { sid: sid, salt: salt, pinHash: hash_(pin, salt), updatedAt: now };
  let s;
  if (old) {
    s = update_('students', old, Object.assign({}, prof, auth, { uid: old.uid || id_('s'), createdAt: old.createdAt || now }));
  } else {
    s = insert_('students', Object.assign({ uid: id_('s'), teamId: '', role: '', createdAt: now }, prof, auth));
  }
  writeOverviewSafe_();
  return { token: token_(s), state: buildState_(s) };
}

function login_(q) {
  const sid = sid_(q.sid), cache = CacheService.getScriptCache(), key = 'fail_' + sid;
  const n = Number(cache.get(key) || 0);
  if (n >= 8) fail_('入力の間違いが続いたため、10分ほど待ってからお試しください。');
  const s = rows_('students').filter(function (r) { return sid_(r.sid, true) === sid; })[0];
  if (!s || !s.pinHash || hash_(String(q.pin || ''), s.salt) !== s.pinHash) {
    cache.put(key, String(n + 1), 600);
    fail_('学籍番号か暗証番号が違います。');
  }
  cache.remove(key);
  return { token: token_(s), state: buildState_(s) };
}

function auth_(q) {
  const p = String(q.token || '').split('.');
  const s = p.length === 3 && rows_('students').filter(function (r) { return r.uid && r.uid === p[0]; })[0];
  if (!s || !s.pinHash || Number(p[1]) < Date.now() || sign_(s, p[1]) !== p[2]) fail_('ログインし直してください。', 'AUTH');
  return s;
}
function token_(s) { const exp = String(Date.now() + 60 * 86400000); return s.uid + '.' + exp + '.' + sign_(s, exp); }
function sign_(s, exp) { return b64_(Utilities.computeHmacSha256Signature(s.uid + '|' + exp + '|' + s.pinHash, secret_())); }
function hash_(pin, salt) { return b64_(Utilities.computeHmacSha256Signature(salt + '|' + pin, secret_())); }
function b64_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function secret_() {
  const s = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!s) fail_('初期設定がまだです。教員に知らせてください。');
  return s;
}

function profile_(q) {
  return { name: str_(q.name, 40, '氏名', true), dept: str_(q.dept, 60, '学科・学年'), skills: str_(q.skills, 200, '得意なこと'),
    interest: str_(q.interest, 300, 'やってみたいこと'), seeking: q.seeking ? 'はい' : '' };
}
function saveProfile_(q) {
  const s = update_('students', auth_(q), Object.assign(profile_(q), { updatedAt: now_() }));
  writeOverviewSafe_();
  return buildState_(s);
}

/* ========== チーム ========== */

function teams_() { return rows_('teams').filter(function (t) { return t.id && !t.deleted; }); }
function members_(id) { return rows_('students').filter(function (s) { return s.teamId === id; }); }
function teamOf_(s) { return s.teamId ? teams_().filter(function (t) { return t.id === s.teamId; })[0] || null : null; }
function needTeam_(s) { return teamOf_(s) || fail_('まずチームをつくるか、参加してください（ひとりでもOK）。'); }
function needNoTeam_(s) { if (teamOf_(s)) fail_('すでにチームに入っています。移るときは、先にいまのチームを抜けてください。'); }
function uniqueName_(name, exceptId) {
  if (teams_().some(function (t) { return t.id !== exceptId && t.name === name; })) fail_('同じ名前のチームがあります。別の名前にしてください。');
}

function createTeam_(q) {
  const s = auth_(q); needNoTeam_(s);
  const name = str_(q.name, 40, 'チーム名', true); uniqueName_(name);
  const now = now_(), solo = q.kind !== 'group';
  const t = insert_('teams', { id: id_('t'), name: name, kind: solo ? 'ソロ' : 'グループ', recruiting: !solo && q.recruiting ? 'はい' : '',
    code: randomCode_(6), format: FORMATS[0], manualStatus: STATUSES[0], creativeStatus: STATUSES[0], createdAt: now, updatedAt: now });
  const me = update_('students', s, { teamId: t.id, role: solo ? 'すべて' : '' });
  writeOverviewSafe_();
  return buildState_(me);
}

function joinTeam_(q) {
  const s = auth_(q); needNoTeam_(s);
  let t;
  if (q.code) {
    const code = String(q.code).trim().toUpperCase();
    t = teams_().filter(function (x) { return x.code === code && x.kind === 'グループ'; })[0] || fail_('その合言葉のグループは見つかりませんでした。');
  } else {
    t = teams_().filter(function (x) { return x.id === q.teamId; })[0];
    if (!t || t.kind !== 'グループ' || !t.recruiting) fail_('このチームは、いまメンバーを募集していません。');
  }
  if (members_(t.id).length >= maxMembers_()) fail_('このチームは満員です。');
  const me = update_('students', s, { teamId: t.id, role: '' });
  writeOverviewSafe_();
  return buildState_(me);
}

function leaveTeam_(q) {
  const s = auth_(q), t = needTeam_(s);
  if (members_(t.id).length <= 1) {
    if (worksOf_(t.id).length) fail_('提出した作品が残っています。先に作品を削除するか、教員に相談してください。');
    update_('teams', t, { deleted: 'はい', updatedAt: now_() });
  }
  const me = update_('students', s, { teamId: '', role: '' });
  writeOverviewSafe_();
  return buildState_(me);
}

/** 画面で変更した項目だけが届くので、別々の項目を同時に編集しても上書きし合いません */
function saveTeam_(q) {
  const s = auth_(q), t = needTeam_(s), p = q.patch || {}, up = {}, mem = members_(t.id);
  const has = function (k) { return Object.prototype.hasOwnProperty.call(p, k); };
  if (has('name')) { up.name = str_(p.name, 40, 'チーム名', true); uniqueName_(up.name, t.id); }
  if (has('product')) up.product = str_(p.product, 80, 'プロダクト名');
  if (has('overview')) up.overview = str_(p.overview, 3000, 'プロダクト概要');
  if (has('recruitNote')) up.recruitNote = str_(p.recruitNote, 200, '募集メッセージ');
  if (has('format')) up.format = pick_(p.format, FORMATS);
  if (has('manualStatus')) up.manualStatus = pick_(p.manualStatus, STATUSES);
  if (has('creativeStatus')) up.creativeStatus = pick_(p.creativeStatus, STATUSES);
  if (has('recruiting')) up.recruiting = p.recruiting ? 'はい' : '';
  if (has('publicOk')) up.publicOk = p.publicOk ? 'はい' : '';
  if (has('kind')) {
    up.kind = pick_(p.kind, ['ソロ', 'グループ']);
    if (up.kind === 'ソロ' && mem.length > 1) fail_('メンバーが2人以上いるので、ソロには変更できません。');
    if (up.kind === 'ソロ') up.recruiting = '';
  }
  const roles = q.roles || {};
  const roleUps = mem.filter(function (m) { return Object.prototype.hasOwnProperty.call(roles, m.uid); })
    .map(function (m) { return [m, str_(roles[m.uid], 100, '役割')]; });
  up.updatedAt = now_();
  update_('teams', t, up);
  roleUps.forEach(function (r) { update_('students', r[0], { role: r[1] }); });
  writeOverviewSafe_();
  return buildState_(s);
}

/* ========== 作品 ========== */

function worksOf_(id) { return rows_('works').filter(function (w) { return w.id && !w.deleted && (!id || w.teamId === id); }); }
function workInput_(q) {
  return { category: pick_(q.category, ['manual', 'creative']), title: str_(q.title, 80, 'タイトル', true), note: str_(q.note, 1000, '説明') };
}
function recordWork_(s, t, w) {
  insert_('works', Object.assign({ id: id_('w'), teamId: t.id, teamName: t.name, uploader: s.name, createdAt: now_() }, w,
    { category: CATEGORY_LABEL[w.category] }));
  const up = { updatedAt: now_() }; up[w.category + 'Status'] = '提出済';
  update_('teams', t, up);
  writeOverviewSafe_();
}

function addLink_(q) {
  const s = auth_(q), t = needTeam_(s), w = workInput_(q), url = str_(q.url, 1000, 'URL', true);
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(url)) fail_('URLは https:// から始まる形で入力してください。');
  recordWork_(s, t, Object.assign(w, { type: 'URL', url: url }));
  return buildState_(s);
}

function upload_(q) {
  const s0 = auth_(q), t0 = needTeam_(s0), w = workInput_(q), max = maxMb_();
  const data = String(q.data || '');
  if (!data) fail_('ファイルを選んでください。');
  if (data.length * 0.75 > max * 1048576 + 3) fail_('ファイルは' + max + 'MBまでです。大きいものはURLで提出してください。');
  const fileName = str_(q.fileName, 200, 'ファイル名', true).replace(/[\\\/:*?"<>|]/g, '_');
  const mime = /^[\w.+-]+\/[\w.+-]+$/.test(q.mime || '') ? q.mime : 'application/octet-stream';
  const bytes = Utilities.base64Decode(data);
  const folder = locked_(function () { return folder_(needTeam_(auth_(q))); });
  const file = folder.createFile(Utilities.newBlob(bytes, mime, CATEGORY_LABEL[w.category] + '_' + fileName));
  const warning = share_(file);
  try {
    return locked_(function () {
      const s = auth_(q), t = needTeam_(s);
      if (t.id !== t0.id) fail_('アップロード中にチームが変わりました。もう一度提出してください。');
      recordWork_(s, t, Object.assign(w, { type: 'ファイル', url: file.getUrl(), fileId: file.getId(), fileName: fileName, mime: mime, size: String(bytes.length) }));
      const st = buildState_(s); st.warning = warning; return st;
    });
  } catch (err) { file.setTrashed(true); throw err; }
}

function folder_(t) {
  if (t.folderId) { try { const f = DriveApp.getFolderById(t.folderId); if (!f.isTrashed()) return f; } catch (e) { /* 作り直す */ } }
  const f = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER')).createFolder(t.name + '_' + t.id);
  update_('teams', t, { folderId: f.getId() });
  return f;
}

function share_(file) {
  const mode = settings_()['ファイルの共有'], A = DriveApp.Access, V = DriveApp.Permission.VIEW;
  if (mode === SHARE_MODES[2]) return '';
  try {
    file.setSharing(mode === SHARE_MODES[1] ? A.DOMAIN_WITH_LINK : A.ANYONE_WITH_LINK, V);
    return '';
  } catch (e) {
    try { file.setSharing(A.DOMAIN_WITH_LINK, V); return ''; } catch (e2) {
      return '提出は完了しましたが、ほかの人が見られる設定にできませんでした。教員に知らせてください。';
    }
  }
}

function deleteWork_(q) {
  const s = auth_(q), t = needTeam_(s);
  const w = worksOf_(t.id).filter(function (x) { return x.id === q.workId; })[0] || fail_('作品が見つかりません。');
  update_('works', w, { deleted: 'はい' });
  if (w.fileId) { try { DriveApp.getFileById(w.fileId).setTrashed(true); } catch (e) { console.warn(e); } }
  if (!worksOf_(t.id).some(function (x) { return x.category === w.category; })) {
    const up = { updatedAt: now_() }; up[(w.category === '創作' ? 'creative' : 'manual') + 'Status'] = '制作中';
    update_('teams', t, up);
  }
  writeOverviewSafe_();
  return buildState_(s);
}

/* ========== 画面に渡すデータ（学籍番号・合言葉などは本人や自分のチームにだけ渡す） ========== */

function state_(q) { return buildState_(auth_(q)); }

function buildState_(s) {
  const my = teamOf_(s), set = publicSettings_(), all = rows_('students');
  const teams = teams_().map(function (t) {
    const mine = !!my && t.id === my.id, o = teamCard_(t);
    o.mine = mine; o.recruiting = !!t.recruiting && t.kind === 'グループ'; o.recruitNote = t.recruitNote;
    o.members = all.filter(function (m) { return m.teamId === t.id; }).map(function (m) { return { uid: m.uid, name: m.name, role: m.role, me: m.uid === s.uid }; });
    if (mine) { o.code = t.code; o.manualStatus = t.manualStatus; o.creativeStatus = t.creativeStatus; o.publicOk = !!t.publicOk; }
    return o;
  });
  const seekers = all.filter(function (m) { return m.uid && m.seeking && m.uid !== s.uid && !teamOf_(m); })
    .map(function (m) { return { uid: m.uid, name: m.name, dept: m.dept, skills: m.skills, interest: m.interest }; });
  const works = worksOf_().filter(function (w) { return (my && w.teamId === my.id) || set.gallery !== GALLERY_MODES[0]; });
  return { me: { uid: s.uid, sid: s.sid, name: s.name, dept: s.dept, skills: s.skills, interest: s.interest, seeking: !!s.seeking, teamId: my ? my.id : '' },
    settings: set, teams: teams, seekers: seekers, works: works.map(workCard_) };
}

function gallery_() {
  const set = publicSettings_();
  if (set.gallery !== '一般公開') return { settings: { courseTitle: set.courseTitle, gallery: set.gallery }, teams: [], works: [] };
  const teams = teams_().filter(function (t) { return t.publicOk; });
  return { settings: set, teams: teams.map(teamCard_), works: worksOf_().filter(function (w) {
    return teams.some(function (t) { return t.id === w.teamId; }); }).map(workCard_) };
}

function teamCard_(t) { return { id: t.id, name: t.name, kind: t.kind, product: t.product, overview: t.overview, format: t.format }; }
function workCard_(w) {
  return { id: w.id, teamId: w.teamId, category: w.category === '創作' ? 'creative' : 'manual', title: w.title, note: w.note, type: w.type === 'URL' ? 'link' : 'file',
    url: w.url, fileId: w.fileId, fileName: w.fileName, mime: w.mime, size: Number(w.size) || 0, createdAt: w.createdAt, late: late_(w) };
}
function publicSettings_() {
  const s = settings_();
  return { courseTitle: s['授業名'], maxMembers: maxMembers_(), maxMb: maxMb_(), gallery: GALLERY_MODES.indexOf(s['作品の公開範囲']) < 0 ? GALLERY_MODES[0] : s['作品の公開範囲'],
    manualDue: due_(s['取扱説明書の締切']), creativeDue: due_(s['創作の締切']), statuses: STATUSES, formats: FORMATS };
}
function maxMembers_() { return Math.max(1, Number(settings_()['チーム上限人数']) || 5); }
function maxMb_() { return Math.min(35, Math.max(1, Number(settings_()['ファイル上限MB']) || 30)); }
function due_(v) {
  const m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);
  if (!m) return 0;
  const p = function (x) { return ('0' + x).slice(-2); };
  return Date.parse(m[1] + '-' + p(m[2]) + '-' + p(m[3]) + 'T' + (m[4] ? p(m[4]) + ':' + m[5] + ':59' : '23:59:59') + '+09:00') || 0;
}
function late_(w) {
  const d = due_(settings_()[w.category === '創作' ? '創作の締切' : '取扱説明書の締切']);
  return !!d && parseTime_(w.createdAt) > d;
}

/* ========== 教員用一覧 ========== */

function writeOverviewSafe_() { try { writeOverview_(); } catch (e) { console.warn(e); } }
function writeOverview_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(OVERVIEW_SHEET) || ss.insertSheet(OVERVIEW_SHEET);
  const W = 12, pad = function (r) { while (r.length < W) r.push(''); return r.map(text_); };
  const out = [pad(['このシートは自動で書き直されます。編集は「学生」「チーム」シートで行ってください。']),
    pad(['チーム名', '形態', '人数', 'メンバー（役割）', 'プロダクト名', 'プロダクト概要', '取扱説明書', '取説の提出数', '創作の形式', '創作', '創作の提出数', '締切後の提出'])];
  const placed = {};
  teams_().forEach(function (t) {
    const mem = members_(t.id), ws = worksOf_(t.id);
    mem.forEach(function (m) { placed[m.uid] = true; });
    const n = function (c) { return String(ws.filter(function (w) { return w.category === c; }).length); };
    out.push(pad([t.name, t.kind, String(mem.length), mem.map(function (m) { return m.name + '（' + (m.role || '役割未入力') + '）'; }).join('、'),
      t.product, t.overview, t.manualStatus, n('取扱説明書'), t.format, t.creativeStatus, n('創作'), ws.some(late_) ? 'あり' : '']));
  });
  out.push(pad([]), pad(['チーム未登録の学生', '学籍番号', '', '得意なこと', 'やってみたいこと']));
  const titleRow = out.length;
  rows_('students').forEach(function (s) { if (s.sid && !(s.uid && placed[s.uid])) out.push(pad([s.name, s.sid, s.pinHash ? '' : '未登録', s.skills, s.interest])); });
  sh.clear();
  if (out.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), out.length - sh.getMaxRows());
  sh.getRange(1, 1, out.length, W).setValues(out);
  [2, titleRow].forEach(function (r) { sh.getRange(r, 1, 1, W).setFontWeight('bold').setBackground('#f6d7b0'); });
}

/* ========== シートの読み書き ========== */

let DB_ = {};
function table_(k) {
  if (DB_[k]) return DB_[k];
  const t = TABLES[k], sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(t.sheet);
  if (!sh) fail_('初期設定がまだです。教員に知らせてください。');
  const v = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), sh.getLastColumn()).getDisplayValues();
  const idx = {};
  Object.keys(t.cols).forEach(function (c) {
    idx[c] = v[0].indexOf(t.cols[c]);
    if (idx[c] < 0) throw new Error(t.sheet + 'シートに「' + t.cols[c] + '」の列がありません');
  });
  const rows = v.slice(1).map(function (r, i) {
    const o = { _row: i + 2 };
    Object.keys(idx).forEach(function (c) { o[c] = r[idx[c]]; });
    return o;
  });
  return (DB_[k] = { sh: sh, idx: idx, rows: rows, width: v[0].length });
}
function rows_(k) { return table_(k).rows; }
function insert_(k, obj) {
  const t = table_(k), row = new Array(t.width).fill(''), o = { _row: t.sh.getLastRow() + 1 };
  Object.keys(t.idx).forEach(function (c) { o[c] = obj[c] === undefined ? '' : String(obj[c]); row[t.idx[c]] = text_(o[c]); });
  if (o._row > t.sh.getMaxRows()) t.sh.insertRowsAfter(t.sh.getMaxRows(), 50);
  t.sh.getRange(o._row, 1, 1, t.width).setValues([row]);
  t.rows.push(o);
  return o;
}
function update_(k, r, patch) {
  const t = table_(k);
  Object.keys(patch).forEach(function (c) {
    const v = String(patch[c]);
    if (r[c] === v) return;
    r[c] = v;
    t.sh.getRange(r._row, t.idx[c] + 1).setValue(text_(v));
  });
  return r;
}
function settings_() {
  if (DB_.settings) return DB_.settings;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SETTINGS_SHEET), o = {};
  if (!sh) fail_('初期設定がまだです。教員に知らせてください。');
  sh.getRange(1, 1, sh.getLastRow(), 2).getDisplayValues().forEach(function (r) { o[r[0].trim()] = r[1].trim(); });
  return (DB_.settings = o);
}
/** 先頭に ' を付けて必ず文字列として保存する（学籍番号の先頭の0や「=」で始まる入力を守る） */
function text_(v) { v = String(v === undefined || v === null ? '' : v); return v === '' ? '' : "'" + v; }

/* ========== 小物 ========== */

function fail_(msg, code) { const e = new Error(msg); e.isUser = true; e.code = code; throw e; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function str_(v, max, label, required) {
  v = String(v === undefined || v === null ? '' : v).trim();
  if (required && !v) fail_(label + 'を入力してください。');
  if (v.length > max) fail_(label + 'は' + max + '文字までです。');
  return v;
}
function sid_(v, lenient) {
  v = String(v || '').normalize('NFKC').replace(/\s/g, '').toUpperCase();
  if (!lenient && !/^[A-Z0-9_-]{2,30}$/.test(v)) fail_('学籍番号は半角の英数字で入力してください。');
  return v;
}
function pin_(v) { v = String(v || ''); if (v.length < 4 || v.length > 30) fail_('暗証番号は4〜30文字にしてください。'); return v; }
function pick_(v, list) { if (list.indexOf(v) < 0) fail_('選択肢が正しくありません。'); return v; }
function id_(p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function randomCode_(n) {
  const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', h = Utilities.getUuid().replace(/-/g, '');
  let s = ''; for (let i = 0; i < n; i++) s += c[parseInt(h.substr(i * 2, 2), 16) % c.length]; return s;
}
function now_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'); }
function parseTime_(v) { const m = String(v).match(/\d+/g); return m && m.length >= 6 ? Date.UTC(m[0], m[1] - 1, m[2], m[3] - 9, m[4], m[5]) : 0; }
