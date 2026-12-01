/* ============================================================================
   Ocean Survival: Deep Horizon — thumb.js
   程序化 SVG 縮圖：物品／商城商品／魚類／百科章節
   全部由字串決定性生成，不載入外部圖片，file:// 也可直接使用
   ========================================================================== */
'use strict';
(function (OS) {
const T = OS.Thumbs = {};

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function rgb(arr, fallback) {
  if (!Array.isArray(arr) || arr.length < 3) return fallback || '#63e2ff';
  const c = arr.map(v => Math.max(0, Math.min(255, Math.round(v * 255))));
  return 'rgb(' + c.join(',') + ')';
}
function frame(seed, color, inner, size) {
  const h = hash(seed);
  const uid = 'osg' + h.toString(36);
  const x1 = 10 + (h % 14), y1 = 8 + ((h >> 4) % 12);
  const x2 = 46 - ((h >> 8) % 12), y2 = 48 + ((h >> 12) % 10);
  const bx = (h >> 16) % 44 + 10, by = (h >> 20) % 38 + 14;
  const style = size ? 'width:' + size + 'px;height:' + size + 'px' : '';
  return `<svg class="thumbSvg" viewBox="0 0 64 64" style="${style}" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".28"/>
        <stop offset=".42" stop-color="#0d3141" stop-opacity=".16"/>
        <stop offset="1" stop-color="#020a10" stop-opacity=".58"/>
      </linearGradient>
      <linearGradient id="${uid}gl" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity=".5"/>
        <stop offset=".45" stop-color="#ffffff" stop-opacity=".1"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="13" fill="#071d28" stroke="${color}" stroke-opacity=".55" stroke-width="2"/>
    <rect x="3" y="3" width="58" height="58" rx="12" fill="url(#${uid}bg)"/>
    <circle cx="${x1}" cy="${y1}" r="3" fill="${color}" fill-opacity=".16"/>
    <circle cx="${x2}" cy="${y2}" r="5" fill="${color}" fill-opacity=".09"/>
    <circle class="thumbBubble b1" cx="${bx}" cy="52" r="1.8" fill="${color}" fill-opacity=".55"/>
    <circle class="thumbBubble b2" cx="${x2 - 6}" cy="50" r="1.2" fill="#e8fbff" fill-opacity=".45"/>
    ${inner}
    <path class="thumbGloss" d="M8 18 Q11 8 25 6 L19 11 Q11 13 9 22 Z" fill="url(#${uid}gl)"/>
  </svg>`;
}

const INV_COLOR = {
  wood: '#a97b4a', plastic: '#7fcfe0', metal: '#9fb3c8', cloth: '#d9c6a5', fiber: '#8fd08b',
  electronics: '#ffc857', alloy: '#b98bff', water: '#63e2ff', food: '#ffb06b', crop: '#7dffb2',
  fishRaw: '#9fd8e8', bandage: '#ff9db0', fuel: '#ff8f6b', repairKit: '#c8a06b', flare: '#ff6fae', pearl: '#d8f5ff',
  depthCharge: '#ff7a5c',
  rod: '#c8a06b', spear: '#b9d8e8', harpoon: '#9fd8e8', hook: '#a9c8d8', knife: '#dfe9f2', diveGear: '#7fcfe0', helm: '#d9c6a5'
};

// 全部改用純 SVG 路徑，不依賴 Emoji 字型；部分手機 WebView 不會顯示 Emoji，
// 之前物品欄看起來就是空白的。
function svgPath(d, c, w) {
  return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w || 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const INV_SHAPE = {
  wood: c => `<g stroke="${c}" stroke-width="3" fill="none"><rect x="12" y="20" width="34" height="20" rx="7"/><circle cx="19" cy="30" r="5"/><circle cx="19" cy="30" r="2" fill="${c}" stroke="none"/><path d="M46 20h5a7 7 0 0 1 0 20h-5"/></g>`,
  plastic: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M27 10h10v8l5 7v25H22V25l5-7z"/><path d="M22 34h20M27 10h10"/></g>`,
  metal: c => `<g stroke="${c}" stroke-width="3" fill="none"><circle cx="32" cy="32" r="10"/><circle cx="32" cy="32" r="4"/><path d="M32 14v8M32 42v8M14 32h8M42 32h8M19 19l6 6M39 39l6 6M45 19l-6 6M25 39l-6 6"/></g>`,
  cloth: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M14 22c6-6 12 6 18 0s12 6 18 0v22c-6 6-12-6-18 0s-12-6-18 0z"/><path d="M32 22v22"/></g>`,
  fiber: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M32 52V20M32 34c-8-2-12-7-14-14M32 40c8-2 12-8 14-15M32 28c-5-1-8-5-9-10M32 46c5-1 8-5 9-10"/><path d="M24 52h16"/></g>`,
  electronics: c => `<g stroke="${c}" stroke-width="3" fill="none"><rect x="20" y="20" width="24" height="24" rx="4"/><rect x="27" y="27" width="10" height="10"/><path d="M26 20v-6M32 20v-6M38 20v-6M26 44v6M32 44v6M38 44v6M20 26h-6M20 32h-6M20 38h-6M44 26h6M44 32h6M44 38h6"/></g>`,
  alloy: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M32 10l16 14-6 24H22l-6-24z"/><path d="M26 24h12M22 38h20M32 10v42"/></g>`,
  water: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M32 10C24 22 17 30 17 39a15 15 0 0 0 30 0c0-9-7-17-15-29z"/><path d="M25 40a7 7 0 0 0 7 7"/></g>`,
  food: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M14 34h36c0 12-8 18-18 18S14 46 14 34z"/><path d="M22 27c0-4 4-4 4-8M32 25c0-4 4-4 4-8M42 27c0-4 4-4 4-8"/></g>`,
  crop: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M32 54V30"/><path d="M32 36C22 36 16 30 16 22c8 0 14 5 16 14zM32 42c10 0 16-6 16-14-8 0-14 5-16 14z"/><path d="M24 54h16"/></g>`,
  fishRaw: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M12 32c8-12 24-14 34 0-10 14-26 12-34 0z"/><path d="M46 32l8-8v16z"/><circle cx="22" cy="30" r="1.5" fill="${c}" stroke="none"/></g>`,
  bandage: c => `<g stroke="${c}" stroke-width="3" fill="none"><rect x="14" y="24" width="36" height="16" rx="8" transform="rotate(-35 32 32)"/><path d="M27 24v16M37 24v16"/></g>`,
  fuel: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M18 20h22l6 8v24H18z"/><path d="M40 20v-5h6v13"/><path d="M26 42c0-5 6-8 6-8s6 3 6 8a6 6 0 0 1-12 0z"/></g>`,
  repairKit: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M12 26h40v24H12z"/><path d="M24 26v-6h16v6M28 36h8M32 32v8"/></g>`,
  flare: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M32 12l4 12 12 4-12 4-4 12-4-12-12-4 12-4z"/><path d="M24 50l4-8M40 50l-4-8M32 54v-6"/></g>`,
  pearl: c => `<g stroke="${c}" stroke-width="3" fill="none"><circle cx="32" cy="34" r="15"/><path d="M24 26a9 9 0 0 1 7-5"/><circle cx="38" cy="41" r="3" fill="${c}" fill-opacity=".5" stroke="none"/></g>`,
  depthCharge: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M22 20h20l4 30H18z"/><path d="M22 20v-5h20v5M28 15V9h8v6"/><path d="M32 28v14M26 34l6-6 6 6"/><path d="M14 50l-4 6M50 50l4 6"/></g>`,
  // 竿：導環數、握柄、捲線器與竿尖發光隨等級改變，升級後圖示一眼可辨
  rod: (c, tier) => {
    const t = Math.max(1, Math.min(50, tier || 1));
    const guides = t <= 10 ? Math.min(6, 1 + Math.floor((t - 1) / 1.6)) : Math.min(12, 6 + Math.floor((t - 10) / 4));
    let rings = '';
    for (let i = 0; i < guides; i++) {
      const q = (i + 1) / (guides + 1);
      const x = 14 + q * 32, y = 52 - q * 40, rr = 2.6 - q * 1.2;
      rings += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(1)}" stroke="${t >= 7 ? '#dff6ff' : c}" stroke-width="1.6"/>`;
    }
    const grip = t >= 2 ? `<path d="M14 52l7-9" stroke="${c}" stroke-width="6" stroke-linecap="round" opacity=".85"/>` : '';
    const reel = t >= 6
      ? `<rect x="20" y="38" width="10" height="7" rx="2" stroke="#8fe9ff" fill="#123040" fill-opacity=".8"/><circle cx="25" cy="41.5" r="1.8" fill="#8fe9ff"/>`
      : `<circle cx="25" cy="41" r="4.5" stroke="${c}"/>`;
    const glow = t >= 9 ? `<circle cx="46" cy="12" r="3" fill="#bff4ff" fill-opacity=".8"/>` : '';
    return `<g stroke="${c}" stroke-width="3" fill="none"><path d="M14 52L46 12"/><path d="M46 12c3 8 3 14 0 20"/>${grip}${rings}${reel}${glow}<path d="M25 41c-2 8-6 10-10 10M15 51h-4"/></g>`;
  },
  // 小刀：刀身長度、血槽、護手與刀柄寶石隨等級改變，升級預覽一眼可辨
  knife: (c, tier) => {
    const t = Math.max(1, Math.min(30, tier || 1));
    const tipY = Math.max(5, 14 - Math.floor(t / 4));
    const shine = t >= 6 ? '#eaffff' : c;
    const fuller = t >= 4 ? `<path d="M29 36l11-13" stroke="${shine}" stroke-opacity=".65" stroke-width="1.4"/>` : '';
    const gem = t >= 7 ? `<circle cx="18" cy="47" r="2.4" fill="#c9f6ff" stroke="none"/>` : '';
    const aura = t >= 10 ? `<circle cx="40" cy="18" r="5" fill="#bff4ff" fill-opacity=".16" stroke="none"/>` : '';
    return `<g stroke="${c}" stroke-width="3" fill="none" stroke-linejoin="round"><path d="M13 53l11-11" stroke-width="5" stroke-linecap="round"/><path d="M23 39l-5 5M23 39l5-5" stroke="#d9b26a" stroke-width="3"/><path d="M25 37L48 ${tipY}L31 41z" fill="${c}" fill-opacity=".22"/>${aura}${fuller}${gem}</g>`;
  },
  spear: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M12 52L44 16"/><path d="M44 16l8-6-2 9-6 3z"/><path d="M24 40l6 6"/></g>`,
  harpoon: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M12 52L42 18"/><path d="M42 18l10-8-2 10-8 4z"/><path d="M42 18l-6 8"/></g>`,
  hook: c => `<g stroke="${c}" stroke-width="3" fill="none"><circle cx="32" cy="12" r="4"/><path d="M32 16v28c0 8-14 10-18 2"/><path d="M14 46l-4 4"/></g>`,
  diveGear: c => `<g stroke="${c}" stroke-width="3" fill="none"><path d="M12 26h40v12c0 8-8 12-20 12S12 46 12 38z"/><path d="M24 38h16"/><path d="M44 20h8v26"/></g>`,
  helm: c => `<g stroke="${c}" stroke-width="3" fill="none"><circle cx="32" cy="32" r="18"/><circle cx="32" cy="32" r="6"/><path d="M32 14v12M32 38v12M14 32h12M38 32h12M20 20l8 8M36 36l8 8M44 20l-8 8M28 36l-8 8"/></g>`
};

// 少量材質高光：液體、金屬、玻璃與珍珠用不同反光形狀，讓縮圖不再全是同一種線條
const INV_SPEC = {
  water: '<ellipse cx="26" cy="34" rx="3" ry="6" fill="#eaffff" fill-opacity=".45" transform="rotate(28 26 34)"/>',
  metal: '<path d="M25 23a10 10 0 0 1 8-3" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>',
  alloy: '<path d="M26 17l8 7" fill="none" stroke="#ffffff" stroke-opacity=".42" stroke-width="2" stroke-linecap="round"/>',
  electronics: '<path d="M23 23h12" fill="none" stroke="#ffffff" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"/>',
  pearl: '<circle cx="27" cy="29" r="4" fill="#ffffff" fill-opacity=".22"/><circle cx="25" cy="27" r="1.6" fill="#ffffff" fill-opacity=".7"/>',
  fishRaw: '<path d="M22 28c5-4 11-4 16 0" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width="2" stroke-linecap="round"/>',
  fuel: '<path d="M23 24v12" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width="2" stroke-linecap="round"/>',
  flare: '<circle cx="32" cy="28" r="4" fill="#fff3d0" fill-opacity=".28"/>',
  depthCharge: '<path d="M24 24v18" fill="none" stroke="#ffffff" stroke-opacity=".26" stroke-width="2" stroke-linecap="round"/>',
  rod: '<path d="M30 20l12-8" fill="none" stroke="#ffffff" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"/>',
  rodHi: '<path d="M30 20l12-8" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/><circle cx="46" cy="12" r="3" fill="#eaffff" fill-opacity=".35"/>',
  knife: '<path d="M28 36l13-14" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round"/>',
  knifeHi: '<path d="M28 36l13-14" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/><circle cx="40" cy="18" r="4" fill="#eaffff" fill-opacity=".3"/>'
};

T.inv = function (key, size, tier) {
  const color = INV_COLOR[key] || '#63e2ff';
  const tt = ((key === 'rod' || key === 'knife') && tier) ? Math.max(1, Math.min(50, tier | 0)) : 0;
  const shape = (INV_SHAPE[key] || INV_SHAPE.alloy)(color, tt);
  const spec = (key === 'knife' && tt >= 7) ? INV_SPEC.knifeHi
    : (INV_SPEC[key] || (key === 'rod' && tt >= 10 ? INV_SPEC.rodHi : '') || '');
  return frame('inv-' + key + (tt ? '-' + tt : ''), color, shape + spec, size);
};

T.item = function (item, size) {
  if (!item) return T.inv('alloy', size);
  const rarity = (OS.Catalog && OS.Catalog.RARITY && OS.Catalog.RARITY[item.rarity]) || { color: '#9fb3c8' };
  const color = rarity.color;
  const h = hash(item.id);
  const dots = Math.max(1, Math.min(6, item.tier || 1));
  let gems = '';
  for (let i = 0; i < dots; i++) {
    gems += `<circle cx="${16 + i * 6.4}" cy="54" r="1.8" fill="${color}" fill-opacity=".85"/>`;
  }
  const ring = item.permanent
    ? `<circle cx="32" cy="31" r="23" fill="none" stroke="#ffc857" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="3 3"/>`
    : '';
  const bolt = item.instant ? `<path d="M46 8 L40 20 L46 19 L39 31" fill="none" stroke="#ffc857" stroke-width="2"/>` : '';
  return frame(item.id, color, `${ring}${bolt}
    <text x="32" y="43" text-anchor="middle" font-size="27" font-family="Segoe UI Emoji,Noto Sans TC,sans-serif">${esc(item.icon || '◈')}</text>
    ${gems}`, size);
};

T.fish = function (f, known, size) {
  const color = known ? rgb(f.color, '#63e2ff') : '#253a46';
  const h = hash(f.id);
  const fin = 12 + (h % 6);
  const body = `<path d="M18 32 Q30 17 46 28 Q50 32 46 36 Q30 47 18 32 Z" fill="${color}" fill-opacity=".92"/>
    <path d="M18 32 L8 ${32 - fin} L10 32 L8 ${32 + fin} Z" fill="${color}" fill-opacity=".78"/>
    <path d="M30 22 L35 13 L39 24 Z" fill="${color}" fill-opacity=".62"/>
    <circle cx="41" cy="30" r="1.7" fill="#081d28"/>
    <circle cx="${50 + (h % 6)}" cy="${18 + ((h >> 3) % 8)}" r="2" fill="#9fd8e8" fill-opacity=".45"/>`;
  const mark = known ? '' : `<text x="32" y="39" text-anchor="middle" font-size="22" font-weight="700" fill="#9fb3c8">?</text>`;
  return frame('fish-' + f.id, color, body + mark, size);
};

const WIKI_ART = {
  start: ['🌅', '#ffc857'], controls: ['⌨️', '#9fb3c8'], survival: ['💧', '#63e2ff'],
  fishing: ['🎣', '#7dffb2'], build: ['🔨', '#ffb06b'], travel: ['⛵', '#5db6ff'],
  threat: ['🦈', '#ff6b6b'], economy: ['🪙', '#ffc857'], world: ['🌊', '#5db6ff'],
  progress: ['📈', '#b98bff'], about: ['🏢', '#63e2ff']
};
T.wiki = function (id, size) {
  const a = WIKI_ART[id] || ['📘', '#63e2ff'];
  return frame('wiki-' + id, a[1], `<text x="32" y="43" text-anchor="middle" font-size="30" font-family="Segoe UI Emoji,Noto Sans TC,sans-serif">${a[0]}</text>`, size);
};

})(window.OS);
