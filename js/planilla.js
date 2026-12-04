/* Planilla de cálculo simulada (estilo Hojas de cálculo de Google, en español).
   Motor de fórmulas propio: SUMA, PROMEDIO, CONTAR, CONTARA, MAX, MIN, SI,
   CONTAR.SI, SUMAR.SI, REDONDEAR (y sus nombres en inglés), operadores + - * / ^ & y comparaciones.
   Separador de argumentos: ";" (también acepta ","). Decimales con "," o ".". */
(function (G) {
  'use strict';
  const U = G.U;
  const ERR = (e) => ({ err: e });
  const esErr = (v) => v && typeof v === 'object' && 'err' in v;

  function colNum(letras) { let n = 0; for (const ch of letras.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
  function colLetra(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function partir(ref) { const m = /^\$?([A-Z]{1,2})\$?(\d+)$/i.exec(ref); return m ? { c: colNum(m[1]), f: parseInt(m[2], 10) - 1 } : null; }
  function armar(c, f) { return colLetra(c) + (f + 1); }

  // ---------- Lectura de lo que escribe el usuario ----------
  function interpretarEntrada(raw) {
    if (raw == null) return null;
    const s = String(raw).trim();
    if (s === '') return null;
    if (s[0] === '=') return { formula: s };
    let t = s.replace(/^\$\s*/, '').replace(/^U\$S\s*/i, '');
    let pct = false;
    if (/%$/.test(t)) { pct = true; t = t.slice(0, -1).trim(); }
    // 1.234,56 | 1234,56 | 1234.56 | 1234
    let n = null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) n = parseFloat(t.replace(/\./g, '').replace(',', '.'));
    else if (/^-?\d+(,\d+)?$/.test(t)) n = parseFloat(t.replace(',', '.'));
    else if (/^-?\d*\.\d+$/.test(t)) n = parseFloat(t);
    if (n !== null && !isNaN(n)) return pct ? n / 100 : n;
    return s; // texto
  }

  // ---------- Tokenizador ----------
  function tokenizar(src) {
    const t = []; let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') { let j = i + 1, s = ''; while (j < src.length) { if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += src[j++]; } if (j >= src.length) throw 'sintaxis'; t.push({ k: 'str', v: s }); i = j + 1; continue; }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        const m = /^\d*(?:[.,]\d+)?/.exec(src.slice(i)); // coma decimal sólo si va seguida de dígitos
        t.push({ k: 'num', v: parseFloat(m[0].replace(',', '.')) }); i += m[0].length; continue;
      }
      if (/[A-Za-zÁÉÍÓÚÑáéíóúñ_$]/.test(ch)) {
        const m = /^[A-Za-zÁÉÍÓÚÑáéíóúñ_$][A-Za-zÁÉÍÓÚÑáéíóúñ_.$0-9]*/.exec(src.slice(i));
        t.push({ k: 'name', v: m[0] }); i += m[0].length; continue;
      }
      const dos = src.substr(i, 2);
      if (dos === '<=' || dos === '>=' || dos === '<>') { t.push({ k: 'op', v: dos }); i += 2; continue; }
      if ('+-*/^&=<>%():;,'.includes(ch)) { t.push({ k: 'op', v: ch }); i++; continue; }
      throw 'sintaxis';
    }
    return t;
  }

  // ---------- Analizador (descenso recursivo) ----------
  function analizar(src) {
    const tk = tokenizar(src); let p = 0;
    const ver = () => tk[p]; const es = (v) => tk[p] && tk[p].k === 'op' && tk[p].v === v;
    const tomar = (v) => { if (!es(v)) throw 'sintaxis'; p++; };
    function expr() { return comparacion(); }
    function comparacion() { let a = concat(); while (tk[p] && tk[p].k === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(tk[p].v)) { const o = tk[p++].v; a = { t: 'bin', o, a, b: concat() }; } return a; }
    function concat() { let a = suma(); while (es('&')) { p++; a = { t: 'bin', o: '&', a, b: suma() }; } return a; }
    function suma() { let a = termino(); while (es('+') || es('-')) { const o = tk[p++].v; a = { t: 'bin', o, a, b: termino() }; } return a; }
    function termino() { let a = potencia(); while (es('*') || es('/')) { const o = tk[p++].v; a = { t: 'bin', o, a, b: potencia() }; } return a; }
    function potencia() { let a = unario(); while (es('^')) { p++; a = { t: 'bin', o: '^', a, b: unario() }; } return a; }
    function unario() { if (es('-')) { p++; return { t: 'neg', a: unario() }; } if (es('+')) { p++; return unario(); } return postfijo(); }
    function postfijo() { let a = primario(); while (es('%')) { p++; a = { t: 'bin', o: '/', a, b: { t: 'num', v: 100 } }; } return a; }
    function primario() {
      const x = ver(); if (!x) throw 'sintaxis';
      if (x.k === 'num') { p++; return { t: 'num', v: x.v }; }
      if (x.k === 'str') { p++; return { t: 'str', v: x.v }; }
      if (es('(')) { p++; const e = expr(); tomar(')'); return e; }
      if (x.k === 'name') {
        p++;
        const nom = x.v.toUpperCase();
        if (es('(')) {
          p++; const args = [];
          if (!es(')')) { args.push(expr()); while (es(';') || es(',')) { p++; args.push(expr()); } }
          tomar(')'); return { t: 'fn', n: nom, args };
        }
        const r = partir(nom);
        if (r) {
          if (es(':')) { p++; const y = ver(); if (!y || y.k !== 'name' || !partir(y.v)) throw 'sintaxis'; p++; return { t: 'rango', a: r, b: partir(y.v) }; }
          return { t: 'ref', r };
        }
        if (nom === 'VERDADERO' || nom === 'TRUE') return { t: 'bool', v: true };
        if (nom === 'FALSO' || nom === 'FALSE') return { t: 'bool', v: false };
        return { t: 'nombre', v: nom };
      }
      throw 'sintaxis';
    }
    const e = expr(); if (p < tk.length) throw 'sintaxis'; return e;
  }

  const ALIAS = { SUM: 'SUMA', AVERAGE: 'PROMEDIO', COUNT: 'CONTAR', COUNTA: 'CONTARA', IF: 'SI', COUNTIF: 'CONTAR.SI', SUMIF: 'SUMAR.SI', ROUND: 'REDONDEAR' };

  // ---------- Hoja ----------
  function Hoja(cols, filas) { this.cols = cols; this.filas = filas; this.celdas = {}; this.cache = {}; }
  Hoja.prototype.raw = function (ref) { const c = this.celdas[ref.toUpperCase()]; return c ? c.raw : ''; };
  Hoja.prototype.fmt = function (ref) { const c = this.celdas[ref.toUpperCase()]; return (c && c.fmt) || {}; };
  Hoja.prototype.poner = function (ref, raw) { ref = ref.toUpperCase(); const c = this.celdas[ref] || (this.celdas[ref] = { raw: '' }); c.raw = raw == null ? '' : String(raw); this.cache = {}; };
  Hoja.prototype.ponerFmt = function (ref, k, v) { ref = ref.toUpperCase(); const c = this.celdas[ref] || (this.celdas[ref] = { raw: '' }); c.fmt = c.fmt || {}; if (v === undefined || v === null || v === false) delete c.fmt[k]; else c.fmt[k] = v; };
  Hoja.prototype.esFormula = function (ref) { return /^\s*=/.test(this.raw(ref)); };
  Hoja.prototype.valor = function (ref) {
    ref = ref.toUpperCase();
    if (ref in this.cache) { const v = this.cache[ref]; return v === Hoja.CALC ? ERR('#REF!') : v; }
    const ent = interpretarEntrada(this.raw(ref));
    if (ent === null || typeof ent !== 'object') { this.cache[ref] = ent; return ent; }
    this.cache[ref] = Hoja.CALC;
    let v;
    try { v = this.evaluar(analizar(ent.formula.slice(1))); if (Array.isArray(v)) v = ERR('#VALOR!'); if (v === null) v = 0; }
    catch (e) { v = ERR(e === 'sintaxis' ? '#ERROR!' : (typeof e === 'string' ? e : '#ERROR!')); }
    this.cache[ref] = v; return v;
  };
  Hoja.CALC = { calc: true };
  Hoja.prototype.recalcular = function () { this.cache = {}; };
  Hoja.prototype.clonar = function () { const h = new Hoja(this.cols, this.filas); h.celdas = JSON.parse(JSON.stringify(this.celdas)); return h; };
  Hoja.prototype.exportar = function () { return JSON.parse(JSON.stringify(this.celdas)); };
  Hoja.prototype.importar = function (c) { this.celdas = JSON.parse(JSON.stringify(c || {})); this.cache = {}; };

  function aNum(v) { if (esErr(v)) throw v.err; if (v === null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; const n = interpretarEntrada(v); if (typeof n === 'number') return n; throw '#VALOR!'; }
  function aTexto(v) { if (esErr(v)) throw v.err; if (v === null) return ''; if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO'; if (typeof v === 'number') return String(U.redondear(v, 10)).replace('.', ','); return String(v); }
  function aplanar(args, ctx) { const out = []; for (const a of args) { const v = ctx.evaluar(a, true); if (Array.isArray(v)) v.forEach(x => out.push({ v: x, deRango: true })); else out.push({ v, deRango: false }); } return out; }
  function cumple(v, crit) {
    let op = '=', val = crit;
    if (typeof crit === 'string') { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(crit); op = m[1] || '='; val = interpretarEntrada(m[2]); if (val === null) val = ''; }
    if (typeof val === 'number') { if (typeof v !== 'number') return op === '<>'; return { '=': v === val, '<>': v !== val, '<': v < val, '>': v > val, '<=': v <= val, '>=': v >= val }[op]; }
    const a = String(v == null ? '' : v).toLowerCase(), b = String(val).toLowerCase();
    return op === '<>' ? a !== b : op === '=' ? a === b : false;
  }

  Hoja.prototype.evaluar = function (n, permitirRango) {
    const self = this;
    switch (n.t) {
      case 'num': return n.v; case 'str': return n.v; case 'bool': return n.v;
      case 'nombre': throw '#NOMBRE?';
      case 'ref': { if (n.r.c >= this.cols || n.r.f >= this.filas) throw '#REF!'; const v = this.valor(armar(n.r.c, n.r.f)); if (esErr(v)) throw v.err; return v; }
      case 'rango': {
        if (!permitirRango) throw '#VALOR!';
        const c1 = Math.min(n.a.c, n.b.c), c2 = Math.max(n.a.c, n.b.c), f1 = Math.min(n.a.f, n.b.f), f2 = Math.max(n.a.f, n.b.f), out = [];
        for (let f = f1; f <= f2; f++) for (let c = c1; c <= c2; c++) { const v = this.valor(armar(c, f)); if (esErr(v)) throw v.err; out.push(v); }
        return out;
      }
      case 'neg': return -aNum(this.evaluar(n.a));
      case 'bin': {
        const a = this.evaluar(n.a), b = this.evaluar(n.b);
        switch (n.o) {
          case '+': return aNum(a) + aNum(b); case '-': return aNum(a) - aNum(b); case '*': return aNum(a) * aNum(b);
          case '/': { const d = aNum(b); if (d === 0) throw '#DIV/0!'; return aNum(a) / d; }
          case '^': return Math.pow(aNum(a), aNum(b)); case '&': return aTexto(a) + aTexto(b);
          default: {
            let x = a, y = b;
            if (typeof x === 'number' || typeof y === 'number') { if (typeof x !== 'number' && x !== null) { x = String(x).toLowerCase(); y = String(y).toLowerCase(); } else { x = aNum(x); y = aNum(y); } }
            else { x = aTexto(x).toLowerCase(); y = aTexto(y).toLowerCase(); }
            return { '=': x === y, '<>': x !== y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y }[n.o];
          }
        }
      }
      case 'fn': {
        const nom = ALIAS[n.n] || n.n; const A = n.args;
        const nums = () => { const r = []; for (const x of aplanar(A, self)) { if (esErr(x.v)) throw x.v.err; if (x.deRango) { if (typeof x.v === 'number') r.push(x.v); } else r.push(aNum(x.v)); } return r; };
        switch (nom) {
          case 'SUMA': return nums().reduce((s, x) => s + x, 0);
          case 'PROMEDIO': { const r = nums(); if (!r.length) throw '#DIV/0!'; return r.reduce((s, x) => s + x, 0) / r.length; }
          case 'MAX': { const r = nums(); return r.length ? Math.max(...r) : 0; }
          case 'MIN': { const r = nums(); return r.length ? Math.min(...r) : 0; }
          case 'CONTAR': return aplanar(A, self).filter(x => typeof x.v === 'number' || (!x.deRango && typeof interpretarEntrada(x.v) === 'number')).length;
          case 'CONTARA': return aplanar(A, self).filter(x => x.v !== null && x.v !== '').length;
          case 'SI': { if (A.length < 2 || A.length > 3) throw '#N/A'; const c = this.evaluar(A[0]); const ok = typeof c === 'boolean' ? c : aNum(c) !== 0; return ok ? this.evaluar(A[1]) : (A.length > 2 ? this.evaluar(A[2]) : false); }
          case 'CONTAR.SI': { if (A.length !== 2) throw '#N/A'; const r = this.evaluar(A[0], true); const cr = this.evaluar(A[1]); return (Array.isArray(r) ? r : [r]).filter(v => cumple(v, cr)).length; }
          case 'SUMAR.SI': { if (A.length < 2) throw '#N/A'; const r = this.evaluar(A[0], true); const cr = this.evaluar(A[1]); const s = A[2] ? this.evaluar(A[2], true) : r; const rr = Array.isArray(r) ? r : [r], ss = Array.isArray(s) ? s : [s]; let t = 0; rr.forEach((v, i) => { if (cumple(v, cr) && typeof ss[i] === 'number') t += ss[i]; }); return t; }
          case 'REDONDEAR': return U.redondear(aNum(this.evaluar(A[0])), A[1] ? aNum(this.evaluar(A[1])) : 0);
          default: throw '#NOMBRE?';
        }
      }
    }
    throw '#ERROR!';
  };

  // Desplaza referencias relativas al copiar (respeta $ y textos entre comillas)
  function desplazar(raw, df, dc) {
    if (!/^\s*=/.test(raw)) return raw;
    return raw.split('"').map((seg, i) => i % 2 ? seg : seg.replace(/(?<![A-Za-z_.0-9])(\$?)([A-Za-z]{1,2})(\$?)(\d+)(?![A-Za-z_(0-9])/g, (m, d1, col, d2, fil) => {
      let c = colNum(col), f = parseInt(fil, 10) - 1;
      if (!d1) c += dc; if (!d2) f += df;
      if (c < 0 || f < 0) return '#REF!';
      return d1 + colLetra(c) + d2 + (f + 1);
    })).join('"');
  }

  function mostrar(v, fmt) {
    fmt = fmt || {};
    if (v === null || v === undefined) return '';
    if (esErr(v)) return v.err;
    if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
    if (typeof v === 'number') {
      if (fmt.num === 'moneda') return '$ ' + U.num(v, 2);
      if (fmt.num === 'porcentaje') return U.num(v * 100, Math.abs(v * 100 - Math.round(v * 100)) > 1e-9 ? 2 : 0) + '%';
      const r = U.redondear(v, 2); return Number.isInteger(r) ? U.num(r, 0) : U.num(r, 2).replace(/0$/, '');
    }
    return String(v);
  }

  // ---------- Interfaz ----------
  /* opciones: { cols, filas, celdas, bloqueadas:Set, anchos:{A:120}, alCambiar(celdas) } */
  function montar(cont, op) {
    const hoja = new Hoja(op.cols, op.filas); hoja.importar(op.celdas);
    const bloq = new Set((op.bloqueadas || []).map(x => x.toUpperCase()));
    let sel = { c: 0, f: 0 }, ancla = { c: 0, f: 0 }, editando = false, portapapeles = null;
    cont.innerHTML = '';
    const app = U.el('div', { class: 'pl-app', tabindex: '0' });
    app.innerHTML = `
      <div class="pl-titulo"><span class="pl-logo">▦</span> <b>${U.esc(op.nombre || 'Hoja de cálculo')}</b> <span class="pl-menu">Archivo&nbsp; Editar&nbsp; Ver&nbsp; Insertar&nbsp; Formato&nbsp; Datos</span></div>
      <div class="pl-barra">
        <button data-a="negrita" title="Negrita"><b>B</b></button>
        <button data-a="moneda" title="Formato de moneda">$</button>
        <button data-a="porcentaje" title="Formato de porcentaje">%</button>
        <button data-a="normal" title="Formato numérico automático">123</button>
        <span class="pl-sep"></span>
        <button data-a="izq" title="Alinear a la izquierda">⯇≡</button>
        <button data-a="centro" title="Centrar">≡</button>
        <button data-a="der" title="Alinear a la derecha">≡⯈</button>
        <button data-a="bordes" title="Bordes (todos)">▦ Bordes</button>
        <button data-a="fondo" title="Color de relleno">🎨 Relleno</button>
        <span class="pl-sep"></span>
        <button data-a="copiar" title="Copiar (Ctrl+C)">Copiar</button>
        <button data-a="pegar" title="Pegar (Ctrl+V)">Pegar</button>
        <button data-a="rellenar" title="Rellenar hacia abajo (Ctrl+D)">Rellenar ↓</button>
        <button data-a="borrar" title="Borrar contenido (Supr)">Borrar</button>
      </div>
      <div class="pl-fx"><span class="pl-nombre">A1</span><span class="pl-fxl">fx</span><input class="pl-entrada" spellcheck="false" autocomplete="off"></div>
      <div class="pl-grilla-cont"><table class="pl-grilla"></table></div>
      <div class="pl-aviso" aria-live="polite"></div>
      <div class="pl-pestanias"><span class="pl-pest act">${U.esc(op.hojaNombre || 'Hoja 1')}</span></div>`;
    cont.appendChild(app);
    const tabla = app.querySelector('.pl-grilla'), entrada = app.querySelector('.pl-entrada'), nombreCelda = app.querySelector('.pl-nombre'), aviso = app.querySelector('.pl-aviso');
    let html = '<thead><tr><th class="pl-esq"></th>';
    for (let c = 0; c < op.cols; c++) html += `<th style="${op.anchos && op.anchos[colLetra(c)] ? 'min-width:' + op.anchos[colLetra(c)] + 'px' : ''}">${colLetra(c)}</th>`;
    html += '</tr></thead><tbody>';
    for (let f = 0; f < op.filas; f++) { html += `<tr><th>${f + 1}</th>`; for (let c = 0; c < op.cols; c++) html += `<td data-c="${c}" data-f="${f}"></td>`; html += '</tr>'; }
    tabla.innerHTML = html + '</tbody>';
    const td = (c, f) => tabla.querySelector(`td[data-c="${c}"][data-f="${f}"]`);
    let avisoT;
    function avisar(t) { aviso.textContent = t; aviso.classList.add('ver'); clearTimeout(avisoT); avisoT = setTimeout(() => aviso.classList.remove('ver'), 2600); }
    function rango() { return { c1: Math.min(sel.c, ancla.c), c2: Math.max(sel.c, ancla.c), f1: Math.min(sel.f, ancla.f), f2: Math.max(sel.f, ancla.f) }; }
    function cadaSel(fn) { const r = rango(); for (let f = r.f1; f <= r.f2; f++) for (let c = r.c1; c <= r.c2; c++) fn(armar(c, f), c, f); }
    function pintar() {
      hoja.recalcular();
      const r = rango();
      for (let f = 0; f < op.filas; f++) for (let c = 0; c < op.cols; c++) {
        const ref = armar(c, f), cel = td(c, f), fm = hoja.fmt(ref), v = hoja.valor(ref);
        cel.textContent = mostrar(v, fm);
        cel.className = (typeof v === 'number' ? 'n ' : '') + (esErr(v) ? 'err ' : '') + (fm.negrita ? 'b ' : '') + (fm.bordes ? 'bd ' : '') + (fm.fondo ? 'fd ' : '') + (fm.alin ? 'al-' + fm.alin + ' ' : '') + (bloq.has(ref) ? 'lock ' : '') +
          (c >= r.c1 && c <= r.c2 && f >= r.f1 && f <= r.f2 ? 'sel ' : '') + (c === sel.c && f === sel.f ? 'act' : '');
      }
      tabla.querySelectorAll('thead th').forEach((th, i) => th.classList.toggle('hl', i - 1 >= r.c1 && i - 1 <= r.c2));
      tabla.querySelectorAll('tbody th').forEach((th, i) => th.classList.toggle('hl', i >= r.f1 && i <= r.f2));
      nombreCelda.textContent = r.c1 === r.c2 && r.f1 === r.f2 ? armar(sel.c, sel.f) : armar(r.c1, r.f1) + ':' + armar(r.c2, r.f2);
      if (!editando) entrada.value = hoja.raw(armar(sel.c, sel.f));
    }
    function guardar() { if (op.alCambiar) op.alCambiar(hoja.exportar()); }
    function confirmar() {
      if (!editando) return; editando = false;
      const ref = armar(sel.c, sel.f);
      if (bloq.has(ref)) { avisar('Esa celda tiene datos de la consigna y no se puede cambiar.'); }
      else { hoja.poner(ref, entrada.value); guardar(); }
      app.classList.remove('editando');
    }
    function mover(dc, df, extender) { sel = { c: Math.max(0, Math.min(op.cols - 1, sel.c + dc)), f: Math.max(0, Math.min(op.filas - 1, sel.f + df)) }; if (!extender) ancla = { ...sel }; pintar(); td(sel.c, sel.f).scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    function empezarEdicion(texto) {
      const ref = armar(sel.c, sel.f);
      if (bloq.has(ref)) { avisar('Esa celda tiene datos de la consigna y no se puede cambiar.'); return false; }
      editando = true; app.classList.add('editando');
      if (texto !== undefined) entrada.value = texto;
      entrada.focus(); const L = entrada.value.length; entrada.setSelectionRange(L, L); return true;
    }
    function insertarRef(texto) { const a = entrada.selectionStart, b = entrada.selectionEnd; entrada.value = entrada.value.slice(0, a) + texto + entrada.value.slice(b); const p = a + texto.length; entrada.setSelectionRange(p, p); entrada.focus(); }
    let ultimaRefIns = null;
    tabla.addEventListener('mousedown', (e) => {
      const cel = e.target.closest('td'); if (!cel) return;
      const c = +cel.dataset.c, f = +cel.dataset.f;
      if (editando && /^=/.test(entrada.value) && armar(c, f) !== armar(sel.c, sel.f)) {
        e.preventDefault();
        const ref = armar(c, f);
        if (e.shiftKey && ultimaRefIns) { const v = entrada.value, pos = ultimaRefIns.pos; entrada.value = v.slice(0, pos) + ultimaRefIns.ref + ':' + ref + v.slice(pos + ultimaRefIns.ref.length); const p = pos + ultimaRefIns.ref.length + 1 + ref.length; entrada.setSelectionRange(p, p); ultimaRefIns = null; }
        else { ultimaRefIns = { ref, pos: entrada.selectionStart }; insertarRef(ref); }
        return;
      }
      confirmar();
      if (e.shiftKey) sel = { c, f }; else { sel = { c, f }; ancla = { c, f }; }
      pintar(); app.focus(); e.preventDefault();
    });
    tabla.addEventListener('mouseover', (e) => { if (e.buttons !== 1 || editando) return; const cel = e.target.closest('td'); if (!cel) return; sel = { c: +cel.dataset.c, f: +cel.dataset.f }; pintar(); });
    tabla.addEventListener('dblclick', (e) => { const cel = e.target.closest('td'); if (!cel) return; sel = ancla = { c: +cel.dataset.c, f: +cel.dataset.f }; pintar(); empezarEdicion(hoja.raw(armar(sel.c, sel.f))); });
    entrada.addEventListener('focus', () => { if (!editando) { if (!empezarEdicion()) app.focus(); } });
    entrada.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmar(); mover(0, e.shiftKey ? -1 : 1); app.focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); confirmar(); mover(e.shiftKey ? -1 : 1, 0); app.focus(); }
      else if (e.key === 'Escape') { editando = false; app.classList.remove('editando'); pintar(); app.focus(); }
      e.stopPropagation();
    });
    function copiar() { const r = rango(); portapapeles = { r, celdas: {} }; cadaSel((ref, c, f) => { portapapeles.celdas[(f - r.f1) + ',' + (c - r.c1)] = { raw: hoja.raw(ref), fmt: { ...hoja.fmt(ref) } }; }); avisar('Copiado: ' + nombreCelda.textContent); }
    function pegar() {
      if (!portapapeles) { avisar('Primero copiá una celda o un rango.'); return; }
      const r = rango(), pr = portapapeles.r, h = pr.f2 - pr.f1 + 1, w = pr.c2 - pr.c1 + 1;
      const filas = Math.max(h, r.f2 - r.f1 + 1), cols = Math.max(w, r.c2 - r.c1 + 1); let salteadas = 0;
      for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
        const f = r.f1 + i, c = r.c1 + j; if (f >= op.filas || c >= op.cols) continue;
        const ref = armar(c, f); if (bloq.has(ref)) { salteadas++; continue; }
        const o = portapapeles.celdas[(i % h) + ',' + (j % w)];
        hoja.poner(ref, desplazar(o.raw, f - (pr.f1 + i % h), c - (pr.c1 + j % w))); hoja.celdas[ref].fmt = { ...o.fmt };
      }
      if (salteadas) avisar('Algunas celdas tienen datos de la consigna y no se cambiaron.');
      guardar(); pintar();
    }
    function rellenar() { const r = rango(); if (r.f1 === r.f2) { avisar('Seleccioná desde la celda con la fórmula hacia abajo (Mayús + clic) y después Rellenar.'); return; } const orig = {}; for (let c = r.c1; c <= r.c2; c++) orig[c] = { raw: hoja.raw(armar(c, r.f1)), fmt: { ...hoja.fmt(armar(c, r.f1)) } }; for (let f = r.f1 + 1; f <= r.f2; f++) for (let c = r.c1; c <= r.c2; c++) { const ref = armar(c, f); if (bloq.has(ref)) continue; hoja.poner(ref, desplazar(orig[c].raw, f - r.f1, 0)); hoja.celdas[ref].fmt = { ...orig[c].fmt }; } guardar(); pintar(); }
    function borrar() { let s = 0; cadaSel((ref) => { if (bloq.has(ref)) { s++; return; } hoja.poner(ref, ''); }); if (s) avisar('Las celdas con datos de la consigna no se borran.'); guardar(); pintar(); }
    function formato(a) {
      const r = rango(), f0 = { ...hoja.fmt(armar(r.c1, r.f1)) }; // la primera celda decide si se activa o desactiva
      cadaSel((ref) => {
        if (a === 'negrita') hoja.ponerFmt(ref, 'negrita', !f0.negrita || undefined);
        else if (a === 'moneda' || a === 'porcentaje') hoja.ponerFmt(ref, 'num', a);
        else if (a === 'normal') hoja.ponerFmt(ref, 'num', undefined);
        else if (a === 'izq' || a === 'centro' || a === 'der') hoja.ponerFmt(ref, 'alin', a);
        else if (a === 'bordes') hoja.ponerFmt(ref, 'bordes', !f0.bordes || undefined);
        else if (a === 'fondo') hoja.ponerFmt(ref, 'fondo', !f0.fondo || undefined);
      });
      guardar(); pintar();
    }
    app.querySelector('.pl-barra').addEventListener('mousedown', (e) => e.preventDefault());
    app.querySelector('.pl-barra').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; confirmar(); const a = b.dataset.a;
      if (a === 'copiar') copiar(); else if (a === 'pegar') pegar(); else if (a === 'rellenar') rellenar(); else if (a === 'borrar') borrar(); else formato(a);
      app.focus();
    });
    app.addEventListener('keydown', (e) => {
      if (editando) return;
      const k = e.key, ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && (k === 'c' || k === 'C')) { e.preventDefault(); copiar(); return; }
      if (ctrl && (k === 'v' || k === 'V')) { e.preventDefault(); pegar(); return; }
      if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); rellenar(); return; }
      if (ctrl && (k === 'b' || k === 'B')) { e.preventDefault(); formato('negrita'); return; }
      const mov = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
      if (mov) { e.preventDefault(); mover(mov[0], mov[1], e.shiftKey); return; }
      if (k === 'Enter') { e.preventDefault(); if (e.shiftKey) mover(0, -1); else empezarEdicion(hoja.raw(armar(sel.c, sel.f))); return; }
      if (k === 'Tab') { e.preventDefault(); mover(e.shiftKey ? -1 : 1, 0); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); borrar(); return; }
      if (k === 'F2') { e.preventDefault(); empezarEdicion(hoja.raw(armar(sel.c, sel.f))); return; }
      if (k.length === 1 && !ctrl && !e.altKey) { e.preventDefault(); if (empezarEdicion('')) { entrada.value = k; } }
    });
    pintar();
    return { hoja, pintar };
  }

  G.Planilla = { Hoja, analizar, interpretarEntrada, desplazar, mostrar, montar, colLetra, colNum, armar, partir, esErr };
})(typeof window !== 'undefined' ? window : globalThis);
