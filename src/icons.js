/* ============================================================================
   Ocean Survival: Deep Horizon  —  icons.js
   純 SVG 向量圖示（無外部資源）：熱鍵欄、觸控按鈕、生命狀態共用
   ========================================================================== */
'use strict';
(function (OS) {
const PATHS = {
  water:    '<path d="M12 3s6 6.5 6 10.5A6 6 0 0 1 6 13.5C6 9.5 12 3 12 3z"/>',
  food:     '<path d="M4 12c3-4 9-4 12 0-3 4-9 4-12 0z"/><path d="M16 12l4-3v6z"/><circle cx="8" cy="11" r=".9" fill="currentColor" stroke="none"/>',
  crop:     '<path d="M20 4C10 4 5 9 5 16c0 2 1 4 1 4s2-1 4-3c4-4 6-9 10-13z"/><path d="M5 20c3-5 7-8 11-10"/>',
  bandage:  '<rect x="5" y="9" width="14" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M10 10l4 4M14 10l-4 4"/>',
  flare:    '<path d="M12 3c1 4-2 5-2 8a2 2 0 0 0 4 0c0-1-.5-2-.5-2 2 1.5 3.5 3.5 3.5 6a5 5 0 0 1-10 0c0-4 5-6 5-12z"/>',
  rod:      '<path d="M5 19L18 4"/><path d="M18 4c1.5 3 1.5 6 0 9"/><path d="M11 13v5a3 3 0 0 1-6 0"/>',
  spear:    '<path d="M5 19L17 6"/><path d="M17 6l4-3-1 5-3 1z"/><path d="M9 15l3 3"/>',
  harpoon:  '<path d="M4 19L16 7"/><path d="M16 7l4-3-1 4 2 1-4-2z"/><path d="M8 15l3 3"/>',
  hook:     '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M6 11h12M4 15a8 8 0 0 0 16 0"/>',
  attack:   '<path d="M19 3v6l-9 9-3-3 9-9h3z"/><path d="M7 15l2 2-4 4-2-2z"/>',
  knife:    '<path d="M20 3l-8 8-2-2 8-8z"/><path d="M10 9L5 19l3-1 3-3 2-2z"/><path d="M6 16l3 3"/>',
  hand:     '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V7a1.5 1.5 0 0 1 3 0v7c0 4-2 6-5 6s-5-2-5-5v-4a1.5 1.5 0 0 1 3 0"/>',
  jump:     '<path d="M5 15l7-7 7 7"/>',
  dive:     '<path d="M5 9l7 7 7-7"/>',
  talk:     '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  pause:    '<path d="M8 5v14M16 5v14"/>',
  menu:     '<path d="M4 6h16M4 12h16M4 18h16"/>',
  waypoint: '<path d="M5 21V3"/><path d="M5 4c4-3 8 3 13 0v10c-5 3-9-3-13 0z"/>',
  inv:      '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
  build:    '<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 10L4 20l4-1 4-6"/>',
  craft:    '<path d="M4 9h16l-2 4H6z"/><path d="M9 13v5h6v-5"/>',
  market:   '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9 9h6M9 15h6"/>',
  upgrade:  '<path d="M12 20V5M6 11l6-6 6 6"/>',
  codex:    '<path d="M5 4h7v16H5zM12 4h7v16h-7z"/><path d="M8 8h2M14 8h2"/>',
  wiki:     '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .8-1.5 1.3-1.5 2.5M12 17h.01"/>',
  help:     '<circle cx="12" cy="12" r="9"/><path d="M12 8v.5M12 11v5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>',
  flash:    '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  cycle:    '<path d="M4 8h12l-3-3M20 16H8l3 3"/>',
  rotate:   '<path d="M20 12a8 8 0 1 1-3-6"/><path d="M20 4v5h-5"/>',
  close:    '<path d="M6 6l12 12M18 6L6 18"/>',
  eye:      '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>',
  play:     '<path d="M8 5l11 7-11 7z"/>',
  plus:     '<path d="M12 5v14M5 12h14"/>',
  load:     '<path d="M12 3v11M8 10l4 4 4-4"/><path d="M4 17v3h16v-3"/>',
  user:     '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  cloud:    '<path d="M7 18h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.4A3.4 3.4 0 0 0 7 18z"/>',
  heart:    '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  bolt:     '<path d="M13 3L6 13h5l-1 8 8-11h-5z"/>',
  sanity:   '<path d="M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z"/>',
  warmth:   '<path d="M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
  oxygen:   '<circle cx="9" cy="15" r="4"/><circle cx="16" cy="9" r="3"/>'
};

OS.Icons = {
  html(id, cls) {
    if (!PATHS[id]) return '';
    return '<svg class="' + (cls || 'ui-icon') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + id + '"></use></svg>';
  },
  install() {
    if (document.getElementById('os-icons')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'os-icons';
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    let defs = '<defs>';
    for (const id in PATHS) {
      defs += '<symbol id="i-' + id + '" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
        ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + PATHS[id] + '</symbol>';
    }
    defs += '</defs>';
    svg.innerHTML = defs;
    document.body.insertBefore(svg, document.body.firstChild);
  }
};
})(window.OS);
