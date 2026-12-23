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

function locked_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('いま混み合っています。少し待ってもう一度お試しください。', 'BUSY');
  try { DB_ = {}; const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function teams_() { return rows_('teams').filter(function (t) { return t.id && !t.deleted; }); }
function members_(id) { return rows_('students').filter(function (s) { return s.teamId === id; }); }
function uniqueName_(name, exceptId) {
  if (teams_().some(function (t) { return t.id !== exceptId && t.name === name; })) fail_('同じ名前のチームがあります。別の名前にしてください。');
}
function worksOf_(id) { return rows_('works').filter(function (w) { return w.id && !w.deleted && (!id || w.teamId === id); }); }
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
function writeOverview_() {
  const ss = book;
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

let DB_ = {};
function table_(k) {
  if (DB_[k]) return DB_[k];
  const t = TABLES[k], sh = book.getSheetByName(t.sheet);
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
  const sh = book.getSheetByName(SETTINGS_SHEET), o = {};
  if (!sh) fail_('初期設定がまだです。教員に知らせてください。');
  sh.getRange(1, 1, sh.getLastRow(), 2).getDisplayValues().forEach(function (r) { o[r[0].trim()] = r[1].trim(); });
  return (DB_.settings = o);
}
/** 先頭に ' を付けて必ず文字列として保存する（学籍番号の先頭の0や「=」で始まる入力を守る） */
function text_(v) { v = String(v === undefined || v === null ? '' : v); return v === '' ? '' : "'" + v; }
function fail_(msg, code) { const e = new Error(msg); e.isUser = true; e.code = code; throw e; }
function str_(v, max, label, required) {
  v = String(v === undefined || v === null ? '' : v).trim();
  if (required && !v) fail_(label + 'を入力してください。');
  if (v.length > max) fail_(label + 'は' + max + '文字までです。');
  return v;
}
function pick_(v, list) { if (list.indexOf(v) < 0) fail_('選択肢が正しくありません。'); return v; }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'); }
function parseTime_(v) { const m = String(v).match(/\d+/g); return m && m.length >= 6 ? Date.UTC(m[0], m[1] - 1, m[2], m[3] - 9, m[4], m[5]) : 0; }
// 独立プロジェクト用。2つの値は非公開のコピーだけで差し替え、アクセスは「自分のみ」にする。
const BOOK='__BOOK__', OWNER='__OWNER__';
let book;
function guard_(){
  if(!OWNER || Session.getActiveUser().getEmail()!==OWNER || Session.getEffectiveUser().getEmail()!==OWNER) throw Error('教員アカウントでログインしてください。');
}
function doGet(){
  guard_();
  return HtmlService.createHtmlOutputFromFile('Dashboard').setTitle('教員室｜しばチーム').addMetaTag('viewport','width=device-width,initial-scale=1');
}
const fields_=['授業名','授業コード','チーム上限人数','取扱説明書の締切','創作の締切','作品の公開範囲','ファイルの共有','ファイル上限MB','名簿の学生のみ登録'];
const options_={5:GALLERY_MODES,6:SHARE_MODES,8:['はい','いいえ']};
function teacher(q){
  guard_();
  book=SpreadsheetApp.openById(BOOK);
  return locked_(()=>{
    const cfg=settings_(), config=fields_.map(k=>cfg[k]||''), ts=teams_(), ss=rows_('students').filter(s=>s.sid), ws=worksOf_();
    const gradeSheet=book.getSheetByName('教員評価');
    const grades=gradeSheet?gradeSheet.getRange(1,1,Math.max(1,gradeSheet.getLastRow()),5).getDisplayValues():[];
    const heads=['チームID','チーム名','点数','コメント','更新日時'];
    if(gradeSheet && JSON.stringify(grades[0])!==JSON.stringify(heads)) throw Error('教員評価シートの見出しを確認してください。');
    const team=id=>ts.find(t=>t.id===id)||fail_('チームがありません。');
    const grade=id=>grades.slice(1).find(r=>r[0]===id)||['','','','',''];
    const reject=()=>fail_('変更がありました。再読込してください。');
    if(q){
      if(q.action==='grade'){
        const t=team(q.id), old=grade(t.id);
        if(old[2]!==q.prev[0]||old[3]!==q.prev[1])reject();
        const score=String(q.score).trim(), comment=str_(q.comment,3000,'コメント');
        if(score && (!/^\d{1,3}(\.\d+)?$/.test(score)||Number(score)>100))fail_('0〜100点で入力してください。');
        const sh=gradeSheet||book.insertSheet('教員評価');
        if(!gradeSheet){sh.getRange(1,1,1,5).setValues([heads]).setFontWeight('bold');sh.setFrozenRows(1)}
        const row=old[0]?grades.indexOf(old)+1:sh.getLastRow()+1;
        sh.getRange(row,1,1,5).setValues([[t.id,t.name,score,comment,now_()].map(text_)]);
      }else if(q.action==='student'||q.action==='pin'){
        const s=ss.find(x=>x.uid&&x.uid===q.id);
        if(!s||s.teamId!==q.before||s.role!==q.oldRole||s.sid!==q.sid)reject();
        if(q.action==='pin')update_('students',s,{salt:'',pinHash:''});
        else{
          if(q.teamId!==s.teamId){
            if(s.teamId&&members_(s.teamId).length===1)fail_('最後のメンバーは移動できません。先に別のメンバーを追加してください。');
            if(q.teamId){const t=team(q.teamId);if(members_(t.id).length>=(t.kind==='ソロ'?1:maxMembers_()))fail_('移動先が満員です。')}
          }
          update_('students',s,{teamId:q.teamId,role:str_(q.role,100,'役割'),updatedAt:now_()});
        }
      }else if(q.action==='team'){
        const t=team(q.id), name=str_(q.name,40,'チーム名',true);
        if(JSON.stringify(q.prev)!==JSON.stringify([t.name,t.product,t.overview]))reject();
        uniqueName_(name,t.id);
        update_('teams',t,{name,product:str_(q.product,80,'プロダクト名'),overview:str_(q.overview,3000,'概要'),updatedAt:now_()});
      }else if(q.action==='config'){
        if(JSON.stringify(config)!==JSON.stringify(q.prev))reject();
        const sh=book.getSheetByName('設定'), keys=sh.getRange(1,1,sh.getLastRow(),1).getDisplayValues().map(r=>r[0].trim());
        const edits=fields_.map((k,i)=>{
          const row=keys.indexOf(k)+1;
          if(!row||keys.lastIndexOf(k)!==row-1)fail_('設定項目を確認してください。');
          const v=str_(q.values[i],i===1?40:100,k,i!==3&&i!==4);
          if(options_[i])pick_(v,options_[i]);
          if((i===2||i===7)&&(!/^[1-9]\d*$/.test(v)||Number(v)>(i===7?35:10000)))fail_(k+'を確認してください。');
          if((i===3||i===4)&&v&&(!due_(v)||Utilities.formatDate(new Date(due_(v)),'Asia/Tokyo','yyyy/MM/dd HH:mm')!==v))fail_('締切は 2027/01/20 23:59 の形式で入力してください。');
          return {row,v};
        });
        edits.forEach(({row,v},i)=>{if(v!==config[i])sh.getRange(row,2).setValue(text_(v))});
        delete DB_.settings;
      }else fail_('不明な操作です。');
      if(q.action!=='grade')writeOverview_();
      SpreadsheetApp.flush();
      return true;
    }
    return {config,fields:fields_,options:options_,url:book.getUrl(),now:now_(),
      students:ss.map(({uid,sid,name,dept,role,teamId,pinHash})=>({uid,sid,name,dept,role,teamId,registered:!!pinHash})),
      teams:ts.map(({id,name,kind,product,overview})=>({id,name,kind,product,overview,grade:grade(id).slice(2,4)})),
      works:ws.map(({id,teamId,teamName,title,note,category,url,fileId,uploader,createdAt})=>({id,teamId,teamName,title,note,category,url,fileId,uploader,createdAt,late:late_({category,createdAt})}))};
  });
}
