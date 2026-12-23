/* デモと自動テスト用：Apps Script の機能をまねた簡易版。本番では使いません */
function makeGas(store) {
  store.sheets = store.sheets || {}; store.props = store.props || {}; store.files = store.files || {};
  const chain = o => new Proxy(o, { get: (t, k, r) => k in t ? t[k] : () => r });
  const sheet = n => {
    const d = store.sheets[n];
    return chain({
      getName: () => n, getMaxRows: () => 5000,
      getLastRow: () => { let i = d.length; while (i && !d[i - 1].some(x => x !== '')) i--; return i; },
      getLastColumn: () => Math.max(0, ...d.map(r => r.length)),
      clear: () => { d.length = 0; },
      getRange: (r, c, nr = 1, nc = 1) => {
        const put = (i, j, v) => { while (d.length < r + i) d.push([]); const row = d[r + i - 1]; while (row.length < c + j) row.push(''); row[c + j - 1] = String(v).replace(/^'/, ''); };
        const rg = chain({
          getDisplayValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (d[r + i - 1] || [])[c + j - 1] || '')),
          setValues: v => { if (v.length !== nr || v.some(x => x.length !== nc)) throw Error('range size'); v.forEach((x, i) => x.forEach((y, j) => put(i, j, y))); return rg; },
          setValue: v => { put(0, 0, v); return rg; } });
        return rg;
      } });
  };
  const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
  const file = id => ({ getId: () => id, getUrl: () => 'https://drive.google.com/file/d/' + id + '/view', setSharing() {}, setTrashed(v) { store.files[id].trashed = v; } });
  const folder = id => ({ getId: () => id, isTrashed: () => false, createFolder: () => folder('f' + uuid()), createFile: b => { const i = 'x' + uuid(); store.files[i] = { name: b.name }; return file(i); } });
  const cache = {};
  const ss = { getSheetByName: n => store.sheets[n] ? sheet(n) : null, insertSheet: n => { store.sheets[n] = []; return sheet(n); }, toast() {} };
  return {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {}, newDataValidation: () => chain({}) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store.props[k] || null, setProperty: (k, v) => { store.props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    DriveApp: { createFolder: () => folder('root'), getFolderById: folder, getFileById: file, Access: {}, Permission: {} },
    ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => ({ text: s }) }) },
    Utilities: { getUuid: uuid, base64Decode: s => ({ length: Math.floor(s.length * 0.75) }), newBlob: (b, m, name) => ({ name }),
      computeHmacSha256Signature: (s, k) => { let a = 5381, b = 52711; for (const c of k + s) { a = (a * 33 ^ c.charCodeAt(0)) >>> 0; b = (b * 31 ^ c.charCodeAt(0)) >>> 0; } return a.toString(36) + b.toString(36); },
      base64EncodeWebSafe: s => s, formatDate: d => new Date(+d + 324e5).toISOString().slice(0, 19).replace(/-/g, '/').replace('T', ' ') }
  };
}
