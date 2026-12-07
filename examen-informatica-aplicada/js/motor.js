/* Motor del examen: sorteo, guardado, reloj, corrección y nota de 1 a 12. */
(function (G) {
  'use strict';
  const U = G.U, B = G.Banco, esc = U.esc;

  // ======================= CONFIGURACIÓN (el docente puede cambiarla) =======================
  const CONFIG = {
    version: '2026.12',
    duracionMin: 90,          // 1,5 horas reloj
    nTeoria: 10,              // preguntas teóricas sorteadas de 12
    nPlanilla: 4,             // prácticas de planilla sorteadas de 9
    nHerramientas: 2,         // prácticas de correo y Drive sorteadas de 3
    pesoTeoria: 30,           // puntos de la parte teórica (sobre 100)
    pesoPractica: 70,         // puntos de la parte práctica (sobre 100)
    notaAprobacion: null,     // la define el docente (por ejemplo 6). Si es null no se muestra "aprobado".
    docente: 'Felipe Machado',            // aparece en el acta (PDF) que llega por correo
    institucion: 'DGETP - UTU',
    asignatura: 'Informática Aplicada',
    claveDocente: 'nuevo',    // para empezar otro examen en la misma computadora
    // Dirección del script de Google (Apps Script) que recibe el examen y se lo manda por correo al docente.
    // Se obtiene al implementar fuente/envio_apps_script.gs (ver fuente/LEEME_ENVIO.md). Vacío = envío sin configurar.
    urlEnvio: 'https://script.google.com/macros/s/AKfycbwFdDRHYZUbrcZ5d_BSJRmg72pQpoF7HdH2xvFDkduGoSnJH5oGVXzc4cdp95n772qZ/exec',
    reintentosEnvio: 4,       // si el envío falla (sin internet o muchos enviando a la vez), se reintenta solo con esperas al azar
    mostrarDetalle: true      // mostrar al estudiante los criterios de cada práctica
  };
  // Escala de conversión del porcentaje a la nota (se redondea al entero más cercano; ,5 sube).
  //  'lineal'      : 0 % -> 1 y 100 % -> 12, en línea recta (el 6 queda entre 41 % y 50 %).
  //  'exigencia60' : el 6 corresponde al 60 % (de 0 a 60 % va de 1 a 6 y de 60 a 100 % va de 6 a 12; por el redondeo, el 6 se obtiene desde el 54 %).
  CONFIG.escala = 'lineal';
  function nota(pct) {
    const p = Math.max(0, Math.min(1, pct));
    const x = CONFIG.escala === 'exigencia60' ? (p < 0.6 ? 1 + 5 * p / 0.6 : 6 + 6 * (p - 0.6) / 0.4) : 1 + 11 * p;
    return Math.max(1, Math.min(12, Math.floor(x + 0.5 + 1e-9)));
  }
  // ===========================================================================================

  const CLAVE = 'examen-informatica-aplicada-' + CONFIG.version;

  function sortear(semilla) {
    const r = U.rngDesde('sorteo-' + semilla);
    const teo = r.tomar(B.TEORIA.map(t => t.id), CONFIG.nTeoria);
    const pl = r.tomar(B.PRACTICAS.filter(p => p.grupo === 'planilla' && p.activa !== false).map(p => p.id), CONFIG.nPlanilla);
    const he = r.tomar(B.PRACTICAS.filter(p => p.grupo === 'herramientas' && p.activa !== false).map(p => p.id), CONFIG.nHerramientas);
    return { teoria: teo, practicas: r.mezclar(pl.concat(he)) };
  }
  function ordenOpciones(semilla, id) { return U.rngDesde('op-' + semilla + '-' + id).mezclar([0, 1, 2, 3]); }
  function instancia(semilla, id) { const p = B.PRACTICAS.find(x => x.id === id); return Object.assign({ id, titulo: p.titulo, minutos: p.minutos }, p.generar(U.rngDesde('pr-' + semilla + '-' + id))); }

  function nuevo(datos) {
    const semilla = datos.semilla || (Math.floor(Math.random() * 900000) + 100000);
    const s = sortear(semilla);
    return { formato: 'examen-informatica-aplicada', version: CONFIG.version, semilla, nombre: datos.nombre || '', grupo: datos.grupo || '', ctt: datos.ctt || '', inicio: Date.now(), fin: null, orden: s, teoria: {}, practicas: {}, terminado: false };
  }

  function calcular(ex) {
    const s = sortear(ex.semilla); // siempre se recalcula desde la semilla
    const teo = s.teoria.map(id => ({ id, ok: ex.teoria[id] === 0, respondida: ex.teoria[id] !== undefined && ex.teoria[id] !== null }));
    const ptsT = teo.filter(t => t.ok).length * CONFIG.pesoTeoria / s.teoria.length;
    const pr = s.practicas.map(id => {
      const inst = instancia(ex.semilla, id), P = B.PRACTICAS.find(x => x.id === id);
      let criterios; try { criterios = P.evaluar(inst.datos, ex.practicas[id] || {}); } catch (e) { criterios = [{ texto: 'No se pudo corregir (' + e + ')', max: 10, pts: 0 }]; }
      const sobre10 = U.redondear(criterios.reduce((a, c) => a + c.pts, 0), 4);
      return { id, titulo: inst.titulo, criterios, sobre10, pts: sobre10 * CONFIG.pesoPractica / (10 * s.practicas.length) };
    });
    const ptsP = pr.reduce((a, p) => a + p.pts, 0);
    const total = U.redondear(ptsT + ptsP, 4), pct = total / (CONFIG.pesoTeoria + CONFIG.pesoPractica);
    return { teoria: teo, practicas: pr, ptsTeoria: U.redondear(ptsT, 2), ptsPractica: U.redondear(ptsP, 2), total, pct, nota: nota(pct) };
  }

  // ================================== INTERFAZ ==================================
  function iniciarUI(raiz) {
    let ex = null, actual = 'teoria', reloj = null, guardarT = null;
    try { ex = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { ex = null; }
    const guardar = () => { clearTimeout(guardarT); guardarT = setTimeout(() => { try { localStorage.setItem(CLAVE, JSON.stringify(ex)); } catch (e) { } }, 150); };
    const guardarYa = () => { try { localStorage.setItem(CLAVE, JSON.stringify(ex)); } catch (e) { } };

    function pantallaInicio() {
      clearInterval(reloj);
      raiz.innerHTML = `<section class="tarjeta inicio">
        <h1>Examen de Informática Aplicada</h1>
        <p class="sub">CTT Gestión de Alojamiento · CTT Gestión de Empresas Turísticas · DGETP-UTU</p>
        <div class="reglas"><h2>Antes de empezar</h2><ul>
          <li>Tenés <b>${CONFIG.duracionMin / 60 === 1.5 ? '1 hora y 30 minutos' : CONFIG.duracionMin + ' minutos'}</b>. El reloj arranca cuando tocás <b>Comenzar</b> y, si se termina el tiempo, el examen se entrega solo.</li>
          <li><b>Parte teórica</b> (${CONFIG.pesoTeoria} puntos): ${CONFIG.nTeoria} preguntas de opción múltiple. Calculá 1 o 2 minutos por pregunta.</li>
          <li><b>Parte práctica</b> (${CONFIG.pesoPractica} puntos): ${CONFIG.nPlanilla + CONFIG.nHerramientas} ejercicios en herramientas simuladas (planilla de cálculo, correo y Drive). Cada uno lleva entre 6 y 9 minutos.</li>
          <li>Podés moverte entre las partes y volver a cualquier ejercicio. Todo se guarda solo en esta computadora.</li>
          <li>Cuando termines, tocá <b>Enviar examen</b>: le llega a tu docente y vos ves tu nota, de 1 a 12. Si se termina el tiempo, se envía solo.</li></ul></div>
        <form class="form-inicio">
          <label>Nombre y apellido completos <input name="nombre" required minlength="5" autocomplete="off"></label>
          <label>Grupo <input name="grupo" required autocomplete="off" placeholder="por ejemplo 2.º A"></label>
          <label>Tecnicatura <select name="ctt" required><option value="">Elegí…</option><option>CTT Gestión de Alojamiento</option><option>CTT Gestión de Empresas Turísticas</option></select></label>
          <button class="primario grande" type="submit">Comenzar el examen</button>
        </form>
        <p class="peq">Tu nombre, tus respuestas y tu nota se envían sólo a tu docente, al entregar el examen.</p></section>`;
      raiz.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        ex = nuevo({ nombre: f.get('nombre').trim(), grupo: f.get('grupo').trim(), ctt: f.get('ctt') }); guardarYa(); actual = 'teoria'; pantallaExamen();
      });
    }

    function restante() { return ex.inicio + CONFIG.duracionMin * 60000 - Date.now(); }
    function pantallaExamen() {
      const s = ex.orden;
      raiz.innerHTML = `<header class="barra-ex"><div><b>Informática Aplicada</b> <span class="peq">· ${esc(ex.nombre)} · Variante ${ex.semilla}</span></div><div class="reloj" aria-live="off">--:--</div><button class="fin primario">Enviar examen</button></header>
        <nav class="pestanias-ex"></nav><div class="aviso-tiempo"></div><main class="contenido-ex"></main>`;
      const nav = raiz.querySelector('.pestanias-ex'), cont = raiz.querySelector('.contenido-ex'), elReloj = raiz.querySelector('.reloj'), avisoT = raiz.querySelector('.aviso-tiempo');
      function pintarNav() {
        const resp = s.teoria.filter(id => ex.teoria[id] !== undefined).length;
        nav.innerHTML = `<button data-ir="teoria" class="${actual === 'teoria' ? 'act' : ''}">Teoría <span class="cnt">${resp}/${s.teoria.length}</span></button>` + s.practicas.map((id, i) => `<button data-ir="${id}" class="${actual === id ? 'act' : ''}">Práctica ${i + 1}${ex.practicas[id] ? ' <span class="cnt">✎</span>' : ''}</button>`).join('');
      }
      nav.addEventListener('click', (e) => { const b = e.target.closest('[data-ir]'); if (!b) return; actual = b.dataset.ir; pintarNav(); pintar(); window.scrollTo(0, 0); });
      function pintar() {
        if (actual === 'teoria') {
          cont.innerHTML = `<section class="tarjeta"><h2>Parte teórica</h2><p class="peq">Elegí una opción en cada pregunta. Cada respuesta correcta vale ${U.num(CONFIG.pesoTeoria / s.teoria.length, 0)} puntos; las incorrectas no restan.</p>` + s.teoria.map((id, n) => {
            const t = B.TEORIA.find(x => x.id === id), ord = ordenOpciones(ex.semilla, id);
            return `<fieldset class="preg"><legend><b>${n + 1}.</b> ${esc(t.texto)}</legend>${ord.map(o => `<label class="op"><input type="radio" name="${id}" value="${o}" ${ex.teoria[id] === o ? 'checked' : ''}> ${esc(t.op[o])}</label>`).join('')}</fieldset>`;
          }).join('') + `<p class="nav-sig"><button class="primario" data-sig="${s.practicas[0]}">Ir a la Práctica 1 →</button></p></section>`;
          cont.querySelectorAll('input[type=radio]').forEach(i => i.addEventListener('change', () => { ex.teoria[i.name] = +i.value; guardar(); pintarNav(); }));
        } else {
          const id = actual, k = s.practicas.indexOf(id), inst = instancia(ex.semilla, id);
          const E = ex.practicas[id] || (ex.practicas[id] = {});
          cont.innerHTML = `<section class="tarjeta practica"><div class="cons"><h2>Práctica ${k + 1}: ${esc(inst.titulo)}</h2><p class="peq">Vale ${U.num(CONFIG.pesoPractica / s.practicas.length, 2)} puntos · tiempo sugerido: ${inst.minutos} minutos</p>${inst.consigna}</div>
            <div class="herr"></div>${inst.conRespuestas ? `<div class="respuestas">${inst.conRespuestas.map(r => `<label>${esc(r.etiqueta)}: <input data-r="${r.k}" inputmode="decimal" value="${esc((E.respuestas || {})[r.k] || '')}"> ${esc(r.unidad)}</label>`).join('')}</div>` : ''}
            <p class="nav-sig">${k > 0 ? `<button data-sig="${s.practicas[k - 1]}">← Práctica ${k}</button>` : '<button data-sig="teoria">← Teoría</button>'} ${k < s.practicas.length - 1 ? `<button class="primario" data-sig="${s.practicas[k + 1]}">Práctica ${k + 2} →</button>` : '<button class="primario" data-fin="1">Terminé: enviar examen</button>'}</p></section>`;
          const herr = cont.querySelector('.herr');
          const ctx = { datos: inst.datos, estado: E, guardar: () => { guardar(); pintarNav(); } };
          if (inst.herramienta === 'planilla') G.Planilla.montar(herr, { nombre: inst.datos.nombre, cols: inst.datos.cols, filas: inst.datos.filas, celdas: E.celdas || inst.datos.celdas, bloqueadas: inst.datos.bloqueadas, anchos: inst.datos.anchos, alCambiar: (c) => { E.celdas = c; ctx.guardar(); } });
          else if (inst.herramienta === 'correo') G.Sim.montarCorreo(herr, ctx);
          else if (inst.herramienta === 'drive') G.Sim.montarDrive(herr, ctx);
          else if (inst.herramienta === 'docs') G.Sim.montarDocs(herr, ctx);
          else if (inst.herramienta === 'mapa') G.Sim.montarMapa(herr, ctx);
          cont.querySelectorAll('input[data-r]').forEach(i => i.addEventListener('input', () => { E.respuestas = E.respuestas || {}; E.respuestas[i.dataset.r] = i.value; ctx.guardar(); }));
        }
      }
      cont.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sig]'); if (b) { actual = b.dataset.sig; pintarNav(); pintar(); window.scrollTo(0, 0); return; }
        if (e.target.closest('[data-fin]')) confirmarFin();
      });
      raiz.querySelector('.fin').onclick = confirmarFin;
      function confirmarFin() {
        const sinResp = s.teoria.filter(id => ex.teoria[id] === undefined).length, sinTocar = s.practicas.filter(id => !ex.practicas[id] || !Object.keys(ex.practicas[id]).length).length;
        const f = U.el('div', { class: 'sim-modal-fondo' });
        f.innerHTML = `<div class="sim-modal"><h4>¿Enviás el examen?</h4><p>${sinResp ? `Te quedan <b>${sinResp}</b> preguntas teóricas sin responder. ` : ''}${sinTocar ? `Hay <b>${sinTocar}</b> prácticas que no empezaste. ` : ''}Después de enviarlo no se puede cambiar nada.</p><div class="sim-modal-bot"><button class="no">Seguir trabajando</button> <button class="primario si">Sí, enviar</button></div></div>`;
        document.body.appendChild(f); f.querySelector('.no').onclick = () => f.remove(); f.querySelector('.si').onclick = () => { f.remove(); finalizar(); };
      }
      function tic() {
        const ms = restante();
        if (ms <= 0) { finalizar(); return; }
        const m = Math.floor(ms / 60000), sg = Math.floor(ms / 1000) % 60;
        elReloj.textContent = `⏱ ${String(m).padStart(2, '0')}:${String(sg).padStart(2, '0')}`;
        elReloj.classList.toggle('poco', ms < 10 * 60000);
        avisoT.textContent = ms < 10 * 60000 ? 'Quedan menos de 10 minutos. Al llegar a cero el examen se entrega solo.' : ''; avisoT.classList.toggle('ver', ms < 10 * 60000);
      }
      clearInterval(reloj); reloj = setInterval(tic, 1000); tic();
      pintarNav(); pintar();
    }

    function finalizar() {
      clearInterval(reloj);
      if (!ex.terminado) { ex.terminado = true; ex.fin = Date.now(); ex.resultado = calcular(ex); guardarYa(); }
      pantallaResultado();
    }

    function pantallaResultado() {
      const r = calcular(ex); const dur = Math.round(((ex.fin || Date.now()) - ex.inicio) / 60000);
      const apr = CONFIG.notaAprobacion ? (r.nota >= CONFIG.notaAprobacion ? '<p class="veredicto si">Aprobado</p>' : '<p class="veredicto no">No alcanzó la nota de aprobación</p>') : '';
      raiz.innerHTML = `<section class="tarjeta resultado"><h1>Resultado del examen</h1><p>${esc(ex.nombre)}${ex.grupo ? ' · ' + esc(ex.grupo) : ''} · ${esc(ex.ctt)}<br><span class="peq">Variante ${ex.semilla} · entregado el ${new Date(ex.fin).toLocaleString('es-UY')} · ${dur} minutos</span></p>
        <div class="nota-grande"><span>${r.nota}</span><small>Nota (1 a 12)</small></div>${apr}
        <table class="tabla-res"><tr><th>Parte</th><th>Puntos</th></tr><tr><td>Teoría (${r.teoria.filter(t => t.ok).length} de ${r.teoria.length} correctas)</td><td>${U.num(r.ptsTeoria, 1)} / ${CONFIG.pesoTeoria}</td></tr><tr><td>Práctica</td><td>${U.num(r.ptsPractica, 1)} / ${CONFIG.pesoPractica}</td></tr><tr class="tot"><td>Total</td><td>${U.num(r.total, 1)} / 100</td></tr></table>
        <h2>Detalle de la práctica</h2>${r.practicas.map((p, i) => `<details ${CONFIG.mostrarDetalle ? '' : 'hidden'}><summary><b>Práctica ${i + 1}: ${esc(p.titulo)}</b> — ${U.num(p.sobre10, 1)} / 10</summary><ul class="crit">${p.criterios.map(c => `<li class="${c.pts >= c.max - 1e-9 ? 'ok' : (c.pts > 0 ? 'parcial' : 'mal')}">${esc(c.texto)} <span>${U.num(c.pts, 1)} / ${U.num(c.max, 1)}</span></li>`).join('')}</ul></details>`).join('')}
        <h2>Detalle de la teoría</h2><ol class="teo-res">${r.teoria.map(t => `<li class="${t.ok ? 'ok' : 'mal'}">${esc(B.TEORIA.find(x => x.id === t.id).tema)}: ${t.ok ? 'correcta' : (t.respondida ? 'incorrecta' : 'sin responder')}</li>`).join('')}</ol>
        <div class="envio" aria-live="polite"></div>
        <p class="acciones"><button class="nuevo peq">Nuevo examen (docente)</button></p></section>`;
      const caja = raiz.querySelector('.envio');
      function pintarEnvio(estado, detalle) {
        if (estado === 'ok') caja.innerHTML = '<p class="envio-ok">✔ Tu examen se envió a tu docente.</p>';
        else if (estado === 'enviando') caja.innerHTML = '<p class="envio-info">Enviando el examen a tu docente…</p>';
        else { caja.innerHTML = `<p class="envio-mal">✖ El examen <b>todavía no se envió</b> (${esc(detalle || 'sin conexión')}). Revisá la conexión a internet y volvé a intentar. No cierres esta página y avisale a tu docente.</p><button class="primario reenviar">Enviar examen</button>`; caja.querySelector('.reenviar').onclick = intentar; }
      }
      function intentar() {
        pintarEnvio('enviando');
        enviar(ex, (n) => { caja.innerHTML = `<p class="envio-info">Enviando el examen a tu docente… (reintento ${n})</p>`; }).then(() => { ex.enviado = Date.now(); guardarYa(); pintarEnvio('ok'); }).catch((e) => pintarEnvio('mal', e === 'sin-config' ? 'el envío no está configurado' : 'no hubo respuesta'));
      }
      if (ex.enviado) pintarEnvio('ok'); else intentar();
      raiz.querySelector('.nuevo').onclick = () => {
        const f = U.el('div', { class: 'sim-modal-fondo' });
        f.innerHTML = `<div class="sim-modal"><h4>Nuevo examen</h4><p>Esto borra el examen de esta computadora.${ex.enviado ? '' : ' <b>Atención: este examen todavía no se envió.</b>'}</p><label>Clave docente <input type="password" class="cl"></label><p class="peq err"></p><div class="sim-modal-bot"><button class="no">Cancelar</button> <button class="primario si">Borrar y empezar otro</button></div></div>`;
        document.body.appendChild(f); f.querySelector('.no').onclick = () => f.remove();
        f.querySelector('.si').onclick = () => { if (f.querySelector('.cl').value !== CONFIG.claveDocente) { f.querySelector('.err').textContent = 'Clave incorrecta.'; return; } try { localStorage.removeItem(CLAVE); } catch (e) { } f.remove(); ex = null; pantallaInicio(); };
      };
    }

    if (!ex || ex.version !== CONFIG.version) pantallaInicio();
    else if (ex.terminado) pantallaResultado();
    else if (restante() <= 0) finalizar();
    else pantallaExamen();
  }

  // Envía el examen completo (con el resultado) al script del docente. El script evita duplicados.
  // Informe legible del examen (el script de Google lo convierte en PDF para el docente).
  function trabajo(inst, E) {
    E = E || {}; const D = inst.datos, L = [];
    if (inst.herramienta === 'planilla') {
      const bloq = new Set(D.bloqueadas), c = E.celdas || {};
      const h = B.hojaDe(D, E);
      Object.keys(c).filter(k => !bloq.has(k) && c[k].raw).sort((x, y) => { const a = G.Planilla.partir(x), b = G.Planilla.partir(y); return a.c - b.c || a.f - b.f; })
        .forEach(k => L.push(`<code>${esc(k)}</code>: <code>${esc(c[k].raw)}</code> → ${esc(G.Planilla.mostrar(h.valor(k), h.fmt(k)))}`));
      const fm = Object.keys(c).filter(k => c[k].fmt && Object.keys(c[k].fmt).length); if (fm.length) L.push('Celdas con formato: ' + esc(fm.join(', ')));
    } else if (inst.herramienta === 'correo') {
      (E.enviados || []).forEach((m, i) => L.push(`Correo enviado ${i + 1}: Para: ${esc(m.para.join(', ') || '—')} · CC: ${esc(m.cc.join(', ') || '—')} · CCO: ${esc(m.cco.join(', ') || '—')} · Asunto: «${esc(m.asunto || '')}» · Adjuntos: ${esc(m.adjuntos.map(a => a.nombre).join(', ') || '—')} · Enlaces de Drive: ${esc(m.enlacesDrive.map(a => a.nombre).join(', ') || '—')}<br>Mensaje: ${esc(m.cuerpo || '')}`));
      (E.filtros || []).forEach((f, i) => L.push(`Filtro ${i + 1}: ${esc(JSON.stringify(f))}`));
    } else if (inst.herramienta === 'drive') {
      const I = E.items || [], nom = (id) => id === 'raiz' ? 'Mi unidad' : ((I.find(x => x.id === id) || {}).nombre || id);
      I.forEach(i => L.push(`${i.tipo === 'carpeta' ? 'Carpeta' : 'Archivo'} «${esc(i.nombre)}» — en ${esc(nom(i.padre))}${(E.compartidos || {})[i.id] && E.compartidos[i.id].length ? ' — compartido con ' + esc(E.compartidos[i.id].map(p => p.email + ' (' + p.rol + ')').join(', ')) : ''}${(E.acceso || {})[i.id] === 'enlace' ? ' — abierto con enlace' : ''}`));
    } else if (inst.herramienta === 'docs') {
      (E.estilos || []).forEach((st, i) => { if (st !== 'normal') L.push(`${esc(st)}: ${esc(D.parrafos[i].texto)}`); }); L.push('Índice: ' + (E.indice ? 'insertado' : 'no'));
    } else if (inst.herramienta === 'mapa') { L.push('Respuestas: ' + esc(JSON.stringify(E.respuestas || {}))); }
    return L.length ? '<ul>' + L.map(x => `<li>${x}</li>`).join('') + '</ul>' : '<p><i>No trabajó en esta práctica.</i></p>';
  }
  // ---- Acta del examen (el script de Google la convierte en el PDF que llega al docente, apto para bedelía) ----
  const PALABRAS = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
  const TZ = 'America/Montevideo';
  function fecha(ms) { return ms ? new Date(ms).toLocaleDateString('es-UY', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'; }
  function hora(ms) { return ms ? new Date(ms).toLocaleTimeString('es-UY', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }) : '—'; }
  // Planilla dibujada como tabla: con los datos dados y lo que escribió el estudiante (valor y, debajo, la fórmula).
  function hojaHTML(D, E, sobrio) {
    const h = B.hojaDe(D, E), bloq = new Set(D.bloqueadas), c = (E && E.celdas) || {}, P = G.Planilla;
    let ultF = 0, ultC = 0;
    for (let f = 0; f < D.filas; f++) for (let k = 0; k < D.cols; k++) { const ref = P.armar(k, f); if ((h.celdas[ref] && h.celdas[ref].raw) || Object.keys(h.fmt(ref)).length) { ultF = Math.max(ultF, f); ultC = Math.max(ultC, k); } }
    let t = '<table class="hoja"><tr><th></th>';
    for (let k = 0; k <= ultC; k++) t += `<th>${P.colLetra(k)}</th>`;
    t += '</tr>';
    for (let f = 0; f <= ultF; f++) {
      t += `<tr><th>${f + 1}</th>`;
      for (let k = 0; k <= ultC; k++) {
        const ref = P.armar(k, f), fm = h.fmt(ref), v = h.valor(ref), raw = (h.celdas[ref] && h.celdas[ref].raw) || '';
        const est = [fm.negrita ? 'font-weight:bold' : '', fm.fondo ? 'background:#dde7f3' : '', fm.alin ? 'text-align:' + ({ izq: 'left', centro: 'center', der: 'right' }[fm.alin] || fm.alin) : (typeof v === 'number' ? 'text-align:right' : ''), fm.bordes ? 'border:1.5px solid #000' : ''].filter(Boolean).join(';');
        const editable = !bloq.has(ref) && raw, suyo = !!E && editable;
        t += `<td class="${bloq.has(ref) ? 'dato' : suyo ? 'suyo' : ''}" style="${est}">${esc(raw === '' ? '' : P.mostrar(v, fm))}${editable && String(raw).trim().startsWith('=') ? `<div class="form">${esc(raw)}</div>` : ''}</td>`;
      }
      t += '</tr>';
    }
    t += '</table>';
    const fm = Object.keys(c).filter(k => c[k].fmt && Object.keys(c[k].fmt).length);
    if (sobrio) return t;
    return t + `<p class="peq">Celdas grises: datos dados. Celdas con borde azul: lo que escribió el estudiante (valor y, debajo, la fórmula).${fm.length ? ' Formato aplicado en: ' + esc(fm.join(', ')) + '.' : ''}</p>`;
  }
  // PDF de CORRECCIÓN, sólo para el docente: respuestas correctas, criterios y puntajes.
  function correccionHTML(ex, r) {
    r = r || calcular(ex);
    const min = ex.fin ? Math.round((ex.fin - ex.inicio) / 60000) : '—';
    const apro = CONFIG.notaAprobacion ? (r.nota >= CONFIG.notaAprobacion ? 'Aprobado' : 'No aprobado') : '';
    let h = `<html><head><meta charset="utf-8"><title>Corrección - ${esc(ex.nombre)}</title><style>
@page{size:A4;margin:16mm 15mm}
body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;color:#000;line-height:1.35}
h1{font-size:15pt;margin:0 0 2px;text-align:center}
.inst{text-align:center;font-size:10pt;margin:0;letter-spacing:.5px}
h2{font-size:12.5pt;border-bottom:1.5px solid #000;padding-bottom:2px;margin:20px 0 8px}
h3{font-size:11pt;margin:14px 0 4px}
table{border-collapse:collapse;width:100%}
td,th{border:1px solid #777;padding:3px 6px;text-align:left;vertical-align:top}
.datos th{width:30%;background:#f0f0f0}
.nota{border:2px solid #000;margin:12px 0;padding:8px 12px}
.nota .n{font-size:26pt;font-weight:bold}
.resumen th,.resumen td{text-align:center}
.preg{page-break-inside:avoid;margin:0 0 8px}
.preg ol{margin:2px 0 2px 0;padding-left:22px}
.preg li{margin:1px 0}
.elegida{font-weight:bold}
.marca{font-size:9pt;font-weight:bold;margin-left:6px}
.ok{color:#14632a}.mal{color:#a11a12}
.peq{font-size:8.5pt;color:#444}
.cons{border-left:3px solid #999;padding:2px 0 2px 10px;margin:4px 0 8px}
table.hoja{width:auto;font-size:8.5pt;margin:4px 0}
table.hoja th{background:#eee;text-align:center;font-weight:normal;color:#444}
table.hoja td{min-width:46px}
table.hoja td.dato{background:#f2f2f2}
table.hoja td.suyo{border:1.5px solid #1f4e9a}
.form{font-family:monospace;font-size:7.5pt;color:#1f4e9a}
.crit,.preg,table.hoja{page-break-inside:avoid}
.crit td:last-child{width:22%;text-align:right;white-space:nowrap}
.firma{margin-top:36px}
.firma td{border:none;padding-top:30px;width:50%}
.firma span{display:block;border-top:1px solid #000;width:85%;padding-top:2px;font-size:9pt}
</style></head><body>`;
    h += `<p class="inst">${esc(CONFIG.institucion)}</p><h1>Corrección del examen de ${esc(CONFIG.asignatura)}</h1><p class="inst">Uso interno del docente</p>`;
    h += `<table class="datos" style="margin-top:10px"><tr><th>Estudiante</th><td><b>${esc(ex.nombre)}</b></td></tr><tr><th>Tecnicatura</th><td>${esc(ex.ctt || '—')}</td></tr><tr><th>Grupo</th><td>${esc(ex.grupo || '—')}</td></tr><tr><th>Docente</th><td>${esc(CONFIG.docente)}</td></tr><tr><th>Fecha</th><td>${fecha(ex.inicio)}</td></tr><tr><th>Hora</th><td>Comienzo ${hora(ex.inicio)} · Entrega ${hora(ex.fin)} (${min} minutos de ${CONFIG.duracionMin})</td></tr><tr><th>Variante del examen</th><td>${esc(ex.semilla)}</td></tr></table>`;
    h += `<div class="nota">Nota final (escala de 1 a 12): <span class="n">${r.nota}</span> <b>(${PALABRAS[r.nota] || ''})</b>${apro ? ' · ' + apro : ''}</div>`;
    h += `<table class="resumen"><tr><th>Parte teórica</th><th>Parte práctica</th><th>Total</th></tr><tr><td>${U.num(r.ptsTeoria, 1)} / ${CONFIG.pesoTeoria}</td><td>${U.num(r.ptsPractica, 1)} / ${CONFIG.pesoPractica}</td><td><b>${U.num(r.total, 1)} / 100</b></td></tr></table>`;
    h += `<p class="peq">Puntaje por ejercicio: ${r.practicas.map((p, i) => 'Práctica ' + (i + 1) + ' ' + U.num(p.sobre10, 1) + '/10').join(' · ')}. Conversión a nota: ${CONFIG.escala === 'lineal' ? 'lineal, 0 % = 1 y 100 % = 12' : 'con el 6 en el 60 %'}.</p>`;
    // Parte teórica: cada pregunta con todas sus opciones en el orden en que el estudiante las vio.
    const ptsP = CONFIG.pesoTeoria / r.teoria.length;
    h += `<h2>Parte teórica (${CONFIG.pesoTeoria} puntos: ${r.teoria.length} preguntas de ${U.num(ptsP, 0)} puntos)</h2>`;
    r.teoria.forEach((t, i) => {
      const q = B.TEORIA.find(x => x.id === t.id), a = ex.teoria[t.id], ord = ordenOpciones(ex.semilla, t.id);
      h += `<div class="preg"><b>${i + 1}. ${esc(q.texto)}</b><ol type="a">` + ord.map(o => `<li class="${o === a ? 'elegida' : ''}">${esc(q.op[o])}${o === a ? ' <span class="marca">◀ su respuesta</span>' : ''}${o === 0 ? ' <span class="marca ok">✔ correcta</span>' : ''}</li>`).join('') + `</ol><span class="${t.ok ? 'ok' : 'mal'}"><b>${a === undefined || a === null ? 'Sin responder' : t.ok ? 'Correcta' : 'Incorrecta'}</b> · ${U.num(t.ok ? ptsP : 0, 0)} / ${U.num(ptsP, 0)} puntos</span></div>`;
    });
    // Parte práctica: consigna completa, lo que hizo y los criterios de corrección.
    const ptsPr = CONFIG.pesoPractica / r.practicas.length;
    h += `<h2>Parte práctica (${CONFIG.pesoPractica} puntos: ${r.practicas.length} ejercicios de ${U.num(ptsPr, 2)} puntos)</h2>`;
    r.practicas.forEach((p, i) => {
      const inst = instancia(ex.semilla, p.id), E = ex.practicas[p.id];
      h += `<h3>Práctica ${i + 1}: ${esc(p.titulo)} · ${U.num(p.sobre10, 1)} / 10 (${U.num(p.sobre10 * ptsPr / 10, 1)} / ${U.num(ptsPr, 2)} puntos)</h3>`;
      h += `<p class="peq"><b>Consigna propuesta:</b></p><div class="cons">${inst.consigna}</div>`;
      if (inst.herramienta === 'planilla') {
        const D = inst.datos, bloq = new Set(D.bloqueadas);
        if (Object.keys(D.celdas).some(k => !bloq.has(k) && D.celdas[k].raw)) h += `<p class="peq"><b>Planilla tal como se le entregó:</b></p>` + hojaHTML(D, null).replace(/<p class="peq">Celdas grises[\s\S]*$/, '');
      }
      h += `<p class="peq"><b>Lo que hizo el estudiante:</b></p>` + (inst.herramienta === 'planilla' ? hojaHTML(inst.datos, E) : trabajo(inst, E));
      h += '<table class="crit"><tr><th>Criterio de corrección</th><th>Puntos (sobre 10)</th></tr>' + p.criterios.map(c => `<tr><td>${esc(c.texto)}</td><td class="${c.pts >= c.max - 1e-9 ? 'ok' : 'mal'}">${U.num(c.pts, 1)} / ${U.num(c.max, 1)}</td></tr>`).join('') + '</table>';
    });
    h += `<table class="firma"><tr><td><span>Firma del docente: ${esc(CONFIG.docente)}</span></td><td><span>Fecha</span></td></tr></table>`;
    h += `<p class="peq" style="margin-top:14px">Examen corregido automáticamente y enviado al docente el ${fecha(ex.fin)} a las ${hora(ex.fin)} (hora de Uruguay). Versión ${esc(CONFIG.version)}.</p>`;
    return h + '</body></html>';
  }

  // PDF para BEDELÍA: sobrio, sólo datos del estudiante, nota final y sus respuestas.
  function informeHTML(ex, r) {
    r = r || calcular(ex);
    let h = `<html><head><meta charset="utf-8"><title>Examen ${esc(CONFIG.asignatura)} - ${esc(ex.nombre)}</title><style>
@page{size:A4;margin:18mm 16mm}
body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;color:#000;line-height:1.35}
.inst{text-align:center;font-size:9.5pt;margin:0}
h1{font-size:15pt;margin:2px 0 12px;text-align:center}
h2{font-size:12pt;border-bottom:1px solid #000;padding-bottom:2px;margin:18px 0 8px}
h3{font-size:10.5pt;margin:12px 0 4px;page-break-after:avoid}
.prac{page-break-inside:avoid}
table{border-collapse:collapse}
.datos{width:100%}
.datos th,.datos td{border:1px solid #000;padding:5px 8px;text-align:left}
.datos th{width:28%;font-weight:normal;background:#f2f2f2}
.nota{font-size:18pt;font-weight:bold}
.linea{font-size:9pt;margin:6px 0 0;color:#333}
.preg{margin:0 0 8px;page-break-inside:avoid}
.resp{margin:2px 0 0 18px}
ul{margin:2px 0;padding-left:20px}
table.hoja{font-size:8.5pt;margin:4px 0;page-break-inside:avoid}
table.hoja th,table.hoja td{border:1px solid #999;padding:2px 5px;vertical-align:top}
table.hoja th{background:#eee;font-weight:normal;color:#444;text-align:center}
table.hoja td{min-width:44px}
table.hoja td.dato{background:#f4f4f4}
.form{font-family:monospace;font-size:7.5pt;color:#333}
</style></head><body>`;
    h += `<p class="inst">${esc(CONFIG.institucion)}</p><h1>Examen de ${esc(CONFIG.asignatura)}</h1>`;
    h += `<table class="datos"><tr><th>Estudiante</th><td><b>${esc(ex.nombre)}</b></td></tr><tr><th>Grupo</th><td>${esc(ex.grupo || '—')}</td></tr><tr><th>Tecnicatura</th><td>${esc(ex.ctt || '—')}</td></tr><tr><th>Nota final</th><td><span class="nota">${r.nota}</span> (${PALABRAS[r.nota] || ''})</td></tr></table>`;
    h += `<p class="linea">Docente: ${esc(CONFIG.docente)} · ${fecha(ex.fin || ex.inicio)}, ${hora(ex.fin || ex.inicio)}</p>`;
    h += '<h2>Parte teórica</h2>';
    r.teoria.forEach((t, i) => {
      const q = B.TEORIA.find(x => x.id === t.id), a = ex.teoria[t.id];
      h += `<div class="preg"><b>${i + 1}. ${esc(q.texto)}</b><div class="resp">Respuesta: ${a === undefined || a === null ? '<i>sin responder</i>' : esc(q.op[a])}</div></div>`;
    });
    h += '<h2>Parte práctica</h2>';
    r.practicas.forEach((p, i) => {
      const inst = instancia(ex.semilla, p.id), E = ex.practicas[p.id];
      h += `<div class="prac"><h3>Práctica ${i + 1}: ${esc(p.titulo)}</h3>` + (inst.herramienta === 'planilla' ? hojaHTML(inst.datos, E, true) : trabajo(inst, E)) + '</div>';
    });
    return h + '</body></html>';
  }

  function enviarUnaVez(cuerpo) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null; const t = ctrl && setTimeout(() => ctrl.abort(), 45000);
    return fetch(CONFIG.urlEnvio, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: cuerpo, signal: ctrl && ctrl.signal })
      .then(r => r.json()).then(j => { clearTimeout(t); if (!j || !j.ok) throw (j && j.error) || 'error'; return j; }, (e) => { clearTimeout(t); throw e; });
  }
  // Envía el examen y su informe. Si falla, reintenta solo, esperando un tiempo al azar (así no chocan los que envían a la vez).
  function enviar(ex, alReintentar) {
    if (!CONFIG.urlEnvio) return Promise.reject('sin-config');
    const r = calcular(ex);
    const cuerpo = JSON.stringify({ examen: Object.assign({}, ex, { resultado: r }), informe: informeHTML(ex, r), correccion: correccionHTML(ex, r) });
    let intento = 0;
    const probar = () => enviarUnaVez(cuerpo).catch((e) => {
      intento++; if (intento >= CONFIG.reintentosEnvio || e === 'formato' || e === 'tamaño') throw e;
      const espera = (2000 + Math.random() * 4000) * intento; if (alReintentar) alReintentar(intento, espera);
      return new Promise(ok => setTimeout(ok, espera)).then(probar);
    });
    return probar();
  }


  G.Examen = { CONFIG, enviar, informeHTML, correccionHTML, nota, sortear, instancia, nuevo, calcular, iniciarUI, ordenOpciones };
})(typeof window !== 'undefined' ? window : globalThis);
