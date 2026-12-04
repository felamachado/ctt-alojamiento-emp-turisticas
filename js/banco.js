/* Banco del examen de Informática Aplicada (CTT Gestión de Alojamiento y CTT Gestión de Empresas Turísticas).
   12 preguntas teóricas + 12 prácticas simuladas. Basado en lo dado en 2026 (parciales 1 y 2 de ambas CTT).
   Cada práctica: generar(rng) -> { consigna, herramienta, datos }  y  evaluar(datos, estado) -> [criterios]. */
(function (G) {
  'use strict';
  const U = G.U, P = G.Planilla, S = G.Sim, esc = U.esc;

  // ------------------------------------------------------------------ TEORÍA
  // La primera opción es siempre la correcta (se mezclan al mostrarlas).
  // El banco teórico está codificado en js/teoria.js (se genera desde fuente/teoria.json, que no se publica).
  // La primera opción de cada pregunta es la correcta (se mezclan al mostrarlas).
  const TEORIA = (function () {
    const cod = G.TEORIA_COD, clave = 'utu-informatica-aplicada';
    const bin = typeof atob === 'function' ? atob(cod) : Buffer.from(cod, 'base64').toString('binary');
    const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ clave.charCodeAt(i % clave.length);
    return JSON.parse(new TextDecoder().decode(bytes));
  })();

  // ------------------------------------------------------------------ AYUDAS PLANILLA
  const vnum = (h, ref) => { const v = h.valor(ref); return typeof v === 'number' ? v : (v === null ? 0 : NaN); };
  const igual = (a, b) => typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-6);
  function hojaDe(D, E) {
    const h = new P.Hoja(D.cols, D.filas); h.importar((E && E.celdas) || D.celdas);
    D.bloqueadas.forEach(r => { const c = h.celdas[r] || (h.celdas[r] = {}); c.raw = D.celdas[r] ? D.celdas[r].raw : ''; });
    h.recalcular(); return h;
  }
  function perturbar(h, D) { // cambia los números de los datos para ver si las fórmulas "se actualizan"
    const k = h.clonar();
    (D.variables || []).forEach((r, i) => { const o = P.interpretarEntrada(D.celdas[r].raw); if (typeof o === 'number') k.poner(r, String(U.redondear(o < 1 ? o * 0.5 + 0.05 : o * (1.3 + 0.1 * (i % 4)) + (i % 3) + 1, 2))); });
    k.recalcular(); return k;
  }
  function crit(texto, max, frac) { const f = Math.max(0, Math.min(1, frac)); return { texto, max, pts: max * f }; }
  // objetivos: [{ref, calc: (h)=>valor esperado}]; devuelve fracciones
  function revisar(h, hp, objetivos) {
    let ok = 0, din = 0, form = 0;
    objetivos.forEach(o => { if (h.esFormula(o.ref)) form++; if (igual(h.valor(o.ref), o.calc(h))) ok++; if (h.esFormula(o.ref) && igual(hp.valor(o.ref), o.calc(hp))) din++; });
    const n = objetivos.length; return { form: form / n, ok: ok / n, din: din / n };
  }
  function celdasDe(tabla) { // {A1:'x'} -> {A1:{raw:'x'}}
    const c = {}; for (const k in tabla) c[k] = { raw: String(tabla[k]) }; return c;
  }
  const consignaPlanilla = (txt) => txt + '<p class="peq">Escribí las fórmulas empezando con <code>=</code>. Podés hacer clic en una celda mientras escribís la fórmula para insertar su referencia, y copiar fórmulas con <b>Copiar</b> y <b>Pegar</b> (o Ctrl+C / Ctrl+V). Las celdas grises tienen los datos y no se pueden cambiar.</p>';

  const PRACTICAS = [];

  // P01 — Total de cada reserva (multiplicación con referencias y copiar fórmula)
  PRACTICAS.push({
    id: 'P01', grupo: 'planilla', titulo: 'Total de cada reserva', minutos: 7,
    generar(r) {
      const n = 6, t = { A1: 'Reserva', B1: 'Tarifa por noche (USD)', C1: 'Noches', D1: 'Total (USD)' }, vars = [];
      for (let i = 0; i < n; i++) { const f = i + 2; t['A' + f] = 'R-' + r.entero(100, 999); t['B' + f] = r.elegir([45, 60, 72, 85, 90, 110, 120, 135]); t['C' + f] = r.entero(1, 9); vars.push('B' + f, 'C' + f); }
      const bloq = Object.keys(t).filter(k => k !== 'D1');
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>Sos responsable de reservas del hotel. En la columna <b>D</b> calculá el <b>total de cada reserva</b> (tarifa por noche × cantidad de noches), desde D2 hasta D${n + 1}.</p><p>Usá fórmulas con referencias a las celdas, para que el total cambie solo si cambia la tarifa o las noches.</p>`),
        datos: { nombre: 'Reservas de la semana', cols: 6, filas: 10, celdas: celdasDe(t), bloqueadas: bloq, variables: vars, n, anchos: { A: 70, B: 150, C: 70, D: 100 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D), obj = [];
      for (let i = 0; i < D.n; i++) { const f = i + 2; obj.push({ ref: 'D' + f, calc: (x) => vnum(x, 'B' + f) * vnum(x, 'C' + f) }); }
      const r = revisar(h, hp, obj);
      return [crit('Usaste fórmulas en la columna Total', 2, r.form), crit('Los totales son correctos', 5, r.ok), crit('Las fórmulas usan referencias (se actualizan si cambian los datos)', 3, r.din)];
    }
  });

  // P02 — Resumen semanal: SUMA y PROMEDIO
  PRACTICAS.push({
    id: 'P02', grupo: 'planilla', titulo: 'Resumen de ocupación semanal', minutos: 7,
    generar(r) {
      const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
      const t = { A1: 'Día', B1: 'Habitaciones ocupadas', C1: 'Huéspedes', A10: 'Total', A11: 'Promedio diario' }, vars = [];
      dias.forEach((d, i) => { const f = i + 2; t['A' + f] = d; t['B' + f] = r.entero(8, 40); t['C' + f] = t['B' + f] + r.entero(4, 30); vars.push('B' + f, 'C' + f); });
      const bloq = Object.keys(t);
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>El hostel registró la ocupación de la semana. Completá el resumen con <b>funciones</b>:</p><ul><li>En <b>B10</b> y <b>C10</b>: el total de la semana de cada columna.</li><li>En <b>B11</b> y <b>C11</b>: el promedio diario de cada columna.</li></ul>`),
        datos: { nombre: 'Ocupación semanal', cols: 6, filas: 13, celdas: celdasDe(t), bloqueadas: bloq, variables: vars, anchos: { A: 110, B: 160, C: 90 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D);
      const suma = (x, c) => { let s = 0; for (let f = 2; f <= 8; f++) s += vnum(x, c + f); return s; };
      const out = [];
      [['B10', 'Total de habitaciones (B10)', (x) => suma(x, 'B')], ['C10', 'Total de huéspedes (C10)', (x) => suma(x, 'C')], ['B11', 'Promedio de habitaciones (B11)', (x) => suma(x, 'B') / 7], ['C11', 'Promedio de huéspedes (C11)', (x) => suma(x, 'C') / 7]].forEach(([ref, txt, fn]) => {
        const r = revisar(h, hp, [{ ref, calc: fn }]);
        out.push(crit(txt + ': resultado correcto', 1.5, r.ok)); out.push(crit(txt + ': calculado con fórmula que se actualiza', 1, r.din));
      });
      return out;
    }
  });

  // P03 — CONTAR y CONTARA
  PRACTICAS.push({
    id: 'P03', grupo: 'planilla', titulo: 'Contar pasajeros, documentos y pagos', minutos: 8,
    generar(r) {
      const nombres = r.mezclar(['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Facundo', 'Gabriela', 'Hernán', 'Inés', 'Joaquín', 'Lucía', 'Martín', 'Natalia', 'Pablo']);
      const t = { A1: 'Pasajero', B1: 'Documento', C1: 'Pago (USD)', E2: 'Pasajeros inscriptos', E3: 'Documentos cargados (número)', E4: 'Pagos registrados' };
      const n = r.entero(9, 11);
      for (let i = 0; i < n; i++) {
        const f = i + 2; t['A' + f] = nombres[i];
        const d = r(); if (d < 0.65) t['B' + f] = r.entero(1000000, 6999999); else if (d < 0.85) t['B' + f] = 'pendiente';
        if (r() < 0.6) t['C' + f] = r.elegir([150, 200, 250, 300, 350]);
      }
      const bloq = Object.keys(t);
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>La agencia organiza una excursión. La lista ocupa las filas <b>2 a 13</b> (algunas filas están vacías porque todavía quedan lugares). Calculá con <b>funciones</b>, usando siempre el rango de la fila 2 a la 13:</p><ul><li>En <b>F2</b>: cuántos pasajeros hay inscriptos (columna A).</li><li>En <b>F3</b>: cuántos documentos están cargados <b>como número</b> (columna B; "pendiente" no cuenta).</li><li>En <b>F4</b>: cuántos pagos hay registrados (columna C).</li></ul>`),
        datos: { nombre: 'Excursión', cols: 7, filas: 15, celdas: celdasDe(t), bloqueadas: bloq, anchos: { A: 90, B: 100, C: 90, E: 200 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E);
      const cont = (x, c, soloNum) => { let k = 0; for (let f = 2; f <= 13; f++) { const v = x.valor(c + f); if (soloNum ? typeof v === 'number' : (v !== null && v !== '')) k++; } return k; };
      const hp = h.clonar(); // perturbación: se agrega un pasajero, un documento y un pago en la fila 13, y se vacía la fila 2
      hp.poner('A13', 'Nuevo'); hp.poner('B13', '5123456'); hp.poner('C13', '180'); hp.poner('A2', ''); hp.poner('B2', 'pendiente'); hp.poner('C2', ''); hp.recalcular();
      const out = [];
      [['F2', 'Pasajeros inscriptos (F2)', (x) => cont(x, 'A', false)], ['F3', 'Documentos numéricos (F3)', (x) => cont(x, 'B', true)], ['F4', 'Pagos registrados (F4)', (x) => cont(x, 'C', true)]].forEach(([ref, txt, fn]) => {
        const r = revisar(h, hp, [{ ref, calc: fn }]);
        out.push(crit(txt + ': resultado correcto', 2, r.ok)); out.push(crit(txt + ': función con el rango completo (se actualiza)', 4 / 3, r.din));
      });
      return out;
    }
  });

  // P04 — IVA en una celda aparte
  PRACTICAS.push({
    id: 'P04', grupo: 'planilla', titulo: 'IVA con la tasa en una celda aparte', minutos: 8,
    generar(r) {
      const t = { A1: 'Paquete', B1: 'Precio sin IVA', C1: 'IVA', D1: 'Precio final', F1: 'Tasa de IVA', G1: '22%' }, vars = [];
      const paq = r.tomar(['Termas 2 noches', 'City tour', 'Fin de semana en Colonia', 'Escapada a la costa', 'Ruta del vino', 'Avistaje de aves', 'Paseo en kayak', 'Noche de tango'], 6);
      paq.forEach((p, i) => { const f = i + 2; t['A' + f] = p; t['B' + f] = r.entero(8, 60) * 50; vars.push('B' + f); });
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>La tasa de IVA está en la celda <b>G1</b>. Calculá:</p><ul><li>En <b>C2:C7</b>, el IVA de cada paquete, usando la celda G1 (no escribas 22% dentro de la fórmula).</li><li>En <b>D2:D7</b>, el precio final (precio sin IVA + IVA).</li></ul><p class="peq">Podés escribir la fórmula en cada celda o copiarla.</p>`),
        datos: { nombre: 'Precios de paquetes', cols: 7, filas: 10, celdas: celdasDe(t), bloqueadas: Object.keys(t), variables: vars, anchos: { A: 170, B: 110, C: 80, D: 100, F: 90 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E);
      const hp = perturbar(h, D); // cambian los precios
      const ht = h.clonar(); ht.poner('G1', '10%'); ht.recalcular(); // cambia la tasa
      const iva = [], tot = [];
      for (let f = 2; f <= 7; f++) { iva.push({ ref: 'C' + f, calc: (x) => vnum(x, 'B' + f) * vnum(x, 'G1') }); tot.push({ ref: 'D' + f, calc: (x) => vnum(x, 'B' + f) * (1 + vnum(x, 'G1')) }); }
      const rI = revisar(h, hp, iva), rT = revisar(h, hp, tot), rTasa = revisar(h, ht, iva.concat(tot));
      return [crit('IVA de cada paquete correcto (C2:C7)', 3, rI.ok), crit('Precio final correcto (D2:D7)', 2, rT.ok), crit('Si cambia la tasa en G1, todo se recalcula', 3, rTasa.din), crit('Si cambian los precios, todo se recalcula', 2, (rI.din + rT.din) / 2)];
    }
  });

  // P05 — Rango y lista de celdas
  PRACTICAS.push({
    id: 'P05', grupo: 'planilla', titulo: 'Sumar un rango o sólo algunas celdas', minutos: 6,
    generar(r) {
      const t = { A1: 'Canal de venta', B1: 'Venta (USD)', D2: 'Ventas por Agencia', D3: 'Total de ventas' }, vars = [], filasAg = [];
      const pos = r.tomar([2, 3, 4, 5, 6, 7, 8, 9], 3).sort((a, b) => a - b);
      for (let f = 2; f <= 9; f++) { const ag = pos.includes(f); t['A' + f] = ag ? 'Agencia' : r.elegir(['Web propia', 'Teléfono', 'Mostrador', 'Redes sociales']); t['B' + f] = r.entero(3, 40) * 25; vars.push('B' + f); if (ag) filasAg.push(f); }
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>En la planilla de ventas del día:</p><ul><li>En <b>E2</b>, sumá <b>sólo</b> las ventas cuyo canal es <b>Agencia</b>, nombrando cada celda dentro de la función.</li><li>En <b>E3</b>, sumá todas las ventas de la columna B con un <b>rango</b>.</li></ul>`),
        datos: { nombre: 'Ventas por canal', cols: 6, filas: 11, celdas: celdasDe(t), bloqueadas: Object.keys(t), variables: vars, filasAg, anchos: { A: 130, B: 100, D: 150 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D);
      const rA = revisar(h, hp, [{ ref: 'E2', calc: (x) => D.filasAg.reduce((s, f) => s + vnum(x, 'B' + f), 0) }]);
      const rT = revisar(h, hp, [{ ref: 'E3', calc: (x) => { let s = 0; for (let f = 2; f <= 9; f++) s += vnum(x, 'B' + f); return s; } }]);
      return [crit('Ventas por Agencia correctas (E2)', 4, rA.ok), crit('E2 usa referencias a las celdas (se actualiza)', 2, rA.din), crit('Total de ventas correcto (E3)', 2, rT.ok), crit('E3 usa el rango completo (se actualiza)', 2, rT.din)];
    }
  });

  // P06 — Formato de celdas
  PRACTICAS.push({
    id: 'P06', grupo: 'planilla', titulo: 'Dar formato a la tabla', minutos: 6,
    generar(r) {
      const t = { A1: 'Mes', B1: 'Ingresos', C1: 'Ocupación', D1: 'Huéspedes' };
      ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio'].forEach((m, i) => { const f = i + 2; t['A' + f] = m; t['B' + f] = r.entero(150, 900) * 100; t['C' + f] = String(r.entero(35, 98) / 100).replace('.', ','); t['D' + f] = r.entero(120, 900); });
      return { herramienta: 'planilla', consigna: `<p>Prepará la tabla para presentarla a la gerencia. Sin cambiar los datos:</p><ol><li>Encabezados <b>A1:D1</b> en <b>negrita</b>, <b>centrados</b> y con <b>color de relleno</b>.</li><li>Columna Ingresos <b>B2:B7</b> con formato de <b>moneda</b>.</li><li>Columna Ocupación <b>C2:C7</b> con formato de <b>porcentaje</b>.</li><li><b>Bordes</b> en toda la tabla <b>A1:D7</b>.</li></ol><p class="peq">Seleccioná un rango arrastrando el mouse o con Mayús + clic, y usá los botones de la barra.</p>`,
        datos: { nombre: 'Informe semestral', cols: 6, filas: 10, celdas: celdasDe(t), bloqueadas: Object.keys(t), anchos: { A: 90, B: 110, C: 90, D: 90 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E);
      const frac = (refs, fn) => refs.filter(r => fn(h.fmt(r))).length / refs.length;
      const rango = (c1, c2, f1, f2) => { const o = []; for (let f = f1; f <= f2; f++) for (let c = P.colNum(c1); c <= P.colNum(c2); c++) o.push(P.armar(c, f - 1)); return o; };
      const enc = rango('A', 'D', 1, 1);
      return [crit('Encabezados en negrita', 2, frac(enc, f => f.negrita)), crit('Encabezados centrados', 1, frac(enc, f => f.alin === 'centro')), crit('Encabezados con relleno de color', 1, frac(enc, f => f.fondo)),
        crit('Ingresos con formato de moneda', 2, frac(rango('B', 'B', 2, 7), f => f.num === 'moneda')), crit('Ocupación con formato de porcentaje', 2, frac(rango('C', 'C', 2, 7), f => f.num === 'porcentaje')), crit('Bordes en toda la tabla', 2, frac(rango('A', 'D', 1, 7), f => f.bordes))];
    }
  });

  // P07 — Corregir fórmulas con errores
  PRACTICAS.push({
    id: 'P07', grupo: 'planilla', titulo: 'Encontrar y corregir errores', minutos: 9,
    generar(r) {
      const t = { A1: 'Servicio', B1: 'Precio (USD)', C1: 'Cantidad', D1: 'Importe', A8: 'Total general', A9: 'Precio promedio' }, vars = [];
      const serv = r.tomar(['Traslado aeropuerto', 'Desayuno', 'Lavandería', 'Excursión', 'Cochera', 'Spa', 'Cena show'], 5);
      serv.forEach((s, i) => { const f = i + 2; t['A' + f] = s; t['B' + f] = r.entero(5, 60) * 5; t['C' + f] = r.entero(1, 12); vars.push('B' + f, 'C' + f); });
      t.D2 = '=B2+C2'; t.D3 = '=' + t.B3 + '*' + t.C3; t.D4 = '=B4*C4'; t.D5 = 'B5*C5'; t.D6 = '=B6*C6'; t.D8 = '=SUMA(D2;D6)'; t.B9 = '=SUMA(B2:B6)';
      const bloq = Object.keys(t).filter(k => !['D2', 'D3', 'D4', 'D5', 'D6', 'D8', 'B9'].includes(k));
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>Un compañero armó esta planilla de servicios, pero tiene <b>cinco errores</b> en las fórmulas. Revisá cada celda de las columnas D y B (Importe = Precio × Cantidad; Total general = suma de todos los importes; Precio promedio = promedio de los precios) y corregilas para que el resultado sea correcto y se actualice si cambian los datos.</p><p class="peq">Mirá la fórmula de cada celda en la barra <b>fx</b>.</p>`),
        datos: { nombre: 'Servicios adicionales', cols: 6, filas: 11, celdas: celdasDe(t), bloqueadas: bloq, variables: vars, anchos: { A: 150, B: 100, C: 80, D: 90 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D);
      const imp = (x, f) => vnum(x, 'B' + f) * vnum(x, 'C' + f);
      const casos = [['D2', 'Importe de la fila 2 (operación equivocada)', (x) => imp(x, 2)], ['D3', 'Importe de la fila 3 (números escritos a mano)', (x) => imp(x, 3)], ['D5', 'Importe de la fila 5 (faltaba el =)', (x) => imp(x, 5)], ['D8', 'Total general (sumaba sólo dos celdas)', (x) => [2, 3, 4, 5, 6].reduce((s, f) => s + imp(x, f), 0)], ['B9', 'Precio promedio (usaba la función equivocada)', (x) => [2, 3, 4, 5, 6].reduce((s, f) => s + vnum(x, 'B' + f), 0) / 5]];
      return casos.map(([ref, txt, fn]) => { const r = revisar(h, hp, [{ ref, calc: fn }]); return crit(txt, 2, r.din ? 1 : 0); });
    }
  });

  // P08 — Correo: envío masivo con CCO, CC, asunto y enlace de Drive
  const NOMBRES_MAIL = ['lucia.pereira', 'mgonzalez', 'sofia.rod', 'jperez78', 'valentina.s', 'nico.fernandez', 'carolina.m', 'diegosilva', 'andrea.lopez', 'federico.b'];
  const DOMINIOS = ['correo.com', 'mail.com.uy', 'email.net'];
  PRACTICAS.push({
    id: 'P08', grupo: 'herramientas', titulo: 'Correo a varios huéspedes', minutos: 7,
    generar(r) {
      const n = r.entero(4, 6);
      const huesp = r.tomar(NOMBRES_MAIL, n).map(x => x + '@' + r.elegir(DOMINIOS));
      const yo = 'recepcion@hoteldellitoral.com.uy', ger = r.elegir(['gerencia@hoteldellitoral.com.uy', 'direccion@hoteldellitoral.com.uy']);
      const folleto = r.elegir(['Folleto Temporada 2027.pdf', 'Promo Semana de Turismo.pdf']), tam = r.entero(28, 45);
      return { herramienta: 'correo', consigna: `<p>Desde el correo de recepción, mandá la promoción de la temporada a estos huéspedes:</p><p class="lista-dir">${huesp.map(esc).join('<br>')}</p><ul><li>Ningún huésped debe ver las direcciones de los demás.</li><li>Mandale una <b>copia visible</b> a <b>${esc(ger)}</b>.</li><li>Escribí un <b>asunto</b> claro y un mensaje breve.</li><li>Incluí el archivo <b>${esc(folleto)}</b> (pesa ${tam} MB; está en tu computadora y también en tu Drive) de la forma adecuada.</li></ul><p class="peq">Se corrige el último correo que envíes.</p>`,
        datos: { yo, huesp, ger, folleto, archivosPC: [{ nombre: folleto, tam }, { nombre: 'Logo del hotel.png', tam: 0.4 }], archivosDrive: [{ nombre: folleto, tam }, { nombre: 'Tarifas 2027.xlsx', tam: 0.2 }],
          recibidos: [{ id: 'm1', de: 'proveedor@lavanderiasol.com', deNombre: 'Lavandería Sol', asunto: 'Factura de noviembre', cuerpo: 'Adjuntamos la factura del mes. Saludos.', hora: '9:12' }, { id: 'm2', de: ger, deNombre: 'Gerencia', asunto: 'Promoción de temporada', cuerpo: 'Por favor, enviá hoy la promoción a los huéspedes de la lista, con copia a mí.', hora: '8:30' }] } };
    },
    evaluar(D, E) {
      const m = (E.enviados || [])[(E.enviados || []).length - 1];
      if (!m) return [crit('No enviaste el correo', 10, 0)];
      const H = D.huesp.map(x => x.toLowerCase());
      const enCco = H.filter(x => m.cco.includes(x)).length / H.length;
      const visibles = H.some(x => m.para.includes(x) || m.cc.includes(x));
      const ger = D.ger.toLowerCase();
      return [crit('Todos los huéspedes en CCO', 3, enCco), crit('Ningún huésped en Para ni en CC', 2, visibles ? 0 : 1), crit('Copia visible (CC) a ' + D.ger, 1.5, m.cc.includes(ger) ? 1 : (m.para.includes(ger) ? 0.5 : 0)),
        crit('Asunto claro (no vacío)', 1.5, (m.asunto || '').length >= 8 ? 1 : 0), crit('El folleto va como enlace de Drive', 1.5, m.enlacesDrive.some(a => a.nombre === D.folleto) ? 1 : 0), crit('El mensaje tiene texto', 0.5, (m.cuerpo || '').trim().length >= 15 ? 1 : 0)];
    }
  });

  // P09 — Correo: filtro con etiqueta
  PRACTICAS.push({
    id: 'P09', grupo: 'herramientas', activa: false, // filtros: sólo se dio en Alojamiento
    titulo: 'Filtro para organizar el correo', minutos: 7,
    generar(r) {
      const otas = r.mezclar([{ n: 'ReservasYa', d: 'reservasya.com' }, { n: 'ViajaFácil', d: 'viajafacil.com' }]);
      const obj = otas[0], otra = otas[1], etiq = r.elegir([obj.n, 'OTA ' + obj.n, 'Reservas por plataforma']);
      const L = [];
      const add = (de, deNombre, asunto, cuerpo, esObj) => L.push({ id: 'm' + (L.length + 1), de, deNombre, asunto, cuerpo, hora: (8 + L.length) + ':' + String(r.entero(0, 59)).padStart(2, '0'), esObj });
      add('confirmaciones@' + obj.d, obj.n, 'Nueva reserva #' + r.entero(10000, 99999), 'Tenés una nueva reserva para 2 adultos, 3 noches.', true);
      add('proveedor@panaderiaelsol.com', 'Panadería El Sol', 'Pedido de mañana', 'Confirmamos el pedido de medialunas para el desayuno.', false);
      add('confirmaciones@' + otra.d, otra.n, 'Nueva reserva #' + r.entero(10000, 99999), 'Reserva confirmada para 1 adulto, 2 noches.', false);
      add('no-responder@' + obj.d, obj.n + ' Pagos', 'Liquidación mensual', 'Ya está disponible la liquidación de comisiones del mes.', true);
      add('martina.huesped@correo.com', 'Martina', 'Consulta por mi reserva', 'Hola, reservé por ' + obj.n + ' y quería saber si tienen cochera.', false);
      add('confirmaciones@' + obj.d, obj.n, 'Cancelación de reserva #' + r.entero(10000, 99999), 'El huésped canceló su reserva sin cargo.', true);
      add('boletin@turismo-novedades.com', 'Novedades de Turismo', 'Ferias del mes', 'Te contamos las ferias de turismo de este mes.', false);
      add('confirmaciones@' + obj.d, obj.n, 'Modificación de reserva #' + r.entero(10000, 99999), 'Cambio de fechas: llega un día después.', true);
      add('mantenimiento@hoteldellitoral.com.uy', 'Mantenimiento', 'Aire acondicionado hab. 204', 'Ya quedó reparado.', false);
      return { herramienta: 'correo', consigna: `<p>Todos los días llegan muchos mensajes de la plataforma <b>${esc(obj.n)}</b> (direcciones que terminan en <b>@${esc(obj.d)}</b>). Creá un <b>filtro</b> para que todos sus mensajes, los que ya llegaron y los que lleguen:</p><ul><li>reciban la etiqueta <b>${esc(etiq)}</b>, y</li><li>salgan de Recibidos (se archiven, <b>sin</b> eliminarlos).</li></ul><p>Los demás mensajes tienen que quedar como están.</p><p class="peq">El filtro se crea desde <b>☰ Opciones de búsqueda</b>, arriba.</p>`,
        datos: { yo: 'recepcion@hoteldellitoral.com.uy', recibidos: L.map(({ esObj, ...m }) => m), objetivo: L.filter(m => m.esObj).map(m => m.id), etiqueta: etiq } };
    },
    evaluar(D, E) {
      const C = E.correos || {}, obj = new Set(D.objetivo), norm = (s) => String(s || '').trim().toLowerCase();
      const conEt = (id) => C[id] && C[id].etiquetas.some(e => norm(e) === norm(D.etiqueta));
      const nObj = D.objetivo.length;
      const etiq = D.objetivo.filter(conEt).length / nObj;
      const arch = D.objetivo.filter(id => C[id] && C[id].archivado && !C[id].eliminado).length / nObj;
      const otros = D.recibidos.filter(m => !obj.has(m.id)).every(m => { const s = C[m.id]; return !s || (!s.archivado && !s.eliminado && s.etiquetas.length === 0); });
      const filtrosOk = (E.filtros || []).filter(f => { const set = D.recibidos.filter(m => S.coincideFiltro(f, m)).map(m => m.id); return set.length === nObj && set.every(id => obj.has(id)); });
      const futuro = filtrosOk.some(f => f.acciones.archivar && !f.acciones.eliminar && norm(f.acciones.etiqueta) === norm(D.etiqueta));
      return [crit('Creaste un filtro que encuentra exactamente esos mensajes', 2, filtrosOk.length ? 1 : 0), crit('Los mensajes tienen la etiqueta pedida', 3, etiq), crit('Los mensajes salieron de Recibidos (archivados)', 2, arch), crit('Los demás mensajes quedaron como estaban', 2, otros && (etiq > 0 || arch > 0) ? 1 : 0), crit('El filtro etiqueta y archiva los mensajes que lleguen después', 1, futuro ? 1 : 0)];
    }
  });

  // P10 — Drive: carpetas, mover y compartir
  PRACTICAS.push({
    id: 'P10', grupo: 'herramientas', titulo: 'Organizar y compartir en Drive', minutos: 8,
    generar(r) {
      const fotos = r.tomar(['Habitación doble.jpg', 'Piscina.jpg', 'Lobby.jpg', 'Desayuno.jpg', 'Vista al río.jpg', 'Suite.jpg'], 4);
      const tarifas = ['Tarifas temporada alta.xlsx', 'Tarifas temporada baja.xlsx'];
      const otros = ['Reglamento interno.pdf', 'Menú del restaurante.docx'];
      const arch = r.mezclar(fotos.map(n => ({ nombre: n, tipo: 'jpg' })).concat(tarifas.map(n => ({ nombre: n, tipo: 'xlsx' })), otros.map(n => ({ nombre: n, tipo: n.endsWith('pdf') ? 'pdf' : 'docx' })))).map((a, i) => ({ id: 'f' + (i + 1), ...a }));
      const cFotos = r.elegir(['Fotos promocionales', 'Fotos del hotel']), cTar = r.elegir(['Tarifas 2027', 'Tarifas vigentes']);
      const quien = r.elegir([{ mail: 'ventas@rumbosur.com.uy', rol: 'lector', por: 'sólo tiene que poder verlas, no cambiarlas' }, { mail: 'contaduria@hoteldellitoral.com.uy', rol: 'editor', por: 'tiene que poder actualizarlas' }]);
      return { herramienta: 'drive', consigna: `<p>Tu unidad de Drive está desordenada. Organizala así:</p><ol><li>Creá la carpeta <b>${esc(cFotos)}</b> y mové ahí <b>todas las fotos</b> (.jpg).</li><li>Creá la carpeta <b>${esc(cTar)}</b> y mové ahí las <b>dos planillas de tarifas</b>.</li><li>Los demás archivos quedan en Mi unidad.</li><li>Compartí la carpeta <b>${esc(cTar)}</b> con <b>${esc(quien.mail)}</b>, que ${quien.por}. La carpeta no tiene que quedar abierta a cualquiera con el enlace.</li></ol>`,
        datos: { yo: 'recepcion@hoteldellitoral.com.uy', archivos: arch, cFotos, cTar, quien, fotos, tarifas } };
    },
    evaluar(D, E) {
      const I = E.items || D.archivos.map(a => ({ ...a, padre: 'raiz' })), norm = (s) => String(s || '').trim().toLowerCase();
      const carp = (n) => I.find(i => i.tipo === 'carpeta' && norm(i.nombre) === norm(n));
      const cF = carp(D.cFotos), cT = carp(D.cTar);
      const dentro = (nombres, c) => c ? nombres.filter(n => { const it = I.find(i => i.nombre === n); return it && it.padre === c.id; }).length / nombres.length : 0;
      const otrosBien = I.filter(i => i.tipo !== 'carpeta' && !D.fotos.includes(i.nombre) && !D.tarifas.includes(i.nombre)).every(i => i.padre === 'raiz');
      const sh = cT ? ((E.compartidos || {})[cT.id] || []) : [];
      const p = sh.find(x => norm(x.email) === norm(D.quien.mail));
      const restr = cT && (E.acceso || {})[cT.id] !== 'enlace' && sh.every(x => norm(x.email) === norm(D.quien.mail));
      return [crit('Carpeta "' + D.cFotos + '" creada', 1, cF ? 1 : 0), crit('Carpeta "' + D.cTar + '" creada', 1, cT ? 1 : 0), crit('Fotos dentro de su carpeta', 2, dentro(D.fotos, cF)), crit('Planillas de tarifas dentro de su carpeta', 1.5, dentro(D.tarifas, cT)), crit('Los demás archivos quedaron en Mi unidad', 0.5, otrosBien && (cF || cT) ? 1 : 0),
        crit('Carpeta de tarifas compartida con ' + D.quien.mail, 1.5, p ? 1 : 0), crit('Permiso adecuado (' + (D.quien.rol === 'lector' ? 'Lector' : 'Editor') + ')', 1.5, p && p.rol === D.quien.rol ? 1 : 0), crit('Acceso restringido (no público, sin otras personas)', 1, restr && p ? 1 : 0)];
    }
  });

  // P11 — Documentos: estilos de título e índice
  const MANUALES = [
    { nombre: 'Manual de recepción', parrafos: [['Manual de recepción', 0], ['Este manual resume las tareas diarias del personal de recepción.', 0], ['1. Llegada del huésped', 1], ['1.1 Registro (check-in)', 2], ['Solicitar documento, completar la ficha y entregar la llave.', 0], ['1.2 Información al huésped', 2], ['Explicar horarios del desayuno, wifi y servicios.', 0], ['2. Durante la estadía', 1], ['Atender consultas y registrar pedidos en el sistema.', 0], ['2.1 Reclamos', 2], ['Escuchar, registrar y derivar al área correspondiente.', 0], ['3. Salida del huésped', 1], ['3.1 Cierre de cuenta (check-out)', 2], ['Revisar consumos, cobrar y entregar factura.', 0]] },
    { nombre: 'Guía del pasajero', parrafos: [['Guía del pasajero', 0], ['Información útil para quienes viajan con nuestra agencia.', 0], ['1. Antes de viajar', 1], ['1.1 Documentación', 2], ['Llevar cédula o pasaporte vigente.', 0], ['1.2 Equipaje', 2], ['Una valija de hasta 23 kg y un bolso de mano.', 0], ['2. Durante el viaje', 1], ['El coordinador acompaña al grupo en todo el recorrido.', 0], ['2.1 Excursiones opcionales', 2], ['Se reservan con un día de anticipación.', 0], ['3. Al regresar', 1], ['3.1 Encuesta de satisfacción', 2], ['Te enviaremos un formulario por correo.', 0]] }
  ];
  PRACTICAS.push({
    id: 'P11', grupo: 'herramientas', activa: false, // estilos e índice: sólo figura en Emp. Turísticas
    titulo: 'Estilos de título e índice automático', minutos: 7,
    generar(r) {
      const m = r.elegir(MANUALES);
      return { herramienta: 'docs', consigna: `<p>En el documento <b>${esc(m.nombre)}</b>:</p><ol><li>Aplicá el estilo <b>Título 1</b> a las secciones principales (las que tienen un solo número: 1., 2., 3.).</li><li>Aplicá el estilo <b>Título 2</b> a las subsecciones (1.1, 1.2…).</li><li>Los párrafos de texto quedan en <b>Texto normal</b>.</li><li>Insertá un <b>índice automático</b> justo debajo del nombre del documento y verificá que muestre todos los títulos.</li></ol><p class="peq">Hacé clic en un párrafo y elegí el estilo en la lista. El índice se inserta debajo del párrafo donde está el cursor.</p>`,
        datos: { nombre: m.nombre, parrafos: m.parrafos.map(([texto, nivel]) => ({ texto, nivel })) } };
    },
    evaluar(D, E) {
      const est = E.estilos || D.parrafos.map(() => 'normal');
      const idx = (n) => D.parrafos.map((p, i) => p.nivel === n ? i : -1).filter(i => i >= 0);
      const h1 = idx(1), h2 = idx(2), cuerpo = D.parrafos.map((p, i) => (p.nivel === 0 && i > 0) ? i : -1).filter(i => i >= 0);
      const esperado = S.entradasIndice(D, { estilos: est });
      const actualizado = E.indice && E.indice.entradas.length === esperado.length && esperado.length > 0 && esperado.every((x, i) => E.indice.entradas[i].texto === x.texto && E.indice.entradas[i].nivel === x.nivel);
      return [crit('Secciones principales con Título 1', 3, h1.filter(i => est[i] === 'h1').length / h1.length), crit('Subsecciones con Título 2', 3, h2.filter(i => est[i] === 'h2').length / h2.length), crit('Los párrafos de texto quedaron en Texto normal', 1, cuerpo.every(i => est[i] === 'normal') && est.some(x => x === 'h1' || x === 'h2') ? 1 : 0),
        crit('Insertaste un índice debajo del nombre del documento', 1, E.indice && E.indice.despuesDe === 0 ? 1 : 0), crit('El índice está actualizado con todos los títulos', 2, actualizado && h1.every(i => est[i] === 'h1') && h2.every(i => est[i] === 'h2') ? 1 : (actualizado ? 0.5 : 0))];
    }
  });

  // P12 — Mapas: medir distancia y área
  PRACTICAS.push({
    id: 'P12', grupo: 'herramientas', activa: false, // Google Maps: no se dio en 2026
    titulo: 'Medir distancias y áreas en un mapa', minutos: 8,
    generar(r) {
      const W = 680, H = 440, paso = 64, x0 = 110, y0 = 40, escala = r.elegir([3.2, 3.6, 4]);
      const calles = [];
      for (let x = x0; x < W; x += paso) calles.push([x, 0, x, H]);
      for (let y = y0; y < H; y += paso) calles.push([60, y, W, y]);
      calles.push([60, H - 10, W, 30]); // avenida en diagonal
      const nodos = []; for (let i = 0; x0 + i * paso < W - 20; i++) for (let j = 0; y0 + j * paso < H - 20; j++) nodos.push([x0 + i * paso, y0 + j * paso, i, j]);
      // parque: manzanas entre columnas pi..pi+2 y filas pj..pj+1, con una esquina recortada
      const pi = r.entero(3, 5), pj = r.entero(2, 3);
      const X = (i) => x0 + i * paso, Y = (j) => y0 + j * paso, m = 8;
      const parque = { nombre: r.elegir(['Parque Costanero', 'Parque Municipal', 'Parque de los Pájaros']), pts: [[X(pi) + m, Y(pj) + m], [X(pi + 2) - m, Y(pj) + m], [X(pi + 2) - m, Y(pj + 1) - m], [X(pi + 1) + m, Y(pj + 2) - m], [X(pi) + m, Y(pj + 2) - m]] };
      parque.etq = [X(pi) + 14, Y(pj) + 34];
      const libres = r.mezclar(nodos.filter(n => !(n[2] >= pi && n[2] <= pi + 2 && n[3] >= pj && n[3] <= pj + 2)));
      const nombres = [['hotel', 'Hotel Del Litoral', 'Alojamiento'], ['terminal', 'Terminal de ómnibus', 'Transporte'], ['plaza', 'Plaza principal', 'Espacio público'], ['museo', 'Museo Regional', 'Cultura'], ['termas', 'Complejo termal', 'Turismo de salud'], ['turismo', 'Oficina de Turismo', 'Información turística'], ['estadio', 'Estadio municipal', 'Deportes y espectáculos']];
      const lugares = [];
      for (let k = 0, q = 0; k < nombres.length && q < libres.length; q++) { const n = libres[q]; if (lugares.some(l => Math.hypot(l.x - n[0], l.y - n[1]) < paso * 1.5)) continue; lugares.push({ id: nombres[k][0], nombre: nombres[k][1], desc: nombres[k][2], x: n[0], y: n[1] }); k++; }
      const ruta = ['hotel'].concat(r.tomar(lugares.filter(l => l.id !== 'hotel').map(l => l.id), 2));
      const nom = (id) => lugares.find(l => l.id === id).nombre;
      return { herramienta: 'mapa', consigna: `<p>Un grupo de turistas sale caminando del <b>Hotel Del Litoral</b>. Con la herramienta <b>📏 Medir distancia</b>:</p><ol><li>Medí el recorrido <b>${esc(nom(ruta[0]))} → ${esc(nom(ruta[1]))} → ${esc(nom(ruta[2]))}</b>, en línea recta entre cada punto. Escribí la distancia total en <b>kilómetros</b>.</li><li>Medí el <b>área</b> del <b>${esc(parque.nombre)}</b> (la zona verde), marcando sus esquinas y cerrando la figura. Escribí el área en <b>hectáreas</b>.</li></ol><p class="peq">Los puntos se ajustan solos cuando hacés clic cerca de un lugar o de una esquina del parque.</p>`,
        datos: { ciudad: 'Villa del Río', ancho: W, alto: H, escala, calles, rio: `M0,0 L58,0 C48,120 70,260 46,${H} L0,${H} Z`, lugares, parque, ruta }, conRespuestas: [{ k: 'distancia', etiqueta: 'Distancia total del recorrido', unidad: 'km' }, { k: 'area', etiqueta: 'Área del parque', unidad: 'ha' }] };
    },
    evaluar(D, E) {
      const L = (id) => D.lugares.find(l => l.id === id);
      let d = 0; for (let i = 1; i < D.ruta.length; i++) d += S.distPx([L(D.ruta[i - 1]).x, L(D.ruta[i - 1]).y], [L(D.ruta[i]).x, L(D.ruta[i]).y]);
      const km = d * D.escala / 1000, ha = S.areaPx(D.parque.pts) * D.escala * D.escala / 10000;
      const leer = (s) => { const n = parseFloat(String(s || '').replace(/[^\d,.-]/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
      const nota = (v, real) => v === null ? 0 : (Math.abs(v - real) / real <= 0.03 ? 1 : (Math.abs(v - real) / real <= 0.10 ? 0.5 : 0));
      const resp = E.respuestas || {};
      return [crit('Distancia del recorrido (km)', 5, nota(leer(resp.distancia), km)), crit('Área del parque (ha)', 5, nota(leer(resp.area), ha))];
    }
  });

  // P13 — Consumo del bar (ejercicio tipo dado en clase)
  PRACTICAS.push({
    id: 'P13', grupo: 'planilla', titulo: 'Consumo del bar', minutos: 8,
    generar(r) {
      const t = { A1: 'Producto', B1: 'Precio (USD)', C1: 'Cantidad', D1: 'Subtotal', A9: 'Total a cobrar', A10: 'Promedio por producto', A11: 'Unidades vendidas' }, vars = [];
      r.tomar(['Cerveza', 'Refresco', 'Agua mineral', 'Café', 'Tostado', 'Papas fritas', 'Jugo natural', 'Cóctel de la casa'], 6).forEach((p, i) => { const f = i + 2; t['A' + f] = p; t['B' + f] = r.elegir([2, 3, 3.5, 4, 5, 6, 7.5, 9]); t['C' + f] = r.entero(1, 8); vars.push('B' + f, 'C' + f); });
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>Al cerrar la cuenta de una habitación hay que liquidar lo que consumió en el bar. Calculá:</p><ul><li>En <b>D2:D7</b>, el subtotal de cada producto (precio × cantidad).</li><li>En <b>B9</b>, el total a cobrar (suma de los subtotales).</li><li>En <b>B10</b>, el promedio de los subtotales.</li><li>En <b>B11</b>, la cantidad total de unidades vendidas.</li></ul>`),
        datos: { nombre: 'Consumo bar', cols: 6, filas: 13, celdas: celdasDe(t), bloqueadas: Object.keys(t), variables: vars, anchos: { A: 160, B: 100, C: 80, D: 90 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D);
      const sub = (x, f) => vnum(x, 'B' + f) * vnum(x, 'C' + f), F = [2, 3, 4, 5, 6, 7];
      const rS = revisar(h, hp, F.map(f => ({ ref: 'D' + f, calc: (x) => sub(x, f) })));
      const rT = revisar(h, hp, [{ ref: 'B9', calc: (x) => F.reduce((a, f) => a + sub(x, f), 0) }]);
      const rP = revisar(h, hp, [{ ref: 'B10', calc: (x) => F.reduce((a, f) => a + sub(x, f), 0) / 6 }]);
      const rU = revisar(h, hp, [{ ref: 'B11', calc: (x) => F.reduce((a, f) => a + vnum(x, 'C' + f), 0) }]);
      return [crit('Subtotales correctos (D2:D7)', 2, rS.ok), crit('Los subtotales usan referencias', 2, rS.din), crit('Total a cobrar correcto (B9)', 1.5, rT.ok), crit('El total se actualiza si cambian los datos', 1, rT.din),
        crit('Promedio correcto (B10)', 1, rP.ok), crit('El promedio se actualiza', 0.75, rP.din), crit('Unidades vendidas correctas (B11)', 1, rU.ok), crit('Las unidades se actualizan', 0.75, rU.din)];
    }
  });

  // P14 — Presupuesto de una excursión: + - * / con referencias
  PRACTICAS.push({
    id: 'P14', grupo: 'planilla', titulo: 'Presupuesto de una excursión', minutos: 7,
    generar(r) {
      const t = { A1: 'Presupuesto: ' + r.elegir(['Excursión a las termas', 'Paseo por la represa', 'City tour nocturno', 'Visita a bodegas']), A2: 'Precio por persona (USD)', B2: r.entero(6, 30) * 5, A3: 'Cantidad de personas', B3: r.entero(8, 40), A4: 'Traslado en ómnibus (USD)', B4: r.entero(10, 40) * 10, A5: 'Seña pagada (USD)', B5: r.entero(5, 30) * 20, A7: 'Total del viaje', A8: 'Saldo a pagar', A9: 'Costo final por persona' };
      return { herramienta: 'planilla', consigna: consignaPlanilla(`<p>Armá el presupuesto de la excursión con fórmulas que usen las celdas de arriba:</p><ul><li>En <b>B7</b>, el total del viaje: precio por persona × cantidad de personas, más el traslado.</li><li>En <b>B8</b>, el saldo a pagar: el total menos la seña.</li><li>En <b>B9</b>, el costo final por persona: el total dividido la cantidad de personas.</li></ul>`),
        datos: { nombre: 'Presupuesto excursión', cols: 5, filas: 11, celdas: celdasDe(t), bloqueadas: Object.keys(t), variables: ['B2', 'B3', 'B4', 'B5'], anchos: { A: 210, B: 100 } } };
    },
    evaluar(D, E) {
      const h = hojaDe(D, E), hp = perturbar(h, D);
      const tot = (x) => vnum(x, 'B2') * vnum(x, 'B3') + vnum(x, 'B4');
      return [['B7', 'Total del viaje (B7)', tot], ['B8', 'Saldo a pagar (B8)', (x) => tot(x) - vnum(x, 'B5')], ['B9', 'Costo por persona (B9)', (x) => tot(x) / vnum(x, 'B3')]].flatMap(([ref, txt, fn]) => {
        const r = revisar(h, hp, [{ ref, calc: fn }]); return [crit(txt + ': resultado correcto', 2, r.ok), crit(txt + ': fórmula con referencias', 4 / 3, r.din)];
      });
    }
  });

  // P15 — Correo a un proveedor: partes del mensaje y adjunto
  PRACTICAS.push({
    id: 'P15', grupo: 'herramientas', titulo: 'Correo a un proveedor', minutos: 6,
    generar(r) {
      const prov = r.elegir([{ mail: 'ventas@lavanderiasol.com.uy', nom: 'la lavandería Sol', que: 'el retiro de ropa blanca del jueves' }, { mail: 'pedidos@panaderiaelsol.com', nom: 'la panadería El Sol', que: 'el pedido de pan y medialunas para el desayuno' }, { mail: 'comercial@transporteslitoral.com', nom: 'Transportes Litoral', que: 'el traslado de un grupo desde la terminal' }]);
      const cc = r.elegir(['compras@hoteldellitoral.com.uy', 'administracion@hoteldellitoral.com.uy']);
      const arch = r.elegir(['Pedido semana 49.xlsx', 'Detalle del pedido.pdf']);
      return { herramienta: 'correo', consigna: `<p>Escribile un correo a <b>${esc(prov.nom)}</b> (<b>${esc(prov.mail)}</b>) para confirmar ${esc(prov.que)}.</p><ul><li>El destinatario principal es el proveedor.</li><li>Mandá una <b>copia visible</b> a <b>${esc(cc)}</b>.</li><li>Escribí un <b>asunto</b> claro y un mensaje breve.</li><li><b>Adjuntá</b> el archivo <b>${esc(arch)}</b>, que está en tu computadora.</li></ul><p class="peq">Se corrige el último correo que envíes.</p>`,
        datos: { yo: 'recepcion@hoteldellitoral.com.uy', prov: prov.mail, cc, arch, archivosPC: [{ nombre: arch, tam: 0.1 }, { nombre: 'Logo del hotel.png', tam: 0.4 }, { nombre: 'Tarifas 2027.xlsx', tam: 0.2 }], archivosDrive: [{ nombre: 'Tarifas 2027.xlsx', tam: 0.2 }],
          recibidos: [{ id: 'm1', de: prov.mail, deNombre: prov.nom.replace(/^la /, ''), asunto: 'Consulta', cuerpo: 'Quedamos a la espera de la confirmación por correo.', hora: '8:40' }] } };
    },
    evaluar(D, E) {
      const m = (E.enviados || [])[(E.enviados || []).length - 1];
      if (!m) return [crit('No enviaste el correo', 10, 0)];
      const p = D.prov.toLowerCase(), c = D.cc.toLowerCase();
      return [crit('El proveedor es el destinatario principal (Para)', 2.5, m.para.includes(p) ? (m.para.length === 1 ? 1 : 0.5) : 0), crit('Copia visible (CC) a ' + D.cc, 2, m.cc.includes(c) ? 1 : 0),
        crit('Asunto claro (no vacío)', 2, (m.asunto || '').length >= 8 ? 1 : 0), crit('Adjuntaste el archivo pedido', 2.5, m.adjuntos.some(a => a.nombre === D.arch) || m.enlacesDrive.some(a => a.nombre === D.arch) ? 1 : 0), crit('El mensaje tiene texto', 1, (m.cuerpo || '').trim().length >= 15 ? 1 : 0)];
    }
  });

  G.Banco = { TEORIA, PRACTICAS, hojaDe };
})(typeof window !== 'undefined' ? window : globalThis);
