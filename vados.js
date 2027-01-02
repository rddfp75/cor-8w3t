'use strict';
/* Vados del mes: lee el informe en PDF, se revisa, rellena el Excel y prepara el correo de cada sección.
   Todo pasa dentro del aparato: ni el informe ni el Excel se mandan a ningún sitio. */
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
/* id, hoja: bloque del Excel, sec: a quién se manda, n: nombre, cod: código, x: fila del Excel, p: título o código en el informe */
const FILAS = [
  ['mat_e', 'MATADERO', 'matadero', 'ENTRADA MATADERO (PASILLO)', 'LVB 125', /^entrada matadero/, /hacia matadero/],
  ['mat_s', 'MATADERO', 'matadero', 'SALIDA MATADERO (PASILLO)', 'LVB 125', /^salida matadero/, /hacia pasillo.*matadero/],
  ['taller', 'MATADERO', 'matadero', 'TALLER MTO', 'LAV 507', /^taller/, /taller/],
  ['tri_e', 'MATADERO', 'matadero', 'TRIPERIA (ENTRADA A PRODUCCIÓN)', 'S/M', /^triperia.*entrada/, /entrada triperia|triperia.*entrada/],
  ['tri_s', 'MATADERO', 'matadero', 'TRIPERIA (SALIDA PRODUCCIÓN)', 'LAV 500', /^triperia.*sal/, /salida triperia|triperia.*salida/],
  ['zs_s', 'MATADERO', 'matadero', 'ZONA SUCIA (SALIDA PRODUCCIÓN)', 'LAV 505', /^zona sucia.*sal/, /vado salida.*zona sucia/],
  ['zs_e', 'MATADERO', 'matadero', 'ZONA SUCIA (ENTRADA A PRODUCCIÓN)', 'LAV 508', /^zona sucia.*entrada/, /vado entrada.*zona sucia/],
  ['zl_s', 'MATADERO', 'matadero', 'ZONA LIMPIA (SALIDA PRODUCCIÓN)', 'LAV 506', /^zona limpia.*sal/, /vado salida.*zona limpia/],
  ['zl_e', 'MATADERO', 'matadero', 'ZONA LIMPIA (ENTRADA A PRODUCCIÓN)', 'S/M', /^zona limpia.*entrada/, /vado entrada.*zona limpia/],
  ['sub', 'MATADERO', 'matadero', 'SUBCONTRATA MTO', 'S/M', /^subcontrata/, /subcontrata/],
  ['cab_e', 'MATADERO', 'matadero', 'CABEZAS (ENTRADA A PRODUCCIÓN)', 'S/M', /^cabezas.*entrada/, /cabezas.*entrada|entrada cabezas/],
  ['cab_s', 'MATADERO', 'matadero', 'CABEZAS (SALIDA DE PRODUCCIÓN)', 'LAV 502', /^cabezas.*sal/, /cabezas.*salida|salida cabezas/],
  ['lab', 'MATADERO', 'matadero', 'LABORATORIO', 'S/M', /^laboratorio/, /laboratorio|triquina/],
  ['pg1', 'MATADERO', 'matadero', 'PROFILGATE 1 (HACIA ZONA LIMPIA)', '', /^profilgate.*limpia/, /profilgate.*limpia/],
  ['pg2', 'MATADERO', 'matadero', 'PROFILGATE 2 (HACIA ZONA SUCIA)', '', /^profilgate.*sucia/, /profilgate.*sucia/],
  ['emp', 'MATADERO', 'matadero', 'EMPAQUETADO MATADERO', 'LAV 509', /^empaquetado/, /empaquetado/],
  ['cuadras', 'MATADERO', 'matadero', 'CUADRAS', 'S/M', /^cuadras/, /cuadras/],
  ['adobos', 'OTROS', '', 'ENTRADA ADOBOS', 'LAV 201', /adobos/, /adobos/],
  ['japon', 'OTROS', 'japon', 'ENTRADA JAPÓN', 'LAV 200', /japon/, /japon/],
  ['des_si', 'DESPIECE', 'despiece', 'SALIDA DE DESPIECE (IZQUIERDA)', 'LAV 102', /^salida.*izq/, /salida despiece.*izq/],
  ['des_sd', 'DESPIECE', 'despiece', 'SALIDA DE DESPIECE (DERECHA)', 'LAV 103', /^salida.*(der|dcha)/, /salida despiece.*(der|dcha)/],
  ['des_ei', 'DESPIECE', 'despiece', 'ENTRADA A DESPIECE (IZQUIERDA)', 'LVB 129', /^entrada.*izq/, /entrada despiece.*izq/],
  ['des_ed', 'DESPIECE', 'despiece', 'ENTRADA A DESPIECE (DERECHA)', 'LVB 130', /^entrada.*(der|dcha)/, /entrada despiece.*(der|dcha)/],
  ['des_ep', 'DESPIECE', 'despiece', 'ENTRADA DESPIECE (PASILLO)', 'LVB 126', /^entrada.*pasillo/, /hacia despiece/],
  ['des_sp', 'DESPIECE', 'despiece', 'SALIDA DESPIECE (PASILLO)', 'LVB 126', /^salida.*pasillo/, /hacia pasillo.*despiece/],
  ['cs3_1', 'CS3', 'cs3', 'EXPEDICIONES', 'LAV 600', /^expediciones/, 'LAV600'],
  ['cs3_2', 'CS3', 'cs3', 'SALIDA OFICINA', 'LAV 601', /oficina/, 'LAV601'],
  ['cs3_3', 'CS3', 'cs3', 'ENTRADA A CAMARA', 'LAV 602', /camara/, 'LAV602']
].map((f) => ({ id: f[0], hoja: f[1], sec: f[2], n: f[3], cod: f[4], x: f[5], p: f[6] }));
const SECC = [['matadero', 'Matadero'], ['despiece', 'Despiece'], ['cs3', 'CS3'], ['japon', 'Japón']];
const FUERA = ['adobos']; /* no se usa: no se pregunta */
const NOINFORME = ['cuadras']; /* nunca viene en el informe */
const mesBien = (m) => m ? m[0] + m.slice(1).toLowerCase() : '';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- leer el informe ---------- */
async function leerInforme(buf) {
  const P = await import('./pdf-lector.js');
  P.GlobalWorkerOptions.workerSrc = new URL('pdf-motor.js', location.href).href;
  const doc = await P.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  const vados = []; let todo = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n), H = pg.view[3], tc = await pg.getTextContent(), L = [];
    tc.items.filter((i) => i.str.trim()).map((i) => ({ x: i.transform[4], y: H - i.transform[5], w: i.width, t: i.str }))
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .forEach((i) => { const l = L.find((k) => Math.abs(k.y - i.y) < 3); if (l) l.i.push(i); else L.push({ y: i.y, i: [i] }); });
    const une = (is) => { let t = '', fin = null; is.slice().sort((a, b) => a.x - b.x).forEach((i) => { if (fin !== null && i.x - fin > 1.5 && !/\s$/.test(t) && !/^\s/.test(i.t)) t += ' '; t += i.t; fin = i.x + i.w; }); return t.replace(/\s+/g, ' ').trim(); };
    L.sort((a, b) => a.y - b.y).forEach((l) => { l.t = une(l.i); });
    todo += L.map((l) => l.t).join('\n') + '\n';
    const cods = L.filter((l) => /^C[óo]digo\s*:/i.test(l.t));
    if (!cods.length) continue;
    let cv = null;
    try {
      const vp = pg.getViewport({ scale: 1 }); cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      await pg.render({ canvas: cv, canvasContext: cv.getContext('2d', { willReadFrequently: true }), viewport: vp }).promise;
    } catch (e) { cv = null; }
    let tope = 0;
    cods.forEach((c, k) => {
      const sig = cods[k + 1] ? cods[k + 1].y : Infinity;
      const titulo = L.filter((l) => l.y > tope && l.y < c.y - 5 && l.y > c.y - 115 && !/^\d+\.\s/.test(l.t)).map((l) => une(l.i.filter((i) => i.x < 260))).join(' ').trim();
      const cod = (c.t.match(/^C[óo]digo\s*:\s*(.*?)\s*Sist/i) || [])[1] || '';
      const o = L.find((l) => l.y > c.y && l.y < sig && /^Observaciones/i.test(l.t));
      const obs = []; let color = '';
      if (o) {
        const r = o.t.replace(/^Observaciones\s*:?\s*/i, ''); if (r) obs.push(r);
        let y = o.y;
        L.filter((l) => l.y > o.y && l.y < sig).forEach((l) => { if (l.y - y < 22 && l.y > y) { obs.push(l.t); y = l.y; } });
        tope = y;
        if (cv) color = semaforo(cv, o.y);
      }
      vados.push({ titulo, cod, obs: obs.join(' '), color });
    });
    pg.cleanup();
  }
  await doc.destroy();
  const f = plano(todo).match(/fecha de estudio\s*:?\s*([a-z]+)\s*(?:de\s*)?(\d{4})/);
  return { vados, mes: f ? MESES.find((m) => plano(m) === f[1]) || '' : '', anio: f ? +f[2] : 0 };
}
function semaforo(cv, y) {
  const a = cv.getContext('2d').getImageData(80, Math.round(y) + 4, 34, 34).data, q = { rojo: 0, amarillo: 0, verde: 0 };
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], g = a[i + 1], b = a[i + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) < 90) continue;
    if (g > r) q.verde++; else if (g > 110) q.amarillo++; else q.rojo++;
  }
  const m = Object.keys(q).sort((x, z) => q[z] - q[x])[0];
  return q[m] > 30 ? m : '';
}
function resto(obs) { return obs.replace(/concentraci[óo]n de producto dentro del rango adecuado de [a-zó]+\s*(\([^)]*\))?\s*\.?/gi, '').replace(/^[\s.]+|\s+$/g, ''); }
function corta(obs) {
  return (resto(obs) || obs).replace(/[,.]?\s*se revisar[áa] en pr[óo]ximas visitas/gi, '').replace(/,?\s*se recomienda su revisi[óo]n/gi, '').replace(/[,.]?\s*se puede (cebar|rearmar) en el momento/gi, '')
    .replace(/\s+([.,])/g, '$1').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').replace(/^[.,\s]+/, '').trim();
}
const filaNueva = () => ({ cod: '', obs: '', color: '', est: '', inc: '', sap: '', rev: false, visto: false });
function mesNuevo(inf) {
  const v = { mes: inf.mes || '', anio: inf.anio || anio(), manual: !inf.vados, leidos: inf.vados ? inf.vados.length : 0, r: {}, nuevos: [], faltan: [], xls: null, enviado: {} };
  FILAS.forEach((f) => { v.r[f.id] = filaNueva(); });
  (inf.vados || []).forEach((x) => {
    const c = x.cod.replace(/\s/g, '').toUpperCase(), t = plano(x.titulo);
    const f = FILAS.filter((k) => typeof k.p === 'string' ? k.p === c : k.p.test(t) && !(/cs3/.test(t)));
    if (f.length !== 1 || v.r[f[0].id].visto) { v.nuevos.push({ titulo: x.titulo, cod: x.cod, obs: x.obs }); return; }
    const r = v.r[f[0].id], mal = resto(x.obs) || !x.obs || x.color === 'rojo' || x.color === 'amarillo';
    Object.assign(r, { cod: x.cod, obs: x.obs, color: x.color, visto: true });
    if (FUERA.includes(f[0].id)) return;
    if (mal) { r.rev = true; r.inc = corta(x.obs); } else r.est = 'OK';
  });
  FILAS.forEach((f) => {
    if (FUERA.includes(f.id) || NOINFORME.includes(f.id)) return;
    if (v.manual) v.r[f.id].rev = true; else if (!v.r[f.id].visto) { v.faltan.push(f.id); v.r[f.id].rev = true; }
  });
  return v;
}
const quedan = (v, sec) => FILAS.filter((f) => (!sec || f.sec === sec) && v.r[f.id].rev && !v.r[f.id].est);
const malos = (v, sec) => FILAS.filter((f) => (!sec || f.sec === sec) && v.r[f.id].est === 'NO');
const medida = (t) => { t = String(t || '').trim(); return /^\d+$/.test(t) ? 'Aviso ' + t : t; };
const incompletos = (v, sec) => malos(v, sec).filter((f) => !v.r[f.id].sap.trim() || !v.r[f.id].inc.trim());
const estado = (r) => r.est === 'NO' ? 'NO OK' : r.est;

