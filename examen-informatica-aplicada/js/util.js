/* Utilidades comunes: azar reproducible, mezcla, formato. Sin dependencias. */
(function (G) {
  'use strict';
  function hashStr(s) { // FNV-1a 32 bits
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rngDesde(semilla) { // mulberry32
    let a = (typeof semilla === 'number' ? semilla : hashStr(String(semilla))) >>> 0;
    const r = function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.entero = (min, max) => min + Math.floor(r() * (max - min + 1));
    r.elegir = (arr) => arr[Math.floor(r() * arr.length)];
    r.mezclar = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    r.tomar = (arr, n) => r.mezclar(arr).slice(0, n);
    return r;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function num(n, dec) { // 1234.5 -> "1.234,50"
    const d = dec == null ? 2 : dec;
    const neg = n < 0; n = Math.abs(n);
    let [ent, fr] = n.toFixed(d).split('.');
    ent = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + ent + (fr ? ',' + fr : '');
  }
  function redondear(x, d) { const f = Math.pow(10, d || 0); return Math.round((x + Number.EPSILON) * f) / f; }
  function el(tag, attrs, html) { const e = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } if (html != null) e.innerHTML = html; return e; }
  G.U = { hashStr, rngDesde, esc, num, redondear, el };
})(typeof window !== 'undefined' ? window : globalThis);
