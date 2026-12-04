/* Simuladores web de herramientas: Correo (estilo Gmail), Drive, Documentos y Mapas.
   Cada uno recibe { datos, estado, guardar } y modifica "estado" (objeto JSON). Sin dependencias. */
(function (G) {
  'use strict';
  const U = G.U, esc = U.esc;

  function modal(cont, titulo, cuerpoHtml, botones) {
    const fondo = U.el('div', { class: 'sim-modal-fondo' });
    fondo.innerHTML = `<div class="sim-modal" role="dialog" aria-label="${esc(titulo)}"><h4>${esc(titulo)}</h4><div class="sim-modal-cuerpo">${cuerpoHtml}</div><div class="sim-modal-bot"></div></div>`;
    const bot = fondo.querySelector('.sim-modal-bot');
    botones.forEach(b => { const x = U.el('button', { class: b.primario ? 'primario' : '' }, esc(b.texto)); x.addEventListener('click', () => { if (b.accion && b.accion(fondo) === false) return; fondo.remove(); }); bot.appendChild(x); });
    cont.appendChild(fondo);
    const pri = fondo.querySelector('input,select'); if (pri) pri.focus();
    return fondo;
  }
  const direcciones = (s) => String(s || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean);

  // =====================================================================
  // CORREO
  // =====================================================================
  function coincideFiltro(f, m) {
    const has = (campo, txt) => !txt || String(txt).toLowerCase().split(/\s+/).filter(Boolean).every(w => campo.toLowerCase().includes(w));
    if (!f.de && !f.para && !f.asunto && !f.contiene) return false;
    const de = (m.deNombre || '') + ' <' + m.de + '>';
    if (!has(de, f.de)) return false;
    if (!has(m.para || '', f.para)) return false;
    if (!has(m.asunto, f.asunto)) return false;
    if (!has(m.asunto + ' ' + m.cuerpo + ' ' + de, f.contiene)) return false;
    if (f.noContiene && String(f.noContiene).toLowerCase().split(/\s+/).filter(Boolean).some(w => (m.asunto + ' ' + m.cuerpo).toLowerCase().includes(w))) return false;
    return true;
  }
  function aplicarAcciones(f, est) { if (f.acciones.archivar) est.archivado = true; if (f.acciones.leido) est.leido = true; if (f.acciones.destacar) est.destacado = true; if (f.acciones.eliminar) est.eliminado = true; if (f.acciones.etiqueta && !est.etiquetas.includes(f.acciones.etiqueta)) est.etiquetas.push(f.acciones.etiqueta); }

  function montarCorreo(cont, ctx) {
    const D = ctx.datos, E = ctx.estado;
    E.enviados = E.enviados || []; E.filtros = E.filtros || []; E.etiquetas = E.etiquetas || (D.etiquetasIniciales || []).slice(); E.correos = E.correos || {};
    D.recibidos.forEach(m => { E.correos[m.id] = E.correos[m.id] || { etiquetas: [], archivado: false, leido: false, destacado: false, eliminado: false }; });
    let vista = { tipo: 'carpeta', nombre: 'Recibidos' }, buscando = null;
    cont.innerHTML = `<div class="gm-app">
      <div class="gm-top"><span class="gm-logo">✉ Correo</span><div class="gm-buscar"><span>🔍</span><input placeholder="Buscar en el correo" class="gm-q"><button class="gm-opciones" title="Mostrar opciones de búsqueda">☰ Opciones de búsqueda</button></div><span class="gm-yo">${esc(D.yo)}</span></div>
      <div class="gm-cuerpo"><aside class="gm-lado"></aside><main class="gm-main"></main></div></div>`;
    const lado = cont.querySelector('.gm-lado'), main = cont.querySelector('.gm-main'), app = cont.querySelector('.gm-app');
    function visibles() {
      return D.recibidos.filter(m => {
        const s = E.correos[m.id];
        if (buscando) return !s.eliminado && coincideFiltro(buscando, m);
        if (vista.tipo === 'etiqueta') return !s.eliminado && s.etiquetas.includes(vista.nombre);
        if (vista.nombre === 'Recibidos') return !s.eliminado && !s.archivado;
        if (vista.nombre === 'Destacados') return !s.eliminado && s.destacado;
        if (vista.nombre === 'Todos') return !s.eliminado;
        if (vista.nombre === 'Papelera') return s.eliminado;
        return false;
      });
    }
    function pintarLado() {
      const noLeidos = D.recibidos.filter(m => !E.correos[m.id].archivado && !E.correos[m.id].eliminado && !E.correos[m.id].leido).length;
      const item = (tipo, nombre, txt) => `<div class="gm-it ${vista.tipo === tipo && vista.nombre === nombre && !buscando ? 'act' : ''}" data-t="${tipo}" data-n="${esc(nombre)}">${txt}</div>`;
      lado.innerHTML = `<button class="gm-redactar">✎ Redactar</button>` +
        item('carpeta', 'Recibidos', `📥 Recibidos <b>${noLeidos || ''}</b>`) + item('carpeta', 'Destacados', '☆ Destacados') + item('carpeta', 'Enviados', '➤ Enviados') + item('carpeta', 'Todos', '🗂 Todos') + item('carpeta', 'Papelera', '🗑 Papelera') + item('carpeta', 'Filtros', '⚙ Filtros') +
        `<div class="gm-et-tit">Etiquetas <button class="gm-nueva-et" title="Crear etiqueta">+</button></div>` + E.etiquetas.map(e => item('etiqueta', e, '🏷 ' + esc(e))).join('');
    }
    function pintarMain() {
      if (vista.tipo === 'carpeta' && vista.nombre === 'Enviados' && !buscando) {
        main.innerHTML = '<div class="gm-cab">Enviados</div>' + (E.enviados.length ? E.enviados.map((m, i) => `<div class="gm-fila" data-env="${i}"><span class="gm-de">Para: ${esc((m.para.concat(m.cc)).join(', ') || '(sin destinatario visible)')}</span><span class="gm-as"><b>${esc(m.asunto || '(sin asunto)')}</b> — ${esc(m.cuerpo.slice(0, 60))}</span></div>`).join('') : '<p class="gm-vacio">No enviaste correos todavía.</p>');
        return;
      }
      if (vista.tipo === 'carpeta' && vista.nombre === 'Filtros' && !buscando) {
        main.innerHTML = '<div class="gm-cab">Filtros</div>' + (E.filtros.length ? E.filtros.map((f, i) => `<div class="gm-filtro">Coincide con: ${esc(['de:' + (f.de || ''), f.para ? 'para:' + f.para : '', f.asunto ? 'asunto:' + f.asunto : '', f.contiene || ''].filter(x => x && x !== 'de:').join(' '))}<br>Acción: ${esc([f.acciones.archivar && 'Omitir Recibidos', f.acciones.leido && 'Marcar como leído', f.acciones.destacar && 'Destacar', f.acciones.etiqueta && 'Etiquetar "' + f.acciones.etiqueta + '"', f.acciones.eliminar && 'Eliminar'].filter(Boolean).join(', ') || '(ninguna)')} <button data-borrar-filtro="${i}">Eliminar filtro</button></div>`).join('') : '<p class="gm-vacio">No hay filtros. Para crear uno usá "Opciones de búsqueda" arriba.</p>');
        return;
      }
      const lista = visibles();
      const titulo = buscando ? 'Resultados de la búsqueda' : vista.nombre;
      main.innerHTML = `<div class="gm-cab">${esc(titulo)} ${buscando ? '<button class="gm-salir-busq">✕ Salir de la búsqueda</button>' : ''}</div>` + (lista.length ? lista.map(m => { const s = E.correos[m.id]; return `<div class="gm-fila ${s.leido ? '' : 'nl'}" data-id="${m.id}"><span class="gm-est">${s.destacado ? '★' : '☆'}</span><span class="gm-de">${esc(m.deNombre)}</span><span class="gm-as">${s.etiquetas.map(e => `<span class="gm-chip">${esc(e)}</span>`).join('')}<b>${esc(m.asunto)}</b> — ${esc(m.cuerpo.slice(0, 70))}</span><span class="gm-hora">${esc(m.hora)}</span></div>`; }).join('') : '<p class="gm-vacio">No hay conversaciones aquí.</p>');
    }
    function abrir(id) {
      const m = D.recibidos.find(x => x.id === id), s = E.correos[id]; s.leido = true; ctx.guardar();
      main.innerHTML = `<div class="gm-cab"><button class="gm-volver">← Volver</button> <button class="gm-a" data-a="archivar">${s.archivado ? '📥 Mover a Recibidos' : '🗂 Archivar'}</button> <button class="gm-a" data-a="etiquetar">🏷 Etiquetar</button> <button class="gm-a" data-a="destacar">${s.destacado ? '★ Quitar destacado' : '☆ Destacar'}</button> <button class="gm-a" data-a="eliminar">${s.eliminado ? 'Restaurar' : '🗑 Eliminar'}</button></div>
        <div class="gm-msj"><h3>${esc(m.asunto)} ${s.etiquetas.map(e => `<span class="gm-chip">${esc(e)} <a href="#" data-quitar="${esc(e)}" title="Quitar etiqueta">×</a></span>`).join('')}</h3><p class="gm-meta"><b>${esc(m.deNombre)}</b> &lt;${esc(m.de)}&gt; · ${esc(m.hora)}</p><p>${esc(m.cuerpo)}</p></div>`;
      main.querySelector('.gm-volver').onclick = () => { pintarMain(); };
      main.querySelectorAll('[data-quitar]').forEach(a => a.onclick = (e) => { e.preventDefault(); s.etiquetas = s.etiquetas.filter(x => x !== a.dataset.quitar); ctx.guardar(); abrir(id); });
      main.querySelectorAll('.gm-a').forEach(b => b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'archivar') s.archivado = !s.archivado; else if (a === 'destacar') s.destacado = !s.destacado; else if (a === 'eliminar') s.eliminado = !s.eliminado;
        else if (a === 'etiquetar') { if (!E.etiquetas.length) { nuevaEtiqueta(() => abrir(id)); return; } modal(app, 'Etiquetar como', `<select class="sel-et">${E.etiquetas.map(e => `<option>${esc(e)}</option>`).join('')}</select>`, [{ texto: 'Cancelar' }, { texto: 'Aplicar', primario: true, accion: (f) => { const v = f.querySelector('.sel-et').value; if (!s.etiquetas.includes(v)) s.etiquetas.push(v); ctx.guardar(); pintarLado(); abrir(id); } }]); return; }
        ctx.guardar(); pintarLado(); abrir(id);
      });
      pintarLado();
    }
    function nuevaEtiqueta(luego) {
      modal(app, 'Nueva etiqueta', '<label>Nombre de la etiqueta<br><input class="in-et" style="width:100%"></label>', [{ texto: 'Cancelar' }, { texto: 'Crear', primario: true, accion: (f) => { const v = f.querySelector('.in-et').value.trim(); if (!v) return false; if (!E.etiquetas.includes(v)) E.etiquetas.push(v); ctx.guardar(); pintarLado(); if (luego) luego(v); } }]);
    }
    function panelFiltro() {
      const p = U.el('div', { class: 'gm-panel-filtro' });
      p.innerHTML = `<h4>Opciones de búsqueda</h4>
        <label>De <input data-k="de"></label><label>Para <input data-k="para"></label><label>Asunto <input data-k="asunto"></label>
        <label>Contiene las palabras <input data-k="contiene"></label><label>No contiene <input data-k="noContiene"></label>
        <div class="gm-pf-bot"><button class="pf-cerrar">Cancelar</button> <button class="pf-crear">Crear filtro</button> <button class="primario pf-buscar">Buscar</button></div>`;
      app.appendChild(p);
      const leer = () => { const f = {}; p.querySelectorAll('input[data-k]').forEach(i => f[i.dataset.k] = i.value.trim()); return f; };
      p.querySelector('.pf-cerrar').onclick = () => p.remove();
      p.querySelector('.pf-buscar').onclick = () => { const f = leer(); if (!f.de && !f.para && !f.asunto && !f.contiene) return; buscando = f; p.remove(); pintarLado(); pintarMain(); };
      p.querySelector('.pf-crear').onclick = () => {
        const f = leer(); if (!f.de && !f.para && !f.asunto && !f.contiene) { alertaSuave(p, 'Completá al menos un criterio (por ejemplo, "De").'); return; }
        const n = D.recibidos.filter(m => coincideFiltro(f, m)).length;
        p.innerHTML = `<h4>Cuando llegue un mensaje que coincida con esta búsqueda:</h4>
          <label class="ck"><input type="checkbox" data-a="archivar"> Omitir Recibidos (archivarlo)</label>
          <label class="ck"><input type="checkbox" data-a="leido"> Marcar como leído</label>
          <label class="ck"><input type="checkbox" data-a="destacar"> Destacarlo</label>
          <label class="ck"><input type="checkbox" data-a="etiq"> Aplicar la etiqueta: <select class="pf-et"><option value="">Elegir etiqueta…</option>${E.etiquetas.map(e => `<option>${esc(e)}</option>`).join('')}<option value="__nueva">Nueva etiqueta…</option></select></label>
          <label class="ck"><input type="checkbox" data-a="eliminar"> Eliminarlo</label>
          <hr><label class="ck"><input type="checkbox" class="pf-exist"> También aplicar el filtro a las ${n} conversaciones que coinciden.</label>
          <div class="gm-pf-bot"><button class="pf-cerrar">Cancelar</button> <button class="primario pf-ok">Crear filtro</button></div>`;
        const selEt = p.querySelector('.pf-et');
        selEt.onchange = () => { if (selEt.value === '__nueva') { nuevaEtiqueta((v) => { selEt.insertAdjacentHTML('afterbegin', `<option>${esc(v)}</option>`); selEt.value = v; p.querySelector('[data-a="etiq"]').checked = true; }); selEt.value = ''; } else if (selEt.value) p.querySelector('[data-a="etiq"]').checked = true; };
        p.querySelector('.pf-cerrar').onclick = () => p.remove();
        p.querySelector('.pf-ok').onclick = () => {
          const chk = (a) => p.querySelector(`[data-a="${a}"]`).checked;
          f.acciones = { archivar: chk('archivar'), leido: chk('leido'), destacar: chk('destacar'), eliminar: chk('eliminar'), etiqueta: chk('etiq') && selEt.value && selEt.value !== '__nueva' ? selEt.value : '' };
          f.aplicarExistentes = p.querySelector('.pf-exist').checked;
          E.filtros.push(f);
          if (f.aplicarExistentes) D.recibidos.forEach(m => { if (coincideFiltro(f, m)) aplicarAcciones(f, E.correos[m.id]); });
          ctx.guardar(); p.remove(); buscando = null; vista = { tipo: 'carpeta', nombre: 'Recibidos' }; pintarLado(); pintarMain();
          avisoGm('Se creó el filtro.' + (f.aplicarExistentes ? ' También se aplicó a los mensajes que ya estaban.' : ''));
        };
      };
    }
    function alertaSuave(p, t) { let a = p.querySelector('.gm-alerta'); if (!a) { a = U.el('p', { class: 'gm-alerta' }); p.appendChild(a); } a.textContent = t; }
    function avisoGm(t) { const a = U.el('div', { class: 'gm-toast' }, esc(t)); app.appendChild(a); setTimeout(() => a.remove(), 3500); }
    function redactar() {
      if (app.querySelector('.gm-compose')) return;
      const B = E.borrador || (E.borrador = { para: '', cc: '', cco: '', asunto: '', cuerpo: '', adjuntos: [], enlacesDrive: [], verCc: false, verCco: false });
      const w = U.el('div', { class: 'gm-compose' });
      function pintarW() {
        w.innerHTML = `<div class="gm-cw-tit">Mensaje nuevo <button class="gm-cw-x" title="Cerrar (se guarda el borrador)">✕</button></div>
          <div class="gm-cw-l"><span>Para</span><input data-k="para" value="${esc(B.para)}"><a href="#" class="gm-tcc">${B.verCc ? '' : 'CC'}</a> <a href="#" class="gm-tcco">${B.verCco ? '' : 'CCO'}</a></div>
          ${B.verCc ? `<div class="gm-cw-l"><span>CC</span><input data-k="cc" value="${esc(B.cc)}"></div>` : ''}
          ${B.verCco ? `<div class="gm-cw-l"><span>CCO</span><input data-k="cco" value="${esc(B.cco)}"></div>` : ''}
          <div class="gm-cw-l"><input data-k="asunto" placeholder="Asunto" value="${esc(B.asunto)}"></div>
          <textarea data-k="cuerpo" rows="7">${esc(B.cuerpo)}</textarea>
          <div class="gm-cw-adj">${B.adjuntos.map((a, i) => `<span class="gm-chip">📎 ${esc(a.nombre)} (${a.tam} MB) <a href="#" data-qa="${i}">×</a></span>`).join('')}${B.enlacesDrive.map((a, i) => `<span class="gm-chip drive">▲ ${esc(a.nombre)} (enlace de Drive) <a href="#" data-qd="${i}">×</a></span>`).join('')}</div>
          <div class="gm-cw-bot"><button class="primario gm-enviar">Enviar</button> <button class="gm-adj" title="Adjuntar archivos de la computadora">📎 Adjuntar</button> <button class="gm-drv" title="Insertar archivos usando Drive">▲ Insertar desde Drive</button><span class="gm-cw-err"></span></div>`;
        w.querySelectorAll('[data-k]').forEach(i => i.addEventListener('input', () => { B[i.dataset.k] = i.value; ctx.guardar(); }));
        w.querySelector('.gm-tcc').onclick = (e) => { e.preventDefault(); B.verCc = true; pintarW(); };
        w.querySelector('.gm-tcco').onclick = (e) => { e.preventDefault(); B.verCco = true; pintarW(); };
        w.querySelectorAll('[data-qa]').forEach(a => a.onclick = (e) => { e.preventDefault(); B.adjuntos.splice(+a.dataset.qa, 1); ctx.guardar(); pintarW(); });
        w.querySelectorAll('[data-qd]').forEach(a => a.onclick = (e) => { e.preventDefault(); B.enlacesDrive.splice(+a.dataset.qd, 1); ctx.guardar(); pintarW(); });
        w.querySelector('.gm-cw-x').onclick = () => w.remove();
        const err = w.querySelector('.gm-cw-err');
        w.querySelector('.gm-adj').onclick = () => {
          modal(app, 'Adjuntar desde la computadora', `<p>Elegí un archivo:</p>${(D.archivosPC || []).map((a, i) => `<label class="ck"><input type="radio" name="pc" value="${i}"> ${esc(a.nombre)} — ${a.tam} MB</label>`).join('')}`, [{ texto: 'Cancelar' }, { texto: 'Adjuntar', primario: true, accion: (f) => { const r = f.querySelector('input[name=pc]:checked'); if (!r) return false; const a = D.archivosPC[+r.value]; if (a.tam > 25) { err.textContent = `"${a.nombre}" supera el límite de 25 MB para adjuntos. Compartilo desde Drive.`; return; } B.adjuntos.push({ nombre: a.nombre, tam: a.tam }); ctx.guardar(); pintarW(); } }]);
        };
        w.querySelector('.gm-drv').onclick = () => {
          modal(app, 'Insertar archivos usando Drive', `${(D.archivosDrive || []).map((a, i) => `<label class="ck"><input type="radio" name="dr" value="${i}"> ▲ ${esc(a.nombre)} — ${a.tam} MB</label>`).join('')}<p class="peq">Se insertará como enlace de Drive.</p>`, [{ texto: 'Cancelar' }, { texto: 'Insertar', primario: true, accion: (f) => { const r = f.querySelector('input[name=dr]:checked'); if (!r) return false; const a = D.archivosDrive[+r.value]; if (!B.enlacesDrive.some(x => x.nombre === a.nombre)) B.enlacesDrive.push({ nombre: a.nombre, tam: a.tam }); ctx.guardar(); pintarW(); } }]);
        };
        w.querySelector('.gm-enviar').onclick = () => {
          const todos = direcciones(B.para).concat(direcciones(B.cc), direcciones(B.cco));
          if (!todos.length) { err.textContent = 'Especificá al menos un destinatario.'; return; }
          const malas = todos.filter(d => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d));
          if (malas.length) { err.textContent = 'La dirección "' + malas[0] + '" no es válida.'; return; }
          E.enviados.push({ para: direcciones(B.para), cc: direcciones(B.cc), cco: direcciones(B.cco), asunto: B.asunto.trim(), cuerpo: B.cuerpo, adjuntos: B.adjuntos.slice(), enlacesDrive: B.enlacesDrive.slice() });
          delete E.borrador; ctx.guardar(); w.remove(); avisoGm('Mensaje enviado.'); if (vista.nombre === 'Enviados') pintarMain();
        };
      }
      pintarW(); app.appendChild(w);
    }
    lado.addEventListener('click', (e) => {
      if (e.target.closest('.gm-redactar')) { redactar(); return; }
      if (e.target.closest('.gm-nueva-et')) { nuevaEtiqueta(); return; }
      const it = e.target.closest('.gm-it'); if (!it) return; buscando = null; vista = { tipo: it.dataset.t, nombre: it.dataset.n }; pintarLado(); pintarMain();
    });
    main.addEventListener('click', (e) => {
      if (e.target.closest('.gm-salir-busq')) { buscando = null; pintarLado(); pintarMain(); return; }
      const bf = e.target.closest('[data-borrar-filtro]'); if (bf) { E.filtros.splice(+bf.dataset.borrarFiltro, 1); ctx.guardar(); pintarMain(); return; }
      const f = e.target.closest('.gm-fila[data-id]'); if (f) abrir(f.dataset.id);
    });
    cont.querySelector('.gm-opciones').onclick = () => { if (!app.querySelector('.gm-panel-filtro')) panelFiltro(); };
    cont.querySelector('.gm-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = e.target.value.trim(); buscando = v ? { contiene: v } : null; pintarLado(); pintarMain(); } });
    pintarLado(); pintarMain();
    if (E.borrador) redactar();
  }

  // =====================================================================
  // DRIVE
  // =====================================================================
  const ICONO = { carpeta: '📁', jpg: '🖼', xlsx: '📊', pdf: '📕', docx: '📄', mp4: '🎬' };
  function montarDrive(cont, ctx) {
    const D = ctx.datos, E = ctx.estado;
    if (!E.items) { E.items = D.archivos.map(a => ({ id: a.id, nombre: a.nombre, tipo: a.tipo, tam: a.tam, padre: 'raiz' })); E.compartidos = {}; E.acceso = {}; E.n = 0; }
    let actual = 'raiz', selec = new Set();
    cont.innerHTML = `<div class="dr-app"><div class="dr-top"><span class="dr-logo">▲ Drive</span><input class="dr-q" placeholder="Buscar en Drive" disabled></div><div class="dr-cuerpo"><aside class="dr-lado"><button class="dr-nuevo">＋ Nuevo</button><div class="dr-it act">🖴 Mi unidad</div><div class="dr-it dis">👥 Compartidos conmigo</div><div class="dr-it dis">🕑 Recientes</div><div class="dr-it dis">🗑 Papelera</div></aside><main class="dr-main"></main></div></div>`;
    const main = cont.querySelector('.dr-main'), app = cont.querySelector('.dr-app');
    const item = (id) => E.items.find(i => i.id === id);
    const ruta = (id) => { const r = []; let x = id; while (x !== 'raiz') { const it = item(x); r.unshift(it); x = it.padre; } return r; };
    function pintar() {
      const hijos = E.items.filter(i => i.padre === actual).sort((a, b) => (a.tipo === 'carpeta' ? 0 : 1) - (b.tipo === 'carpeta' ? 0 : 1) || a.nombre.localeCompare(b.nombre));
      const r = ruta(actual);
      main.innerHTML = `<div class="dr-migas"><a href="#" data-ir="raiz">Mi unidad</a>${r.map(x => ` › <a href="#" data-ir="${x.id}">${esc(x.nombre)}</a>`).join('')}</div>
        <div class="dr-acc">${selec.size ? `<span>${selec.size} seleccionado(s)</span> <button data-a="compartir">👤＋ Compartir</button> <button data-a="mover">📂 Mover</button> <button data-a="renombrar">✎ Cambiar nombre</button> <button data-a="eliminar">🗑 Eliminar carpeta</button>` : '<span class="peq">Hacé clic en un elemento para seleccionarlo. Doble clic en una carpeta para abrirla.</span>'}</div>
        <table class="dr-tabla"><thead><tr><th></th><th>Nombre</th><th>Tipo</th><th>Compartido</th></tr></thead><tbody>${hijos.map(i => `<tr data-id="${i.id}" class="${selec.has(i.id) ? 'sel' : ''}"><td><input type="checkbox" ${selec.has(i.id) ? 'checked' : ''} aria-label="Seleccionar ${esc(i.nombre)}"></td><td>${ICONO[i.tipo] || '📄'} ${esc(i.nombre)}</td><td>${i.tipo === 'carpeta' ? 'Carpeta' : i.tipo.toUpperCase()}</td><td>${(E.compartidos[i.id] || []).length || E.acceso[i.id] === 'enlace' ? '👥' : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="peq">Esta carpeta está vacía.</td></tr>'}</tbody></table>`;
    }
    function carpetas(excluir) { const malos = new Set(); excluir.forEach(id => { malos.add(id); }); const desc = (id) => E.items.filter(i => i.padre === id).forEach(h => { malos.add(h.id); desc(h.id); }); excluir.forEach(desc); return E.items.filter(i => i.tipo === 'carpeta' && !malos.has(i.id)); }
    main.addEventListener('click', (e) => {
      const ir = e.target.closest('[data-ir]'); if (ir) { e.preventDefault(); actual = ir.dataset.ir; selec.clear(); pintar(); return; }
      const fila = e.target.closest('tr[data-id]');
      if (fila) { const id = fila.dataset.id; if (e.target.type === 'checkbox' || e.ctrlKey || e.metaKey) { selec.has(id) ? selec.delete(id) : selec.add(id); } else { selec = new Set([id]); } pintar(); return; }
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, ids = [...selec];
      if (a === 'mover') {
        const cs = carpetas(ids);
        modal(app, 'Mover ' + (ids.length > 1 ? ids.length + ' elementos' : '"' + item(ids[0]).nombre + '"'), `<label class="ck"><input type="radio" name="dest" value="raiz"> 🖴 Mi unidad</label>${cs.map(c => `<label class="ck"><input type="radio" name="dest" value="${c.id}"> 📁 ${esc(ruta(c.id).map(x => x.nombre).join(' › '))}</label>`).join('')}`, [{ texto: 'Cancelar' }, { texto: 'Mover', primario: true, accion: (f) => { const r = f.querySelector('input[name=dest]:checked'); if (!r) return false; ids.forEach(id => item(id).padre = r.value); selec.clear(); ctx.guardar(); pintar(); } }]);
      } else if (a === 'renombrar') {
        if (ids.length !== 1) return; const it = item(ids[0]);
        modal(app, 'Cambiar nombre', `<input class="in-n" style="width:100%" value="${esc(it.nombre)}">`, [{ texto: 'Cancelar' }, { texto: 'Aceptar', primario: true, accion: (f) => { const v = f.querySelector('.in-n').value.trim(); if (!v) return false; it.nombre = v; ctx.guardar(); pintar(); } }]);
      } else if (a === 'eliminar') {
        const ok = ids.every(id => item(id).tipo === 'carpeta' && !E.items.some(i => i.padre === id));
        if (!ok) { modal(app, 'No se puede eliminar', '<p>En este examen sólo se pueden eliminar carpetas vacías.</p>', [{ texto: 'Entendido', primario: true }]); return; }
        E.items = E.items.filter(i => !selec.has(i.id)); selec.clear(); ctx.guardar(); pintar();
      } else if (a === 'compartir') {
        if (ids.length !== 1) { modal(app, 'Compartir', '<p>Seleccioná un solo elemento para compartir.</p>', [{ texto: 'Entendido', primario: true }]); return; }
        dialogoCompartir(ids[0]);
      }
    });
    main.addEventListener('dblclick', (e) => { const fila = e.target.closest('tr[data-id]'); if (!fila) return; const it = item(fila.dataset.id); if (it.tipo === 'carpeta') { actual = it.id; selec.clear(); pintar(); } });
    function dialogoCompartir(id) {
      const it = item(id); const lista = E.compartidos[id] = E.compartidos[id] || [];
      const f = modal(app, 'Compartir "' + it.nombre + '"', '', [{ texto: 'Listo', primario: true, accion: () => { ctx.guardar(); pintar(); } }]);
      const cuerpo = f.querySelector('.sim-modal-cuerpo');
      function pintarC() {
        cuerpo.innerHTML = `<div class="dr-sh-add"><input class="sh-mail" placeholder="Agregar personas (correo)"><select class="sh-rol"><option value="lector">Lector</option><option value="comentador">Comentador</option><option value="editor">Editor</option></select><button class="sh-add">Agregar</button></div>
          <p class="peq sh-err"></p><p><b>Personas con acceso</b></p><div class="dr-sh-l"><div>${esc(D.yo)} <span class="peq">(propietario)</span></div>${lista.map((p, i) => `<div>${esc(p.email)} <select data-i="${i}"><option value="lector" ${p.rol === 'lector' ? 'selected' : ''}>Lector</option><option value="comentador" ${p.rol === 'comentador' ? 'selected' : ''}>Comentador</option><option value="editor" ${p.rol === 'editor' ? 'selected' : ''}>Editor</option><option value="__quitar">Quitar acceso</option></select></div>`).join('')}</div>
          <p><b>Acceso general</b></p><select class="sh-gen"><option value="restringido" ${E.acceso[id] !== 'enlace' ? 'selected' : ''}>🔒 Restringido: sólo las personas con acceso pueden abrirlo</option><option value="enlace" ${E.acceso[id] === 'enlace' ? 'selected' : ''}>🌐 Cualquier persona que tenga el enlace</option></select>`;
        cuerpo.querySelector('.sh-add').onclick = () => {
          const ms = direcciones(cuerpo.querySelector('.sh-mail').value), rol = cuerpo.querySelector('.sh-rol').value;
          if (!ms.length || ms.some(m => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m))) { cuerpo.querySelector('.sh-err').textContent = 'Escribí una dirección de correo válida.'; return; }
          ms.forEach(m => { const ex = lista.find(p => p.email === m); if (ex) ex.rol = rol; else lista.push({ email: m, rol }); }); ctx.guardar(); pintarC();
        };
        cuerpo.querySelectorAll('select[data-i]').forEach(s => s.onchange = () => { const i = +s.dataset.i; if (s.value === '__quitar') lista.splice(i, 1); else lista[i].rol = s.value; ctx.guardar(); pintarC(); });
        cuerpo.querySelector('.sh-gen').onchange = (e) => { E.acceso[id] = e.target.value; ctx.guardar(); };
      }
      pintarC();
    }
    cont.querySelector('.dr-nuevo').onclick = () => {
      modal(app, 'Nueva carpeta', '<input class="in-n" style="width:100%" value="Carpeta sin título">', [{ texto: 'Cancelar' }, { texto: 'Crear', primario: true, accion: (f) => { const v = f.querySelector('.in-n').value.trim(); if (!v) return false; E.n = (E.n || 0) + 1; E.items.push({ id: 'c' + E.n, nombre: v, tipo: 'carpeta', padre: actual }); ctx.guardar(); pintar(); } }]);
      const i = app.querySelector('.in-n'); if (i) i.select();
    };
    pintar();
  }

  // =====================================================================
  // DOCUMENTOS
  // =====================================================================
  const ESTILOS = { normal: 'Texto normal', titulo: 'Título', h1: 'Título 1', h2: 'Título 2' };
  function entradasIndice(D, E) { return D.parrafos.map((p, i) => ({ texto: p.texto, est: E.estilos[i] })).filter(x => x.est === 'h1' || x.est === 'h2').map(x => ({ texto: x.texto, nivel: x.est === 'h1' ? 1 : 2 })); }
  function montarDocs(cont, ctx) {
    const D = ctx.datos, E = ctx.estado;
    if (!E.estilos) { E.estilos = D.parrafos.map(() => 'normal'); E.indice = null; }
    let cursor = 0;
    cont.innerHTML = `<div class="dc-app"><div class="dc-top"><span class="dc-logo">📄</span> <b>${esc(D.nombre)}</b><div class="dc-menu">Archivo&nbsp; Editar&nbsp; Ver&nbsp; <span class="dc-ins" tabindex="0">Insertar ▾</span>&nbsp; Formato&nbsp; Herramientas</div></div>
      <div class="dc-barra"><label>Estilo: <select class="dc-estilo">${Object.entries(ESTILOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><button class="dc-indice">≣ Insertar índice</button><span class="peq">Hacé clic en un párrafo para ubicar el cursor.</span></div>
      <div class="dc-hoja-cont"><div class="dc-hoja"></div></div></div>`;
    const hoja = cont.querySelector('.dc-hoja'), selEst = cont.querySelector('.dc-estilo');
    function pintar() {
      let h = '';
      D.parrafos.forEach((p, i) => {
        const t = { titulo: 'h1', h1: 'h2', h2: 'h3' }[E.estilos[i]] || 'p';
        h += `<${t} data-i="${i}" class="dc-par ${E.estilos[i] === 'titulo' ? 'dc-t ' : ''}${i === cursor ? 'cur' : ''}">${esc(p.texto)}</${t}>`;
        if (E.indice && E.indice.despuesDe === i) h += `<div class="dc-idx"><div class="dc-idx-bot"><button class="dc-idx-act" title="Actualizar índice">🔄 Actualizar índice</button> <button class="dc-idx-del">Eliminar índice</button></div>${E.indice.entradas.length ? E.indice.entradas.map(x => `<div class="n${x.nivel}"><a href="#">${esc(x.texto)}</a></div>`).join('') : '<p class="peq">Agregá títulos (Formato → Estilos de párrafo) y se mostrarán aquí.</p>'}</div>`;
      });
      hoja.innerHTML = h; selEst.value = E.estilos[cursor];
    }
    hoja.addEventListener('click', (e) => {
      if (e.target.closest('.dc-idx-act')) { E.indice.entradas = entradasIndice(D, E); ctx.guardar(); pintar(); return; }
      if (e.target.closest('.dc-idx-del')) { E.indice = null; ctx.guardar(); pintar(); return; }
      if (e.target.closest('.dc-idx a')) { e.preventDefault(); return; }
      const p = e.target.closest('.dc-par'); if (p) { cursor = +p.dataset.i; pintar(); }
    });
    selEst.onchange = () => { E.estilos[cursor] = selEst.value; ctx.guardar(); pintar(); };
    const insertar = () => { E.indice = { despuesDe: cursor, entradas: entradasIndice(D, E) }; ctx.guardar(); pintar(); };
    cont.querySelector('.dc-indice').onclick = insertar;
    cont.querySelector('.dc-ins').onclick = insertar;
    pintar();
  }

  // =====================================================================
  // MAPAS
  // =====================================================================
  function distPx(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function areaPx(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function montarMapa(cont, ctx) {
    const D = ctx.datos, E = ctx.estado;
    let midiendo = false, pts = [], cerrado = false;
    cont.innerHTML = `<div class="mp-app"><div class="mp-top"><span class="mp-logo">📍 Mapas</span><input class="mp-q" placeholder="Buscar en el mapa" disabled><button class="mp-medir">📏 Medir distancia</button><button class="mp-borrar">Borrar medición</button></div>
      <div class="mp-cont"><svg class="mp-svg" viewBox="0 0 ${D.ancho} ${D.alto}" role="img" aria-label="Mapa de ${esc(D.ciudad)}"></svg><div class="mp-info"></div><div class="mp-med"></div></div></div>`;
    const svg = cont.querySelector('.mp-svg'), info = cont.querySelector('.mp-info'), med = cont.querySelector('.mp-med');
    const snaps = D.lugares.map(l => [l.x, l.y]).concat(D.parque.pts);
    function base() {
      let s = `<rect width="${D.ancho}" height="${D.alto}" fill="var(--mp-tierra)"/>`;
      s += `<path d="${D.rio}" fill="var(--mp-agua)"/>`;
      D.calles.forEach(c => { s += `<line x1="${c[0]}" y1="${c[1]}" x2="${c[2]}" y2="${c[3]}" class="mp-calle"/>`; });
      s += `<polygon points="${D.parque.pts.map(p => p.join(',')).join(' ')}" class="mp-parque"/><text x="${D.parque.etq[0]}" y="${D.parque.etq[1]}" class="mp-tparque">${esc(D.parque.nombre)}</text>`;
      D.lugares.forEach(l => { s += `<g class="mp-lugar" data-id="${l.id}"><circle cx="${l.x}" cy="${l.y}" r="6"/><text x="${l.x + 9}" y="${l.y - 7}">${esc(l.nombre)}</text></g>`; });
      const m200 = 200 / D.escala;
      s += `<g class="mp-escala"><rect x="${D.ancho - m200 - 24}" y="${D.alto - 30}" width="${m200 + 16}" height="22" rx="3"/><line x1="${D.ancho - m200 - 16}" y1="${D.alto - 14}" x2="${D.ancho - 16}" y2="${D.alto - 14}"/><text x="${D.ancho - m200 / 2 - 16}" y="${D.alto - 18}">200 m</text></g>`;
      return s;
    }
    function pintar() {
      let s = base();
      if (pts.length) {
        const pp = cerrado ? pts.concat([pts[0]]) : pts;
        if (cerrado) s += `<polygon points="${pts.map(p => p.join(',')).join(' ')}" class="mp-area"/>`;
        s += `<polyline points="${pp.map(p => p.join(',')).join(' ')}" class="mp-linea"/>`;
        pts.forEach(p => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="4" class="mp-punto"/>`; });
      }
      svg.innerHTML = s;
      if (!pts.length) { med.innerHTML = midiendo ? '<b>Medir distancia:</b> hacé clic en el mapa para agregar puntos. Para medir un área, cerrá la figura haciendo clic de nuevo en el primer punto.' : ''; med.classList.toggle('ver', midiendo); return; }
      let d = 0; for (let i = 1; i < pts.length; i++) d += distPx(pts[i - 1], pts[i]); if (cerrado) d += distPx(pts[pts.length - 1], pts[0]);
      const m = d * D.escala;
      let t = `<b>Distancia total:</b> ${U.num(m / 1000, 2)} km (${U.num(m, 0)} m)`;
      if (cerrado) { const a = areaPx(pts) * D.escala * D.escala; t = `<b>Área total:</b> ${U.num(a, 0)} m² (${U.num(a / 10000, 2)} ha)<br><b>Perímetro:</b> ${U.num(m / 1000, 2)} km`; }
      med.innerHTML = t; med.classList.add('ver');
    }
    function punto(e) { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * D.ancho / r.width, (e.clientY - r.top) * D.alto / r.height]; }
    svg.addEventListener('click', (e) => {
      const p = punto(e); const tol = 14 * D.ancho / svg.getBoundingClientRect().width;
      if (!midiendo) { const g = e.target.closest('.mp-lugar'); if (g) { const l = D.lugares.find(x => x.id === g.dataset.id); info.innerHTML = `<b>${esc(l.nombre)}</b><br><span class="peq">${esc(l.desc || '')}</span>`; info.classList.add('ver'); } else info.classList.remove('ver'); return; }
      if (cerrado) return;
      if (pts.length >= 3 && distPx(p, pts[0]) <= tol) { cerrado = true; pintar(); return; }
      let q = p; const s = snaps.find(x => distPx(x, p) <= tol); if (s) q = s.slice();
      pts.push(q); pintar();
    });
    cont.querySelector('.mp-medir').onclick = () => { midiendo = !midiendo; cont.querySelector('.mp-medir').classList.toggle('act', midiendo); info.classList.remove('ver'); pintar(); };
    cont.querySelector('.mp-borrar').onclick = () => { pts = []; cerrado = false; pintar(); };
    pintar();
  }

  G.Sim = { montarCorreo, montarDrive, montarDocs, montarMapa, coincideFiltro, entradasIndice, distPx, areaPx, direcciones };
})(typeof window !== 'undefined' ? window : globalThis);