/* ---------- Excel: solo se tocan las casillas del mes, lo demás queda como estaba ---------- */
const a64 = (b) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const de64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const tg = (e, n) => [...e.getElementsByTagNameNS('*', n)];
const xml = (t) => { const d = new DOMParser().parseFromString(t, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('xml'); return d; };
async function abreHoja(u8, mes) {
  const zip = await JSZip.loadAsync(u8), lee = async (p) => xml(await zip.file(p).async('string'));
  const wb = await lee('xl/workbook.xml'), rel = await lee('xl/_rels/workbook.xml.rels');
  const hojas = tg(wb, 'sheet').map((s) => ({ n: s.getAttribute('name'), id: s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id') }));
  const h = hojas.find((s) => plano(s.n).trim() === plano(mes));
  if (!h) return { zip, hojas, hoja: null };
  let ruta = tg(rel, 'Relationship').find((r) => r.getAttribute('Id') === h.id).getAttribute('Target');
  ruta = ruta[0] === '/' ? ruta.slice(1) : 'xl/' + ruta;
  const txt = (e) => tg(e, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const ss = zip.file('xl/sharedStrings.xml') ? tg(await lee('xl/sharedStrings.xml'), 'si').map(txt) : [];
  const doc = await lee(ruta), val = {};
  tg(doc, 'c').forEach((c) => {
    const v = tg(c, 'v')[0], t = c.getAttribute('t');
    val[c.getAttribute('r')] = (t === 's' ? ss[+(v || {}).textContent] : t === 'inlineStr' ? txt(c) : v ? v.textContent : '') || '';
  });
  const filas = {}; let bloque = '';
  tg(doc, 'row').forEach((r) => {
    const n = +r.getAttribute('r'), a = plano(val['A' + n]).trim(), b = (val['B' + n] || '').trim().toUpperCase();
    if (['MATADERO', 'OTROS', 'DESPIECE', 'CS3'].includes(b)) { bloque = b; return; }
    if (!a) return;
    const f = FILAS.find((k) => k.hoja === bloque && !filas[k.id] && k.x.test(a)); if (f) filas[f.id] = n;
  });
  const escrito = Object.values(filas).some((n) => ['C', 'D', 'E'].some((c) => (val[c + n] || '').trim()));
  return { zip, hojas, hoja: h.n, ruta, doc, val, filas, escrito };
}
function ponCelda(doc, fila, col, t) {
  const ns = doc.documentElement.namespaceURI, row = tg(doc, 'row').find((r) => +r.getAttribute('r') === fila), ref = col + fila;
  let c = tg(row, 'c').find((x) => x.getAttribute('r') === ref);
  if (!c) { if (!t) return; c = doc.createElementNS(ns, 'c'); c.setAttribute('r', ref); row.insertBefore(c, tg(row, 'c').find((x) => x.getAttribute('r').replace(/\d/g, '') > col) || null); }
  while (c.firstChild) c.removeChild(c.firstChild);
  c.removeAttribute('t');
  if (!t) return;
  c.setAttribute('t', 'inlineStr');
  const is = doc.createElementNS(ns, 'is'), te = doc.createElementNS(ns, 't'); te.textContent = t; te.setAttribute('xml:space', 'preserve'); is.appendChild(te); c.appendChild(is);
}
async function rellenaExcel(v) {
  const h = await abreHoja(de64(v.xls.b), v.mes);
  if (!h.hoja) throw new Error('hoja');
  const ancho = (n, d) => { const c = tg(h.doc, 'col').find((k) => +k.getAttribute('min') <= n && +k.getAttribute('max') >= n); return c ? +c.getAttribute('width') : d; };
  FILAS.forEach((f) => {
    const n = h.filas[f.id], r = v.r[f.id]; if (!n || !r.est) return;
    const no = r.est === 'NO', d = no ? r.inc.trim() : '', e = no ? medida(r.sap) : '';
    ponCelda(h.doc, n, 'C', estado(r)); ponCelda(h.doc, n, 'D', d); ponCelda(h.doc, n, 'E', e);
    const lin = Math.max(1, Math.ceil(d.length * 1.15 / ancho(4, 30)), Math.ceil(e.length * 1.15 / ancho(5, 25)));
    const row = tg(h.doc, 'row').find((x) => +x.getAttribute('r') === n);
    if (lin > 1 && (+row.getAttribute('ht') || 15) < lin * 15) { row.setAttribute('ht', lin * 15); row.setAttribute('customHeight', '1'); }
  });
  let s = new XMLSerializer().serializeToString(h.doc);
  if (!/^<\?xml/.test(s)) s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s;
  h.zip.file(h.ruta, s);
  return h.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* El Excel del año va dentro de la app: empieza en blanco y se queda con los meses que se van guardando */
async function ponExcel(v) {
  const g = (DB.excel || {})[v.anio]; v.xls = null;
  if (g) v.xls = { n: g.n, b: g.b };
  else if (v.anio >= 2027) {
    try { const x = await fetch('plantilla-vados.xlsx'); if (x.ok) v.xls = { n: 'INCIDENCIAS_INFORMES_' + v.anio + '_CS.xlsx', b: a64(await x.arrayBuffer()) }; } catch (e) { /* sin internet y sin copia: se carga a mano */ }
  }
  try { await miraExcel(v); } catch (e) { v.ojo = ''; }
}
function seQueda(v, n, b) { DB.excel = DB.excel || {}; DB.excel[v.anio] = { n, b }; }
const sinGuardar = (v) => v.guardado ? '' : ' Ojo: este mes todavía no lo has guardado en el Excel.';

/* ---------- la tabla de la sección, en imagen ---------- */
function tablaImagen(v, sec) {
  const fs = FILAS.filter((f) => f.sec === sec), W = [290, 90, 80, 330, 190], T = W.reduce((a, b) => a + b, 0), E = 2, LN = 20, FU = 'Calibri, Carlito, Arial, sans-serif';
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const parte = (t, w) => { const o = []; let a = ''; String(t).split(/\s+/).forEach((p) => { const b = a ? a + ' ' + p : p; if (g.measureText(b).width > w - 14 && a) { o.push(a); a = p; } else a = b; }); o.push(a); return o; };
  g.font = '16px ' + FU;
  const filas = fs.map((f) => { const r = v.r[f.id], no = r.est === 'NO'; const c = [f.n, f.cod, estado(r), no ? r.inc.trim() : '', no ? medida(r.sap) : ''].map((t, i) => parte(t, W[i])); return { c, no, h: Math.max(...c.map((x) => x.length)) * LN + 10 }; });
  const alto = 40 + 34 + 30 + filas.reduce((a, f) => a + f.h, 0) + 4;
  cv.width = (T + 4) * E; cv.height = alto * E; g.scale(E, E);
  g.fillStyle = '#fff'; g.fillRect(0, 0, T + 4, alto); g.fillStyle = '#00B050'; g.fillRect(2, 2, T, 38);
  g.fillStyle = '#000'; g.textBaseline = 'middle'; g.textAlign = 'center';
  const X = W.map((w, i) => 2 + W.slice(0, i).reduce((a, b) => a + b, 0));
  g.font = 'bold 24px ' + FU; g.fillText('VADOS SANITARIOS', T / 2 + 2, 22);
  g.font = 'bold 16px ' + FU; g.fillText(SECC.find((s) => s[0] === sec)[1].toUpperCase(), X[1] + W[1] / 2, 58);
  g.font = 'bold 21px ' + FU; g.fillText(v.mes + ' ' + v.anio, X[2] + (W[2] + W[3] + W[4]) / 2, 58);
  g.font = 'italic bold 15px ' + FU;
  [['VADOS SANITARIOS', 2, W[0] + W[1]], ['ESTADO', X[2], W[2]], ['Incidencia/Observaciones', X[3], W[3]], ['MEDIDAS CORRECTORAS', X[4], W[4]]].forEach((h) => { const m = g.measureText(h[0]).width, x = h[1] + h[2] / 2; g.fillText(h[0], x, 90); g.fillRect(x - m / 2, 99, m, 1); });
  let y = 104;
  filas.forEach((f) => {
    g.fillStyle = '#D0D0D0'; g.fillRect(2, y, T, 1);
    f.c.forEach((ls, i) => {
      g.font = (i === 2 && f.no ? 'bold ' : '') + '16px ' + FU; g.fillStyle = i === 2 && f.no ? '#C00000' : '#000'; g.textAlign = i ? 'center' : 'left';
      ls.forEach((t, k) => g.fillText(t, i ? X[i] + W[i] / 2 : X[i] + 6, y + f.h / 2 + (k - (ls.length - 1) / 2) * LN));
    });
    y += f.h;
  });
  g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, T + 1, alto - 3);
  return cv;
}
/* la misma tabla como tabla de verdad, para que Outlook la pegue dentro del texto y no como adjunto */
function tablaHtml(v, sec) {
  const B = 'border:1px solid #999999;padding:4px;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;background-color:#FFFFFF;';
  const td = (t, e) => '<td style="' + B + (e || '') + '">' + (t ? esc(t) : '&nbsp;') + '</td>', C = 'text-align:center;', N = 'font-weight:bold;text-align:center;';
  return '<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse"><tbody><tr><td colspan="5" bgcolor="#00B050" style="' + B + N + 'background-color:#00B050;font-size:14pt">VADOS SANITARIOS - ' + esc(SECC.find((s) => s[0] === sec)[1].toUpperCase()) + ' - ' + esc(v.mes) + ' ' + v.anio + '</td></tr><tr>' +
    ['VADO', 'MATRÍCULA', 'ESTADO', 'INCIDENCIA', 'MEDIDAS CORRECTORAS'].map((t) => td(t, N)).join('') + '</tr>' +
    FILAS.filter((f) => f.sec === sec).map((f) => { const r = v.r[f.id], no = r.est === 'NO'; return '<tr>' + td(f.n) + td(f.cod, C) + td(estado(r), C + (no ? 'font-weight:bold;color:#C00000;' : '')) + td(no ? r.inc.trim() : '') + td(no ? medida(r.sap) : '', C) + '</tr>'; }).join('') + '</tbody></table>';
}
function tablaTexto(v, sec) {
  return FILAS.filter((f) => f.sec === sec && v.r[f.id].est).map((f) => { const r = v.r[f.id]; return f.n + ': ' + estado(r) + (r.est === 'NO' ? '. ' + r.inc.trim().replace(/\.$/, '') + '. ' + medida(r.sap) : ''); }).join('\n');
}
const aPng = (cv) => new Promise((ok) => cv.toBlob(ok, 'image/png'));

/* ---------- correo ---------- */
/* Japón lo arregla Matadero: va en correo aparte, a la gente de Matadero mientras no se le ponga otra */
const secCorreo = (s) => { const n = plano(SECC.find((x) => x[0] === s)[1]); return DB.correos.find((c) => c.tipo === 'Incidencias' && plano(c.nombre) === n) || (s === 'japon' ? secCorreo('matadero') : undefined); };
function correoVados(s) {
  const v = DB.vados, c = secCorreo(s) || { para: [], cc: [] };
  return { para: c.para, cc: c.cc || [], asunto: 'Incidencias vados sanitarios ' + SECC.find((x) => x[0] === s)[1] + ' ' + v.mes.toLowerCase() + ' ' + v.anio, texto: saludo() + '\n\nOs comunico incidencias en vados sanitarios, detectadas por Diversey, correspondientes a la revisión del mes de ' + v.mes.toLowerCase() + '.\n\n\n\nUn saludo.\n' + DB.firma };
}
function abreVados(s) {
  const v = DB.vados, o = correoVados(s), n = SECC.find((x) => x[0] === s)[1];
  DB.pendiente = { id: (secCorreo(s) || {}).id, nombre: 'Vados ' + n, tipo: 'Incidencias', color: '#00B050', para: nombres(o.para), cc: nombres(o.cc), asunto: o.asunto, texto: o.texto.replace('\n\n\n\n', '\n\n[Tabla de los vados]\n\n'), que: malos(v, s).map((f) => f.n + ': ' + v.r[f.id].inc.trim() + '. ' + medida(v.r[f.id].sap)).join('\n'), espera: false, vado: s };
  guardar(); pinta(true); irA(enlace(o, true));
}

/* ---------- pantallas ---------- */
const VV = {
  vados: ['Vados del mes', vvCargar], vrev: ['Revisar vados', vvRevisar], venv: ['Enviar', vvEnviar], vmail: ['', vvCorreo]
};
function vvBoton() {
  const v = DB.vados, q = v ? quedan(v).length : 0;
  return '<button class="wide" data-a="vados"><svg aria-hidden="true" width="32" height="30" viewBox="0 0 32 30" fill="none" stroke="#24509C" stroke-width="3" stroke-linecap="round"><path d="M10 3v12h10a7 7 0 0 1 7 6H5V3zM4 27c3-3 5 2 8 0s5 2 8 0 5 2 8 0"/></svg><span style="text-align:left">Vados del mes' + (v ? '<small style="display:block;font-size:14px;font-weight:400">' + mesBien(v.mes) + (q ? ': ' + (q > 1 ? 'faltan ' : 'falta ') + q : ': revisado') + '</small>' : '') + '</span></button>';
}
const paso = (a, t, s, b) => '<button class="paso" data-a="' + a + '"><span><b>' + esc(t) + '</b><small>' + esc(s) + '</small></span><span class="' + (b === 'Cargado' ? 'hecho' : 'ir') + '">' + b + '</span></button>';
function vvCargar() {
  const v = DB.vados;
  if (U.leyendo) return '<div class="card"><h2>' + esc(U.leyendo) + '</h2><p>Tarda unos segundos.</p></div>';
  let h = '<p>Carga el informe de Diversey. El Excel ya lo lleva la app.</p>' + paso('vPdf', 'Informe de Diversey', v ? (v.manual ? 'Rellenado a mano' : v.leidos + ' vados leídos') : 'El PDF que te mandan', v && !v.manual ? 'Cargado' : 'Elegir');
  if (!v) return h + aviso() + '<button class="btn3" data-a="vMano">No tengo el informe o no lo lee: rellenar a mano</button>';
  h += paso('vXls', 'Tu Excel de ' + v.anio, v.xls ? 'Ya está puesto. Tócalo solo si lo has cambiado en el ordenador.' : 'De ese año no tengo Excel. Elige el tuyo.', v.xls ? 'Cargado' : 'Elegir');
  h += '<div class="row"><label class="f">Mes<select class="in" data-vm="mes"><option value="">Elige</option>' + MESES.map((m) => '<option value="' + m + '"' + (m === v.mes ? ' selected' : '') + '>' + mesBien(m) + '</option>').join('') + '</select></label><label class="f">Año<input class="in" inputmode="numeric" data-vm="anio" value="' + v.anio + '"></label></div>';
  if (v.ojo) h += '<p class="warn" style="white-space:pre-line">' + esc(v.ojo) + '</p>';
  if (v.nuevos.length) h += '<div class="warn"><b>El informe trae vados que no conozco. No van al Excel ni a los correos:</b>' + v.nuevos.map((x) => '<div style="margin-top:6px">' + esc(x.titulo || 'Sin nombre') + ' ' + esc(x.cod) + '. ' + esc(x.obs) + '</div>').join('') + '</div>';
  if (v.faltan.length) h += '<div class="warn">No aparecen en el informe, márcalos tú: ' + esc(v.faltan.map((i) => FILAS.find((f) => f.id === i).n).join(', ')) + '.</div>';
  const rev = FILAS.filter((f) => v.r[f.id].rev).length, bien = FILAS.filter((f) => v.r[f.id].est === 'OK' && !v.r[f.id].rev).length, q = quedan(v).length;
  h += '<div class="card">' + (v.manual ? '' : '<div><b>' + bien + '</b> vados bien</div>') + '<div><b>' + rev + '</b> para revisar' + (q ? ', faltan ' + q : ', todos hechos') + '</div><div class="small">Adobos no se usa: se deja como esté.</div></div>';
  return h + aviso() + '<button class="btn" data-a="vrev">Revisar vados</button>' + (q ? '' : '<button class="btn2" data-a="venv">Excel y correos</button>') + '<button class="btn3 del" data-a="vBorra">Borrar y empezar otro mes</button>';
}
function vvFicha(f) {
  const r = DB.vados.r[f.id], col = { rojo: '#E00000', amarillo: '#FFC000', verde: '#00B050' }[r.color] || '#8A97A8';
  const b = (e, t, c) => '<button class="' + (r.est === e ? c : '') + '" aria-pressed="' + (r.est === e) + '" data-a="vEst" data-v="' + f.id + ' ' + e + '">' + t + '</button>';
  const cod = r.cod || (f.cod === 'S/M' ? '' : f.cod);
  return '<div class="vado" style="border-left-color:' + col + '"><div><b>' + esc(f.n) + '</b> <span class="small">' + esc(cod) + (r.color ? ' · ' + r.color : '') + '</span></div>' + (r.obs ? '<div class="small">Diversey: ' + esc(r.obs) + '</div>' : '') + '<div class="op">' + b('OK', 'OK', 'ok') + b('NO', 'NO OK', 'no') + '</div>' +
    (r.est === 'NO' ? '<label class="f">Incidencia<textarea class="in" rows="3" data-vd="' + f.id + '" data-k="inc">' + esc(r.inc) + '</textarea></label><label class="f">Aviso SAP<input class="in" data-vd="' + f.id + '" data-k="sap" value="' + esc(r.sap) + '" placeholder="Número, u otra medida"></label>' : '') + '</div>';
}
function vvRevisar() {
  const v = DB.vados, a = FILAS.filter((f) => v.r[f.id].rev), b = FILAS.filter((f) => !v.r[f.id].rev && v.r[f.id].visto && !FUERA.includes(f.id)), c = FILAS.filter((f) => !a.includes(f) && !b.includes(f)), q = quedan(v).length;
  const mas = (k, t, l) => l.length ? '<details' + (U.d[k] ? ' open' : '') + ' data-d="' + k + '"><summary>' + t + '</summary><div style="display:flex;flex-direction:column;gap:12px">' + l.map(vvFicha).join('') + '</div></details>' : '';
  return '<p><b>' + (q ? 'Faltan ' + q + ' de ' + a.length + '.' : 'Todos revisados.') + '</b> Lo que pongas se queda guardado.</p>' + a.map(vvFicha).join('') +
    (v.manual && q ? '<button class="btn2" data-a="vResto">Poner OK a los ' + q + ' que quedan</button>' : '') +
    mas('vb', 'Ver los que están bien (' + b.length + ')', b) + mas('vc', 'Los que no se preguntan (' + c.map((f) => mesBien(f.n.replace('ENTRADA ', ''))).join(' y ') + ')', c) +
    '<button class="btn" data-a="venv">Seguir: Excel y correos</button>';
}
function vvEnviar() {
  const v = DB.vados, q = quedan(v), i = incompletos(v);
  let h = q.length ? '<p class="warn">Faltan ' + q.length + ' vados por revisar.</p>' : '';
  if (i.length) h += '<p class="warn">Falta la incidencia o el SAP en: ' + esc(i.map((f) => f.n).join(', ')) + '.</p>';
  h += aviso() + (v.xls ? '<button class="btn" data-a="vGuarda">Guardar el Excel relleno</button>' : paso('vXls', 'Tu Excel de ' + v.anio, 'Falta cargarlo para rellenarlo', 'Elegir'));
  h += '<h2>Mandar a cada sección</h2>' + SECC.map((s) => {
    const f = quedan(v, s[0]).length, m = malos(v, s[0]).length;
    const t = f ? (f > 1 ? 'Faltan ' : 'Falta ') + f + ' por revisar' : m ? m + ' NO OK' : 'Sin incidencias, no se manda';
    return !f && m ? '<button class="paso" data-a="vmail" data-v="' + s[0] + '"><span><b>' + s[1] + '</b><small>' + t + '</small></span><span class="' + (v.enviado[s[0]] ? 'hecho">Enviado' : 'ir">Mandar') + '</span></button>' : '<div class="paso" style="border-color:#A9BACB"><span><b>' + s[1] + '</b><small>' + t + '</small></span></div>';
  }).join('');
  return h + '<button class="btn2" data-a="vrev">Volver a revisar</button>';
}
function vvCorreo() {
  const s = U.sec, v = DB.vados, o = correoVados(s), n = SECC.find((x) => x[0] === s)[1];
  if (DB.pendiente) return '';
  const sin = [...new Set(o.para.concat(o.cc))].map(contacto).filter((x) => x && !esCorreo(x.correo));
  let h = '';
  if (sin.length) h += '<div class="warn" style="display:flex;flex-direction:column;gap:10px"><span>Falta el correo de ' + (sin.length > 1 ? 'estas personas' : 'esta persona') + '. Ponlo aquí y se queda grabado. Si lo dejas vacío, no le llegará.</span>' + sin.map((x) => campo({ k: 'correo', label: x.nombre, tipo: 'email', ph: 'nombre@empresa.com' }, x.correo, 'data-co="' + x.id + '"')).join('') + '</div>';
  if (!o.para.length) h += '<div class="warn" style="display:flex;flex-direction:column;gap:10px"><b>¿A quién se manda ' + esc(n) + '? Solo lo pones una vez.</b>' + campo({ k: 'vnom', label: 'Nombre' }, U.d.vnom) + campo({ k: 'vcor', label: 'Correo', tipo: 'email', ph: 'nombre@empresa.com' }, U.d.vcor) + '<button class="btn2" data-a="vPersona">Guardar</button></div>';
  const t = o.texto.split('\n\n\n\n');
  h += '<div class="card"><div><b>Para:</b> ' + (esc(nombres(o.para).join(', ')) || 'nadie todavía') + '</div><div><b>CC:</b> ' + (esc(nombres(o.cc).join(', ')) || 'nadie') + '</div>' +
    '<details' + (U.d.vq ? ' open' : '') + ' data-d="vq"><summary>Cambiar quién va siempre</summary><b>Para</b>' + selector('vPara', o.para) + '<b style="display:block;margin-top:10px">CC</b>' + selector('vCc', o.cc) + '</details>' +
    '<div><b>Asunto:</b> ' + esc(o.asunto) + '</div><div class="mail">' + esc(t[0]) + '</div><img alt="Tabla de los vados de ' + esc(n) + '" style="width:100%" src="' + tablaImagen(v, s).toDataURL('image/png') + '"><div class="mail" style="border:0;padding:0">' + esc(t[1]) + '</div></div>';
  return h + aviso() + '<button class="btn" data-a="vCopia">Copiar la tabla y abrir Outlook</button><p class="small">En Outlook, toca el hueco que hay antes de "Un saludo", mantén pulsado y dale a Pegar.</p><button class="btn2" data-a="vFoto">Guardar la tabla como foto</button><button class="btn2" data-a="vAbre">Abrir Outlook sin copiar la tabla</button>';
}

/* ---------- acciones ---------- */
const irV = (x) => { U.tab = 'correos'; U.id = null; U.vista = x; U.aviso = ''; if (!U.d) U.d = {}; pinta(true); };
function listoParaMandar() {
  const o = correoVados(U.sec), i = incompletos(DB.vados, U.sec);
  if (!o.para.some((x) => esCorreo((contacto(x) || {}).correo))) { U.aviso = 'Nadie de "Para" tiene el correo puesto.'; pinta(); $('main [role=alert]').scrollIntoView({ block: 'center' }); return false; }
  return !i.length || confirm('Falta la incidencia o el SAP en: ' + i.map((f) => f.n).join(', ') + '. ¿Mandarlo así?');
}
function secAsegura(s) {
  let c = secCorreo(s); const otra = s === 'japon' && c && plano(c.nombre) !== 'japon' ? c : null;
  if (!c || otra) { c = { id: nid(), tipo: 'Incidencias', nombre: SECC.find((x) => x[0] === s)[1], origen: 'casa', para: otra ? otra.para.slice() : [], cc: otra ? (otra.cc || []).slice() : [], claves: '' }; DB.correos.push(c); }
  c.cc = c.cc || []; return c;
}
const AV = {
  vados: () => { U.d = {}; irV('vados'); }, vrev: () => irV('vrev'), venv: () => irV('venv'),
  vmail: (s) => { U.sec = s; U.d = {}; irV('vmail'); },
  vPdf: () => { $('#fpdf').value = ''; $('#fpdf').click(); }, vXls: () => { $('#fxls').value = ''; $('#fxls').click(); },
  vMano: async () => { const d = new Date(), v = mesNuevo({ mes: MESES[d.getMonth()], anio: d.getFullYear() }); await ponExcel(v); DB.vados = v; guardar(); U.aviso = ''; pinta(true); },
  vBorra: () => { if (confirm('¿Borrar lo apuntado de ' + mesBien(DB.vados.mes) + ' en la app? El Excel que hayas guardado y el registro de correos no se tocan.' + sinGuardar(DB.vados))) { DB.vados = null; guardar(); U.aviso = ''; pinta(true); } },
  vEst: (x) => { const p = x.split(' '), v = DB.vados, r = v.r[p[0]]; r.est = r.est === p[1] ? '' : p[1]; if (!r.est && r.visto && !FUERA.includes(p[0])) r.rev = true; v.enviado[FILAS.find((f) => f.id === p[0]).sec] = false; v.guardado = false; guardar(); pinta(); },
  vResto: () => { quedan(DB.vados).forEach((f) => { DB.vados.r[f.id].est = 'OK'; }); guardar(); pinta(); },
  vGuarda: async () => {
    const v = DB.vados, q = quedan(v).length;
    if (q && !confirm('Faltan ' + q + ' vados por revisar. Se quedan como estén en el Excel. ¿Guardarlo así?')) return;
    try { const x = await rellenaExcel(v); seQueda(v, v.xls.n, a64(await x.arrayBuffer())); v.guardado = true; guardar(); await bajar(v.xls.n, x); } catch (e) { U.aviso = e.message === 'hoja' ? 'El Excel no tiene la pestaña ' + v.mes + '.' : 'No he podido rellenar ese Excel.'; pinta(); }
  },
  vPara: (i) => { const c = secAsegura(U.sec); alterna(c.para, i); c.cc = c.cc.filter((x) => !c.para.includes(x)); guardar(); pinta(); },
  vCc: (i) => { const c = secAsegura(U.sec); alterna(c.cc, i); c.para = c.para.filter((x) => !c.cc.includes(x)); guardar(); pinta(); },
  vPersona: () => {
    const n = (U.d.vnom || '').trim(), e = (U.d.vcor || '').trim().replace(/^smtp:/i, '');
    U.aviso = !n ? 'Falta el nombre.' : !esCorreo(e) ? 'Ese correo no está bien escrito.' : '';
    if (U.aviso) return pinta();
    let p = DB.contactos.find((x) => plano(x.nombre) === plano(n));
    if (p) p.correo = e; else { p = { id: nid(), nombre: n, correo: e, puesto: '', nota: '' }; DB.contactos.push(p); }
    secAsegura(U.sec).para.push(p.id); guardar(); pinta(); toast('Guardado.');
  },
  vCopia: async () => {
    if (!listoParaMandar()) return;
    const bl = (t, x) => new Blob([x], { type: t });
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': bl('text/html', tablaHtml(DB.vados, U.sec)), 'text/plain': bl('text/plain', tablaTexto(DB.vados, U.sec)) })]); }
    catch (e) { U.aviso = 'Este aparato no deja copiar la tabla. Usa "Guardar la tabla como foto" y métela en el correo como una foto.'; pinta(); $('main [role=alert]').scrollIntoView({ block: 'center' }); return; }
    toast('Tabla copiada. Pégala en el correo.'); abreVados(U.sec);
  },
  vFoto: async () => bajar('vados-' + U.sec + '-' + DB.vados.mes.toLowerCase() + '-' + DB.vados.anio + '.png', await aPng(tablaImagen(DB.vados, U.sec))),
  vAbre: () => { if (listoParaMandar()) abreVados(U.sec); }
};
async function miraExcel(v) {
  /* avisa de lo que no cuadra entre el Excel y el mes */
  v.ojo = '';
  if (!v.xls || !v.mes) return;
  const h = await abreHoja(de64(v.xls.b), v.mes), a = [], y = (v.xls.n.match(/20\d\d/) || [])[0];
  if (y && +y !== +v.anio) a.push('Ojo: el informe es de ' + v.anio + ' y este Excel parece de ' + y + '.');
  if (!h.hoja) a.push('Este Excel no tiene la pestaña ' + v.mes + '. Tiene: ' + h.hojas.map((x) => x.n).join(', ') + '.');
  else {
    const no = FILAS.filter((f) => !h.filas[f.id]);
    if (no.length) a.push('En esa pestaña no hay fila para: ' + no.map((f) => f.n).join(', ') + '. No se pueden escribir en el Excel, pero sí van en el correo.');
    if (h.escrito) a.push('La pestaña ' + v.mes + ' ya tiene cosas escritas. Al guardar se cambian por lo que pongas aquí.');
  }
  v.ojo = a.join('\n');
}
async function cargaPdf(f) {
  if (!f) return;
  if (DB.vados && !confirm('Se borra lo apuntado de ' + (mesBien(DB.vados.mes) || 'este mes') + ' en la app y se empieza con este informe. ¿Seguir?' + sinGuardar(DB.vados))) return;
  U.leyendo = 'Leyendo el informe…'; U.aviso = ''; pinta(true); await espera(30);
  try {
    const i = await leerInforme(await f.arrayBuffer()), v = mesNuevo(i);
    if (v.leidos - v.nuevos.length < 1) U.aviso = 'No encuentro los vados en ese archivo. ¿Es el informe de Diversey? Si lo es, rellénalo a mano.';
    else { await ponExcel(v); DB.vados = v; guardar(); await archivaVados(f); if (!v.mes) U.aviso = 'No he visto de qué mes es. Elígelo.'; }
  } catch (e) { U.aviso = 'No he podido leer ese archivo. Tiene que ser el PDF del informe.'; }
  U.leyendo = ''; pinta(true);
}
async function cargaXls(f) {
  if (!f || !DB.vados) return;
  U.aviso = '';
  try { const b = await f.arrayBuffer(); await abreHoja(new Uint8Array(b), 'ENERO'); DB.vados.xls = { n: f.name, b: a64(b) }; await miraExcel(DB.vados); seQueda(DB.vados, f.name, DB.vados.xls.b); guardar(); }
  catch (e) { U.aviso = 'No he podido abrir ese archivo. Tiene que ser el Excel (.xlsx).'; }
  pinta();
}
document.addEventListener('input', (e) => {
  const s = e.target.dataset, v = DB.vados; if (!v) return;
  if (s.vd) { v.r[s.vd][s.k] = e.target.value; v.enviado[FILAS.find((f) => f.id === s.vd).sec] = false; v.guardado = false; guardar(); }
});
document.addEventListener('change', async (e) => {
  const t = e.target, s = t.dataset;
  if (t.id === 'fpdf') return cargaPdf(t.files[0]);
  if (t.id === 'fxls') return cargaXls(t.files[0]);
  if (s.vm && DB.vados) { DB.vados[s.vm] = s.vm === 'anio' ? +cifras(t.value) || anio() : t.value; U.aviso = ''; /* se parte del último Excel guardado, para no perder otros meses */ DB.vados.guardado = false; DB.vados.enviado = {}; await ponExcel(DB.vados); guardar(); pinta(); }
});
