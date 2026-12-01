/* ============================================================================
   Ocean Survival: Deep Horizon  —  savecode.js
   進度代碼：把整份本機進度打包成一大串可複製／貼上的代碼。
   * 無作弊代碼（前綴 OSDH1-N2）：一般進度，可跨裝置複製繼續玩。
   * 作弊代碼（前綴 OSDH1-C2）：啟用外掛模組後的進度，貼到其他裝置會
     自動標記為「作弊進度」，從此不再產生無作弊代碼。
   * 內容經過壓縮 + Base64URL + 128 位元檢查碼 + 每分段防竄改碼。
   * 相容舊版 OSDH1-N / OSDH1-C 代碼讀取。
   * 完全離線、不發出任何網路請求。
   ========================================================================== */
'use strict';
(function (OS) {
const PREFIX = 'OSDH1';
const SECRET = 'DeepHorizon-4.3-FRX-2026-OceanSurvival';
const CHUNK = 12;

function fail(msg) { return { ok: false, save: null, cheat: false, error: msg || '代碼無法讀取' }; }

/* 32-bit FNV-1a，用 Math.imul 避免精度問題 */
function fnv(str, seed) {
  let h = (seed >>> 0) || 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function checksum(text, wide) {
  const hex = n => ('00000000' + (n >>> 0).toString(16)).slice(-8);
  const a = fnv(text, 0x811c9dc5);
  const b = fnv(text + '|OSDH|' + text.length, 0x9e3779b9);
  const base = hex(a) + hex(b);
  if (!wide) return base;
  const c = fnv(text + '|DEEP|' + text.length, 0x85ebca6b);
  const d = fnv(text + '|FRX|' + text.length, 0xc2b2ae35);
  return base + hex(c) + hex(d);
}

function guardFor(sum, index, chunk) {
  const h = fnv(sum + '|' + index + '|' + chunk + '|OSDH', 0x1b873593);
  return ('0000' + (h >>> 0).toString(16)).slice(-4);
}

function toBytes(str) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(str);
  const out = [];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

function fromBytes(bytes) {
  if (typeof TextDecoder === 'function') return new TextDecoder().decode(bytes);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(s));
}

function b64encodeBytes(bytes) {
  let bin = '';
  const STEP = 0x8000;
  for (let i = 0; i < bytes.length; i += STEP) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + STEP));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64decodeBytes(text) {
  let b = String(text).replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  const bin = atob(b);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function compressBytes(bytes) {
  if (typeof CompressionStream !== 'function') return { bytes, compressed: false };
  try {
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter();
    w.write(bytes);
    w.close();
    const out = await new Response(cs.readable).arrayBuffer();
    const comp = new Uint8Array(out);
    // 只有真的變小才用壓縮
    if (comp.length > 0 && comp.length < bytes.length) return { bytes: comp, compressed: true };
  } catch (e) {}
  return { bytes, compressed: false };
}

async function decompressBytes(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('瀏覽器不支援解壓縮');
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  w.write(bytes);
  w.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

function cleanSave(save) {
  let obj;
  try { obj = JSON.parse(JSON.stringify(save || {})); } catch (e) { obj = {}; }
  delete obj.uid;
  delete obj.user;
  delete obj.cloud;
  if (obj.prefs && typeof obj.prefs === 'object') {
    delete obj.prefs.uid;
    delete obj.prefs.plan;
  }
  return obj;
}

const API = {
  /* 產生代碼。cheat=true 會產生作弊代碼。回傳 Promise<string>。 */
  async encode(save, cheat) {
    const payload = { v: 3, c: cheat ? 1 : 0, d: cleanSave(save) };
    const raw = toBytes(JSON.stringify(payload));
    const comp = await compressBytes(raw);
    const b64 = b64encodeBytes(comp.bytes);
    const marker = (cheat ? 'C' : 'N') + (comp.compressed ? '2' : '');
    const sum = checksum(marker + '|' + b64 + '|' + SECRET, true);
    const chunks = b64.match(new RegExp('.{1,' + CHUNK + '}', 'g')) || [''];
    const guarded = chunks.map((part, i) => part + guardFor(sum, i, part));
    return [PREFIX, marker, sum].concat(guarded).join('-');
  },

  /* 讀取代碼。回傳 Promise<{ ok, save, cheat, error }>。 */
  async decode(code) {
    try {
      const raw = String(code == null ? '' : code).replace(/\s+/g, '').trim();
      if (!raw) return fail('請貼上進度代碼');
      const m = raw.match(/OSDH1-[A-Za-z0-9_-]+/);
      const clean = m ? m[0] : raw;
      const parts = clean.split('-');
      if (parts.length < 4 || parts[0] !== PREFIX) return fail('這不是 Ocean Survival 進度代碼');
      const marker = parts[1], sum = parts[2];
      const isN2 = marker === 'N2' || marker === 'C2';
      const isOld = marker === 'N' || marker === 'C';
      if (!isN2 && !isOld) return fail('進度代碼種類不正確');
      if (!/^[0-9a-f]+$/i.test(sum) || (sum.length !== 16 && sum.length !== 32)) {
        return fail('進度代碼檢查碼長度不正確');
      }
      const wide = sum.length === 32;
      let b64 = '';
      if (wide) {
        const guardedStr = parts.slice(3).join('-');
        const bodies = [];
        let pos = 0, idx = 0;
        while (pos < guardedStr.length) {
          const rest = guardedStr.length - pos;
          const chunkLen = rest > 16 ? 16 : rest;
          const part = guardedStr.substr(pos, chunkLen);
          if (part.length <= 4 || !/^[A-Za-z0-9_-]+$/.test(part)) return fail('進度分段不正確');
          const body = part.slice(0, -4), guard = part.slice(-4);
          if (guardFor(sum, idx, body) !== guard.toLowerCase()) {
            return fail('進度分段檢查失敗，可能被修改或複製不完整');
          }
          bodies.push(body);
          idx++;
          pos += chunkLen;
          if (rest > 16) {
            if (guardedStr[pos] !== '-') return fail('進度分段格式不正確');
            pos++;
          }
        }
        b64 = bodies.join('');
      } else {
        b64 = parts.slice(3).join('-');
      }
      if (!b64 || !/^[A-Za-z0-9_-]+$/.test(b64)) return fail('進度內容不正確');
      if (checksum(marker + '|' + b64 + '|' + SECRET, wide) !== sum.toLowerCase()) {
        return fail('進度代碼檢查失敗，可能被修改或複製不完整');
      }
      const bytes = b64decodeBytes(b64);
      let json;
      if (isN2) {
        const dec = await decompressBytes(bytes);
        json = fromBytes(dec);
      } else {
        json = fromBytes(bytes);
      }
      const payload = JSON.parse(json);
      if (!payload || (payload.v !== 2 && payload.v !== 3) || !payload.d || typeof payload.d !== 'object') {
        return fail('進度內容版本不相容');
      }
      const cheat = payload.c === 1;
      const wantCheat = marker === 'C' || marker === 'C2';
      if (cheat !== wantCheat) return fail('進度代碼標記不一致');
      const save = cleanSave(payload.d);
      if (!save.player || !save.raft || !Number.isFinite(save.time)) return fail('進度內容缺少必要的遊戲資料');
      return { ok: true, save, cheat, error: '' };
    } catch (e) {
      const msg = (e && e.message) ? e.message : '進度代碼無法解讀，請確認完整複製';
      return fail(msg.indexOf('進度') >= 0 ? msg : ('進度代碼無法解讀：' + msg));
    }
  },

  /* 只判讀是否為作弊代碼，不必解出整份進度（給 UI 用） */
  isCheatCode(code) {
    const parts = String(code || '').replace(/\s+/g, '').split('-');
    return parts[0] === PREFIX && (parts[1] === 'C' || parts[1] === 'C2');
  },

  /* 取得簡易資訊給確認對話框顯示，失敗時回 null。回傳 Promise。 */
  async preview(code) {
    const r = await API.decode(code);
    if (!r.ok) return null;
    const s = r.save;
    return {
      cheat: r.cheat,
      day: (s.day || (s.time && s.time.day) || 1) | 0,
      coins: (s.prog && s.prog.coins) || (s.progress && s.progress.coins) || 0,
      player: (s.player && s.player.pos) || null,
      world: s.world || null
    };
  }
};

OS.SaveCode = API;
})(window.OS = window.OS || {});
