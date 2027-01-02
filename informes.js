'use strict';
/* Informes del mes: archiva los PDF dentro del aparato, dice cuáles faltan, prepara el correo para reclamarlos y rellena el organigrama.
   Los PDF se quedan en el aparato (IndexedDB); nada se manda a ningún sitio. */
const DESDE = '2027-01'; /* diciembre de 2026 se controla si se mete algo; los meses de antes solo se archivan */
/* id, nombre, fila del organigrama */
const INF0 = [
  ['sat', 'Satélites', /concentracion satelites/], ['vados', 'Vados', /vados/], ['bal1', 'Lavadora baldes CS1', /cajas.*cs1/],
  ['cam', 'Lavadora camales', /camales/], ['jum1', 'Lavadora jumbos CS1', /jumbos.*cs1/], ['jumc', 'Lavadora jumbos China', /jumbos.*china/], ['jum3', 'Lavadora jumbos CS3', /jumbos.*cs3/],
  ['pal', 'Lavadora palets CS1', /palets/], ['cip', 'CIP sangre', /cip sangre/], ['cuch', 'Lavadora cuchillos y guantes', null]
];
const SERV = [['prev', 'Preventivo de satélites', /preventivo/, 2, 'Cada 2 meses'], ['aud', 'Auditorías L&D', /auditorias/, 3, 'Cada trimestre'], ['form', 'Formación', /formacion/, 12, 'Una vez al año']];
const CADA = [[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Una vez al año']];
const PROV = { div: 'Diversey', otro: 'Christeyns' };
function inf() {
  const d = DB.inf = DB.inf || {};
  d.m = d.m || {}; d.recl = d.recl || {}; d.org = d.org || {}; d.serv = d.serv || {}; d.rec = d.rec || {};
  SERV.forEach((s) => { d.serv[s[0]] = d.serv[s[0]] || []; });
  Object.keys(PROV).forEach((p) => { d.rec[p] = d.rec[p] || { para: [], cc: [], sal: null }; });
  d.lista = d.lista || INF0.map((x) => ({ id: x[0], n: x[1], prov: x[0] === 'cuch' ? 'otro' : 'div', cada: 1, on: true }));
  /* CS2 ya no se lleva */
  if (d.lista.some((x) => x.id === 'bal2')) { d.lista = d.lista.filter((x) => x.id !== 'bal2'); Object.values(d.m).forEach((m) => { delete m.bal2; }); Object.values(d.lav || {}).forEach((m) => { delete m.bal2; }); }
  return d;
}
const mk = (a, m) => a + '-' + dos(m);
const hoyMes = () => iso(new Date()).slice(0, 7);
const masMes = (k, n) => { const t = +k.slice(0, 4) * 12 + +k.slice(5) - 1 + n; return mk(Math.floor(t / 12), t % 12 + 1); };
const nMes = (k) => mesBien(MESES[+k.slice(5) - 1]);
const masMeses = (f, n) => { const k = masMes(f.slice(0, 7), n), u = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate(); return k + '-' + dos(Math.min(+f.slice(8), u)); };
const largo = (f) => f.length === 7 ? nMes(f).toLowerCase() : +f.slice(8) + ' de ' + nMes(f.slice(0, 7)).toLowerCase();
const infDe = (id) => inf().lista.find((x) => x.id === id) || { id, n: 'Informe', prov: 'div' };
const apunte = (k, id) => (inf().m[k] || {})[id];
const seguido = (k) => k >= DESDE || (k === '2026-12' && Object.keys(inf().m[k] || {}).length > 0);
/* OK: archivado. FS: fuera de servicio. NH: este mes no hay. NT: no toca. FALTA: mes acabado y sin llegar. PEND: el mes no ha acabado */
function situacion(k, x) {
  const a = apunte(k, x.id); if (a) return a.e;
  if (!seguido(k)) return 'SC';
  if (x.cada > 1) {
    for (let i = 1; i < x.cada; i++) { const p = masMes(k, -i); if (apunte(p, x.id)) return 'NT'; }
    if (masMes(k, 1 - x.cada) < DESDE) return 'NT';
  }
  return k < hoyMes() ? 'FALTA' : 'PEND';
}
const lista = () => inf().lista.filter((x) => x.on);
const faltan = (k, prov) => seguido(k) ? lista().filter((x) => (!prov || x.prov === prov) && situacion(k, x) === 'FALTA') : [];
function mesesConFaltas() {
  const l = new Set(Object.keys(inf().m)); for (let k = DESDE; k < hoyMes(); k = masMes(k, 1)) l.add(k);
  return [...l].filter((k) => k < hoyMes() && faltan(k).length).sort();
}
function proxima(s) { const l = inf().serv[s[0]].slice().sort(), u = l[l.length - 1]; return u ? { u, t: masMeses(u, s[3]) } : null; }

/* ---------- almacén de los PDF ---------- */
let bdA;
const bd = () => bdA || (bdA = new Promise((ok, no) => { const r = indexedDB.open('correos-cs-informes', 1); r.onupgradeneeded = () => r.result.createObjectStore('pdf'); r.onsuccess = () => ok(r.result); r.onerror = () => { bdA = null; no(r.error); }; }));
async function caja(modo, f) { const d = await bd(); return new Promise((ok, no) => { const t = d.transaction('pdf', modo), r = f(t.objectStore('pdf')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }
const ponPdf = (k, id, b) => caja('readwrite', (s) => s.put(b, k + '|' + id));
const damePdf = (k, id) => caja('readonly', (s) => s.get(k + '|' + id));
const quitaPdf = (k, id) => caja('readwrite', (s) => s.delete(k + '|' + id));
const nombrePdf = (k, id) => k.slice(5) + '. ' + MESES[+k.slice(5) - 1] + ' ' + k.slice(0, 4) + ' ' + infDe(id).n.replace(/[\\/:*?"<>|]/g, ' ') + (apunte(k, id).e === 'FS' ? ' FUERA DE SERVICIO' : '') + '.pdf';

/* ---------- reconocer de qué es cada PDF ---------- */
async function textoPdf(buf, hojas) {
  const P = await import('./pdf-lector.js');
  P.GlobalWorkerOptions.workerSrc = new URL('pdf-motor.js', location.href).href;
  const doc = await P.getDocument({ data: new Uint8Array(buf.slice(0)), verbosity: 0 }).promise, L = [];
  for (let n = 1; n <= Math.min(doc.numPages, hojas || 3); n++) {
    const pg = await doc.getPage(n), H = pg.view[3], F = [];
    (await pg.getTextContent()).items.filter((i) => i.str.trim()).forEach((i) => { const y = H - i.transform[5], f = F.find((k) => Math.abs(k.y - y) < 3); if (f) f.i.push(i); else F.push({ y, i: [i] }); });
    F.sort((a, b) => a.y - b.y).forEach((f) => { let t = '', fin = null; f.i.sort((a, b) => a.transform[4] - b.transform[4]).forEach((i) => { const x = i.transform[4]; if (fin !== null && x - fin > 1.5) t += ' '; t += i.str; fin = x + i.width; }); L.push(t.replace(/\s+/g, ' ').trim()); });
  }
  await doc.destroy(); return L;
}
function fechaDe(t) {
  const c = []; let m;
  const pon = (i, a, me, d) => { a = +a < 100 ? 2000 + +a : +a; if (me >= 1 && me <= 12 && a > 2019 && a < 2100 && (!d || (d >= 1 && d <= 31))) c.push([i, mk(a, me) + (d ? '-' + dos(+d) : '')]); };
  const r1 = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g, r2 = new RegExp('(?:\\b(\\d{1,2}) de )?\\b(' + MESES.map(plano).join('|') + ')\\b(?: de)? (\\d{4})\\b', 'g');
  while ((m = r1.exec(t))) pon(m.index, m[3], +m[2], m[1]);
  while ((m = r2.exec(t))) pon(m.index, m[3], MESES.findIndex((x) => plano(x) === m[2]) + 1, m[1]);
  c.sort((a, b) => a[0] - b[0]); return c.length ? c[0][1] : '';
}
function reconoce(L, nombre) {
  const t = plano(L.join('\n')), j = t.replace(/\n/g, ' '), n = plano(nombre).replace(/[_-]+/g, ' ');
  const o = { id: '', fecha: '', maq: [] };
  const lav = (s, cs) => /camales/.test(s) ? 'cam' : /jumbos?\b/.test(s) ? (/china/.test(cs) ? 'jumc' : /cs3/.test(cs) ? 'jum3' : /cs1/.test(cs) ? 'jum1' : '') : /pal[e]ts?\b/.test(s) ? 'pal' : /cuchill|guante/.test(s) ? 'cuch' : /baldes|cajas/.test(s) ? (/cs2/.test(cs) ? 'cs2' : /cs1/.test(cs) ? 'bal1' : '') : '';
  if (/fecha de estudio/.test(t) && /vado/.test(t)) { o.id = 'vados'; o.fecha = fechaDe(j.slice(j.indexOf('fecha de estudio'))); }
  else if (/christeyns/.test(t) && /lavadora/.test(t) && /cuchillo|guante/.test(t)) o.id = 'cuch';
  else if (/equipos de opc/.test(t)) o.id = 'sat';
  else if (/\bcip\b/.test(t) && /sangre/.test(t)) o.id = 'cip';
  else if (/fuera de servicio/.test(j) && !/lavado automatico/.test(t)) {
    o.id = 'fs';
    (j.match(/[^.]*fuera de servicio[^.]*/g) || []).forEach((f) => ['camales', 'jumbos', 'palets', 'baldes', 'cajas'].forEach((q) => { if (f.includes(q)) { const x = lav(q, f); if (x && x !== 'cs2' && !o.maq.includes(x)) o.maq.push(x); } }));
  } else if (/lavado automatico/.test(t)) {
    /* "Moldes, cajas, bandejas" es un letrero fijo de la hoja: no cuenta */
    const u = j.replace(/moldes, cajas,/g, ''), ub = (u.match(/ubicacion\s+(cs ?\d|china|matadero)/) || [])[1] || '';
    o.id = lav(u, ub.replace(' ', '') || n.replace(/cs (\d)/, 'cs$1'));
    const pn = lav(n, n.replace(/cs (\d)/, 'cs$1')); if (!o.id) o.id = pn; else if (pn && pn !== o.id) o.duda = true;
  }
  if (!o.id) o.id = lav(n, n.replace(/cs (\d)/, 'cs$1')) || (inf().lista.find((x) => !INF0.some((y) => y[0] === x.id) && plano(x.n).split(/\s+/).filter((w) => w.length > 3).every((w) => (n + ' ' + j).includes(w))) || {}).id || '';
  if (!o.fecha) o.fecha = fechaDe(plano(L.slice(0, 25).join(' '))) || fechaDe(j) || fechaDe(n);
  return o;
}
async function meteInformes(fs) {
  fs = [...fs]; if (!fs.length) return;
  U.cola = []; U.aviso = ''; const fuera = [];
  for (let i = 0; i < fs.length; i++) {
    U.leyendo = 'Leyendo ' + (i + 1) + ' de ' + fs.length + '…'; irV('iconf'); await espera(20);
    const x = { n: fs[i].name, id: '', fecha: '', maq: [] };
    try { x.b = await fs[i].arrayBuffer(); Object.assign(x, reconoce(await textoPdf(x.b), x.n)); } catch (e) { x.mal = true; }
    if (x.id === 'cs2') fuera.push(x.n); else U.cola.push(x);
  }
  U.leyendo = ''; if (U.cola.length) irV('iconf'); else AI.inf();
  if (fuera.length) { U.aviso = 'No he metido ' + fuera.join(', ') + ': es de CS2.'; pinta(); }
}
async function archiva(k, id, a, b) {
  await ponPdf(k, id, b); const d = inf(); d.m[k] = d.m[k] || {}; d.m[k][id] = Object.assign({ pdf: true }, a); if (d.lav && d.lav[k]) delete d.lav[k][id]; return guardar();
}
/* el informe de vados que se carga en "Vados del mes" se archiva solo */
async function archivaVados(f) {
  const v = DB.vados; if (!v || !v.mes) return;
  try { const k = mk(v.anio, MESES.indexOf(v.mes) + 1); if (!(apunte(k, 'vados') || {}).pdf) { const b = await f.arrayBuffer(); await archiva(k, 'vados', { e: 'OK', f: fechaDe(plano((await textoPdf(b)).join(' ')).split('fecha de estudio')[1] || '') || k, n: f.name }, b); } } catch (e) { /* si no se puede archivar, los vados siguen igual */ }
}

/* ---------- organigrama ---------- */
function baseOrg(y) {
  const o = inf().org; if (o[y]) return { n: o[y].n, b: o[y].b };
  return y > 2027 && o[2027] ? { n: o[2027].n.replace('2027', y), b: o[2027].b, limpia: true } : null;
}
async function abreOrg(u8) {
  let h = await abreHoja(u8, 'ENERO'); h = await abreHoja(u8, h.hojas[0].n);
  const f = {};
  tg(h.doc, 'row').forEach((r) => { const n = +r.getAttribute('r'), a = plano(h.val['A' + n]); const x = INF0.concat(SERV).find((y) => y[2] && !f[y[0]] && y[2].test(a)); if (a && x) f[x[0]] = n; });
  return Object.assign(h, { org: f, est: xml(await h.zip.file('xl/styles.xml').async('string')) });
}
function ponFecha(h, n, col, f) {
  const doc = h.doc;
  ponCelda(doc, n, col, 'x');
  const c = tg(doc, 'c').find((x) => x.getAttribute('r') === col + n); while (c.firstChild) c.removeChild(c.firstChild);
  c.removeAttribute('t'); const v = doc.createElementNS(doc.documentElement.namespaceURI, 'v');
  v.textContent = Math.round((Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +(f.slice(8) || 1)) - Date.UTC(1899, 11, 30)) / 864e5); c.appendChild(v);
  /* si la casilla no tiene formato de fecha saldría un número: se le pone */
  const xs = tg(h.est, 'cellXfs')[0], e = tg(xs, 'xf')[+c.getAttribute('s') || 0];
  if (e && !+e.getAttribute('numFmtId')) { const x = e.cloneNode(true); x.setAttribute('numFmtId', '14'); x.setAttribute('applyNumberFormat', '1'); xs.appendChild(x); const t = tg(xs, 'xf').length; xs.setAttribute('count', t); c.setAttribute('s', t - 1); }
}
async function rellenaOrg(y) {
  const b = baseOrg(y), h = await abreOrg(de64(b.b)), COL = 'CDEFGHIJKLMN';
  if (b.limpia) Object.values(h.org).forEach((n) => [...COL].forEach((c) => ponCelda(h.doc, n, c, '')));
  for (let m = 1; m <= 12; m++) {
    const k = mk(y, m), d = inf().m[k] || {}, c = COL[m - 1];
    Object.keys(d).forEach((id) => { const n = h.org[id], a = d[id]; if (!n) return; if (a.e === 'FS') ponCelda(h.doc, n, c, 'F. servicio'); else if (a.e === 'OK') { if (id === 'sat') ponCelda(h.doc, n, c, 'OK'); else ponFecha(h, n, c, a.f); } });
  }
  SERV.forEach((s) => inf().serv[s[0]].filter((f) => +f.slice(0, 4) === +y).sort().forEach((f) => { const n = h.org[s[0]], m = +f.slice(5, 7) - 1; if (n) ponFecha(h, n, COL[s[0] === 'aud' ? Math.floor(m / 3) * 3 : m], f); }));
  let s = new XMLSerializer().serializeToString(h.doc);
  if (!/^<\?xml/.test(s)) s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s;
  h.zip.file(h.ruta, s); h.zip.file('xl/styles.xml', new XMLSerializer().serializeToString(h.est));
  return { n: b.n, x: await h.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
}
async function cargaOrg(f) {
  if (!f) return; const y = U.mes.slice(0, 4), a = (f.name.match(/20\d\d/) || [])[0];
  U.aviso = '';
  if (a && a !== y && !confirm('Ese archivo parece de ' + a + ' y estás en ' + y + '. ¿Ponerlo igual?')) return;
  try { const b = await f.arrayBuffer(), h = await abreOrg(new Uint8Array(b)); if (Object.keys(h.org).length < 5) U.aviso = 'Ese Excel no es el organigrama de servicios.'; else { inf().org[y] = { n: f.name, b: a64(b) }; guardar(); toast('Organigrama puesto. Ya no hace falta cargarlo más.'); } }
  catch (e) { U.aviso = 'No he podido abrir ese archivo. Tiene que ser el Excel (.xlsx).'; }
  pinta();
}

/* ---------- correo para reclamar ---------- */
function correoRec() {
  const k = U.mes, p = U.prov, r = inf().rec[p], l = lista().filter((x) => x.prov === p && ['FALTA', 'PEND'].includes(situacion(k, x))), u = l.length === 1, mes = nMes(k).toLowerCase();
  const s = (r.sal === null ? ((contacto(r.para[0]) || {}).nombre || '').split(' ')[0] : r.sal).trim();
  return { l, s, para: r.para, cc: r.cc, asunto: (u ? 'Informe pendiente de ' : 'Informes pendientes de ') + mes + ' ' + k.slice(0, 4),
    texto: saludo().replace('.', '') + (s ? ', ' + s : '') + ':\n\nEstamos cerrando el archivo de ' + mes + ' y nos ' + (u ? 'falta por recibir este informe' : 'faltan por recibir estos ' + l.length + ' informes') + ':\n\n' + l.map((x) => '- ' + x.n).join('\n') + '\n\n¿Nos ' + (u ? 'lo' : 'los') + (r.para.length > 1 ? ' podéis' : ' puedes') + ' enviar, por favor?\n\nMuchas gracias.\n\nUn saludo.\n' + DB.firma };
}

/* ---------- pantallas ---------- */
const IV = { inf: ['Informes', ivMes], iconf: ['Archivar informes', ivConf], idet: ['', ivDet], irec: ['Reclamar', ivRec], icfg: ['Lista de informes', ivCfg], iserv: ['Otras visitas', ivServ] };
const tituloI = () => U.vista === 'idet' ? infDe(U.inf).n : IV[U.vista][0];
function ivBoton() {
  const p = proxima(SERV[0]), tarde = p && p.t < iso(new Date());
  return mesesConFaltas().map((k) => { const l = faltan(k); return '<button class="alerta" data-a="iMes" data-v="' + k + '"><b>' + (l.length > 1 ? 'Faltan ' + l.length + ' informes' : 'Falta 1 informe') + ' de ' + nMes(k).toLowerCase() + '</b><span>' + esc(l.map((x) => x.n).join(', ')) + '</span></button>'; }).join('') +
    (tarde ? '<button class="alerta" data-a="iServ"><b>Preventivo de satélites</b><span>Tocaba el ' + largo(p.t) + '</span></button>' : '');
}
const ivEntrada = () => '<button class="wide" data-a="inf"><svg aria-hidden="true" width="32" height="30" viewBox="0 0 32 30" fill="none" stroke="#1E7A46" stroke-width="3" stroke-linejoin="round"><path d="M3 5h9l3 4h14v17H3zM10 18l4 4 8-8"/></svg>Informes del mes</button>';
const ETQ = { OK: ['Archivado', 'si'], FS: ['Fuera de servicio', 'fs'], NH: ['No hay', 'fs'], NT: ['No toca', 'fs'], SC: ['Sin archivar', 'fs'], FALTA: ['Falta', 'no'], PEND: ['Pendiente', 'fs'] };
function ivMes() {
  const k = U.mes, l = lista().map((x) => ({ x, s: situacion(k, x), a: apunte(k, x.id) })), ord = ['FALTA', 'PEND', 'FS', 'NH', 'NT', 'SC', 'OK'], y = k.slice(0, 4);
  l.sort((a, b) => ord.indexOf(a.s) - ord.indexOf(b.s));
  const sub = (o) => o.s === 'OK' ? (o.a.f.length === 7 ? 'Revisión de ' : 'Revisión del ') + largo(o.a.f) + (o.a.pdf ? '' : ', sin PDF') : o.s === 'FS' ? 'Aviso del ' + largo(o.a.f) : o.s === 'FALTA' || o.s === 'PEND' ? ((r) => r ? 'Reclamado el ' + largo(r) : 'No ha llegado')((inf().recl[k + '|' + o.x.id] || []).slice(-1)[0]) : o.s === 'NT' ? (CADA.find((c) => c[0] === +o.x.cada) || ['', ''])[1] : o.s === 'SC' ? 'De este mes no se avisa' : 'Marcado por ti';
  let h = '<div class="meses"><button data-a="iPaso" data-v="-1" aria-label="Mes anterior">‹</button><b>' + nMes(k) + ' ' + y + '</b><button data-a="iPaso" data-v="1" aria-label="Mes siguiente">›</button></div><button class="btn" data-a="iMete">Añadir informes</button>' + aviso();
  h += '<div class="linf">' + l.map((o) => '<button data-a="iDet" data-v="' + o.x.id + '"><span><b>' + esc(o.x.n) + '</b><small>' + esc(sub(o)) + '</small></span><span class="e ' + ETQ[o.s][1] + '">' + ETQ[o.s][0] + '</span></button>').join('') + '</div>';
  Object.keys(PROV).forEach((p) => { if (k <= hoyMes() && l.some((o) => o.x.prov === p && (o.s === 'FALTA' || o.s === 'PEND'))) h += '<button class="' + (p === 'div' ? 'btn' : 'btn2') + '" data-a="iRec" data-v="' + p + '">Reclamar a ' + PROV[p] + '</button>'; });
  if (l.some((o) => o.a && o.a.pdf)) h += '<button class="btn2" data-a="iZip">Bajar los informes del mes</button>';
  h += lavEntrada(k);
  h += '<h2>Organigrama de ' + y + '</h2>' + (baseOrg(y) ? '<button class="btn2" data-a="iOrg">Guardar el organigrama relleno</button><button class="btn3" data-a="iPonOrg">Lo he cambiado en el ordenador: cargarlo</button>' : paso('iPonOrg', 'Organigrama de ' + y, 'Elige el Excel. Solo se hace una vez.', 'Elegir'));
  const p = proxima(SERV[0]);
  h += '<h2>Otras visitas</h2><button class="paso" data-a="iServ"><span><b>Preventivo de satélites</b><small>' + (p ? 'Última: ' + fes(p.u) + '. Toca el ' + fes(p.t) : 'Sin ninguna fecha apuntada') + '</small></span><span class="ir">Apuntar</span></button>';
  return h + '<button class="btn3" data-a="iCfg">Cambiar la lista de informes</button><p class="small">Los PDF solo están en este aparato y no van en la copia de Datos. Bájalos cada mes y guárdalos en el ordenador.</p>';
}
function ivConf() {
  if (U.leyendo) return '<div class="card"><h2>' + esc(U.leyendo) + '</h2><p>Tarda unos segundos.</p></div>';
  const l = U.cola || [];
  return '<p>Comprueba que están bien y dale a archivar.</p>' + l.map((x, i) => {
    const k = x.fecha.slice(0, 7), ya = x.id && x.id !== 'fs' && k && (apunte(k, x.id) || {}).pdf, solo = x.fecha.length === 7;
    return '<div class="vado" style="border-left-color:' + (x.id && x.fecha && !x.duda ? '#1E7A46' : '#FFC000') + '"><div class="small" style="overflow-wrap:anywhere">' + esc(x.n) + '</div>' + (x.mal ? '<div class="warn">No he podido leerlo. Dime tú qué es.</div>' : !x.id ? '<div class="warn">No sé cuál es. Elígelo.</div>' : x.duda ? '<div class="warn">El nombre del archivo y lo que pone dentro no coinciden. Míralo.</div>' : '') +
      '<label class="f">Informe<select class="in" data-ic="' + i + '" data-k="id"><option value="">Elige</option>' + inf().lista.map((y) => '<option value="' + y.id + '"' + (y.id === x.id ? ' selected' : '') + '>' + esc(y.n) + '</option>').join('') + '<option value="fs"' + (x.id === 'fs' ? ' selected' : '') + '>Aviso de fuera de servicio</option></select></label>' +
      (x.id === 'fs' ? '<b>¿Qué está fuera de servicio?</b><div class="chips">' + inf().lista.map((y) => chip('iMaq', i + ' ' + y.id, y.n, x.maq.includes(y.id))).join('') + '</div>' : '') +
      '<label class="f">' + (solo ? 'Mes' : 'Fecha de la revisión') + '<input class="in" type="' + (solo ? 'month' : 'date') + '" data-ic="' + i + '" data-k="fecha" value="' + x.fecha + '"></label>' + (ya ? '<div class="warn">Ya tenías uno de ' + nMes(k).toLowerCase() + '. Se cambia por este.</div>' : '') +
      '<button class="btn3 del" data-a="iFuera" data-v="' + i + '">No archivar este</button></div>';
  }).join('') + aviso() + (l.length ? '<button class="btn" data-a="iArch">Archivar' + (l.length > 1 ? ' los ' + l.length : '') + '</button>' : '');
}
function ivDet() {
  const k = U.mes, x = infDe(U.inf), a = apunte(k, x.id), s = situacion(k, x), v = DB.vados;
  let h = '<div class="card"><h2>' + nMes(k) + ' ' + k.slice(0, 4) + '</h2><div class="e ' + ETQ[s][1] + '">' + ETQ[s][0] + '</div>' + (a && a.f ? '<div>Fecha: ' + largo(a.f) + '</div>' : '') + (a && a.n ? '<div class="small" style="overflow-wrap:anywhere">' + esc(a.n) + '</div>' : '') + (inf().recl[k + '|' + x.id] || []).map((f) => '<div class="small">Reclamado el ' + largo(f) + '</div>').join('') + '</div>' + aviso();
  if (a && a.pdf) h += '<button class="btn" data-a="iPdf">Sacar el PDF</button>';
  if (a && a.pdf && x.id === 'vados' && a.e === 'OK') h += '<button class="btn2" data-a="iUsa">' + (v && v.mes && mk(v.anio, MESES.indexOf(v.mes) + 1) === k ? 'Ir a las incidencias de los vados' : 'Sacar las incidencias de los vados') + '</button>';
  if (!a) h += '<button class="btn" data-a="iMete">Añadir el PDF</button><label class="f">Fecha<input class="in" type="date" data-c="ifecha" value="' + (U.d.ifecha || '') + '"></label><button class="btn2" data-a="iSin" data-v="OK">Lo tengo, pero sin PDF</button><button class="btn2" data-a="iSin" data-v="FS">Fuera de servicio</button><button class="btn2" data-a="iSin" data-v="NH">Este mes no hay informe</button>';
  else h += '<button class="btn3 del" data-a="iQuita">Quitarlo de ' + nMes(k).toLowerCase() + '</button>';
  return h;
}
function ivRec() {
  if (DB.pendiente) return '';
  const o = correoRec(), sin = [...new Set(o.para.concat(o.cc))].map(contacto).filter((x) => x && !esCorreo(x.correo));
  if (!o.l.length) return '<p>No falta ninguno.</p>';
  let h = sin.length ? '<div class="warn" style="display:flex;flex-direction:column;gap:10px"><span>Falta el correo de ' + (sin.length > 1 ? 'estas personas' : 'esta persona') + '. Ponlo aquí y se queda grabado.</span>' + sin.map((x) => campo({ k: 'correo', label: x.nombre, tipo: 'email', ph: 'nombre@empresa.com' }, x.correo, 'data-co="' + x.id + '"')).join('') + '</div>' : '';
  const ab = U.d.iq || !o.para.length;
  h += '<div class="card"><div><b>Para:</b> ' + (esc(nombres(o.para).join(', ')) || 'nadie todavía') + '</div><div><b>CC:</b> ' + (esc(nombres(o.cc).join(', ')) || 'nadie') + '</div><details' + (ab ? ' open' : '') + ' data-d="iq"><summary>Cambiar quién va siempre</summary><b>Para</b>' + selector('iPara', o.para) + '<b style="display:block;margin-top:10px">CC</b>' + selector('iCc', o.cc) +
    '<b style="display:block;margin:14px 0 6px">Si no está en la lista</b>' + campo({ k: 'inom', label: 'Nombre', ph: '' }, U.d.inom) + campo({ k: 'icor', label: 'Correo', tipo: 'email', ph: 'nombre@empresa.com' }, U.d.icor) + '<div class="row" style="margin-top:10px"><button class="btn2" data-a="iPers" data-v="para">Añadir a Para</button><button class="btn2" data-a="iPers" data-v="cc">Añadir a CC</button></div>' +
    '<label class="f" style="margin-top:12px">Saludar a<input class="in" data-isal="1" value="' + esc(o.s) + '" placeholder="Nadie en concreto"></label></details><div><b>Asunto:</b> ' + esc(o.asunto) + '</div><div class="mail">' + esc(o.texto) + '</div></div>';
  return h + aviso() + '<button class="btn" data-a="iOut">Abrir en Outlook</button>';
}
function ivCfg() {
  return '<p>Quita los que no quieras controlar o cambia cada cuánto vienen.</p>' + inf().lista.map((x, i) => '<div class="card"><label class="f">Nombre<input class="in" data-il="' + i + '" data-k="n" value="' + esc(x.n) + '"></label><div class="row"><label class="f">Cada cuánto<select class="in" data-il="' + i + '" data-k="cada">' + CADA.map((c) => '<option value="' + c[0] + '"' + (+x.cada === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select></label><label class="f">Lo manda<select class="in" data-il="' + i + '" data-k="prov">' + Object.keys(PROV).map((p) => '<option value="' + p + '"' + (x.prov === p ? ' selected' : '') + '>' + PROV[p] + '</option>').join('') + '</select></label></div><div class="chips">' + chip('iOn', i, x.on ? 'Se controla' : 'No se controla', x.on) + '</div></div>').join('') + '<button class="btn2" data-a="iMas">Añadir otro informe</button><button class="btn" data-a="inf">Listo</button>';
}
function ivServ() {
  const hoy = iso(new Date());
  return '<p>Apunta el día que vinieron. Va también al organigrama.</p>' + SERV.map((s) => {
    const p = proxima(s), l = inf().serv[s[0]].slice().sort().reverse();
    return '<div class="card"><h2>' + esc(s[1]) + '</h2><div class="small">' + s[4] + '</div>' + (p ? '<div class="e ' + (p.t < hoy ? 'no' : 'si') + '">' + (p.t < hoy ? 'Tocaba el ' : 'La próxima, el ') + fes(p.t) + '</div>' : '') + l.map((f) => '<div class="row" style="align-items:center"><span>' + fes(f) + '</span><button class="btn3 del" data-a="iQs" data-v="' + s[0] + ' ' + f + '">Quitar</button></div>').join('') + '<label class="f">Fecha<input class="in" type="date" data-c="s' + s[0] + '" value="' + (U.d['s' + s[0]] || '') + '"></label><button class="btn2" data-a="iPs" data-v="' + s[0] + '">Apuntar</button></div>';
  }).join('') + aviso();
}

/* ---------- acciones ---------- */
const mal = (t) => { U.aviso = t; pinta(); const e = $('main [role=alert]'); if (e) e.scrollIntoView({ block: 'center' }); };
const AI = {
  inf: () => { U.d = {}; U.mes = U.mes || hoyMes(); inf().lista = inf().lista.filter((x) => x.n.trim()); guardar(); irV('inf'); },
  iMes: (k) => { U.mes = k; U.d = {}; irV('inf'); }, iPaso: (n) => { U.mes = masMes(U.mes, +n); U.aviso = ''; pinta(true); },
  iMete: () => { $('#finf').value = ''; $('#finf').click(); }, iDet: (i) => { U.inf = i; U.d = {}; irV('idet'); },
  iRec: (p) => { U.prov = p; U.d = {}; irV('irec'); }, iCfg: () => irV('icfg'), iServ: () => { U.d = {}; U.mes = U.mes || hoyMes(); irV('iserv'); },
  iMaq: (x) => { const p = x.split(' '); alterna(U.cola[+p[0]].maq, p[1]); pinta(); },
  iFuera: (i) => { U.cola.splice(+i, 1); if (U.cola.length) pinta(); else AI.inf(); },
  iArch: async () => {
    const q = U.cola, m = q.find((x) => !x.id || !x.fecha || (x.id === 'fs' && !x.maq.length));
    if (m) return mal((!m.id ? 'Elige qué informe es: ' : !m.fecha ? 'Falta la fecha de: ' : 'Marca qué está fuera de servicio en: ') + m.n);
    const v = q.map((x) => x.id + x.fecha.slice(0, 7)).filter((x) => !x.startsWith('fs'));
    if (new Set(v).size < v.length) return mal('Hay dos archivos del mismo informe y del mismo mes. Quita uno.');
    let ult = '', n = 0;
    try {
      while (q.length) { const x = q[0], k = x.fecha.slice(0, 7); if (x.id === 'fs') { for (const y of x.maq) if (!apunte(k, y) || apunte(k, y).e !== 'OK') await archiva(k, y, { e: 'FS', f: x.fecha, n: x.n }, x.b); } else await archiva(k, x.id, { e: 'OK', f: x.fecha, n: x.n }, x.b); if (k > ult) ult = k; q.shift(); n++; }
    } catch (e) { return mal('No he podido guardar los que quedan aquí. Puede que no haya sitio en el móvil.'); }
    U.mes = ult; AI.inf(); toast(n > 1 ? n + ' archivados.' : 'Archivado.');
  },
  iSin: (e) => { const k = U.mes, f = U.d.ifecha || ''; if (f && f.slice(0, 7) !== k) return mal('Esa fecha no es de ' + nMes(k).toLowerCase() + '.'); if (e === 'OK' && !f) return mal('Pon la fecha de la revisión.'); const d = inf(); d.m[k] = d.m[k] || {}; d.m[k][U.inf] = { e, f: f || k, n: '', pdf: false }; delete lavs(k)[U.inf]; guardar(); AI.inf(); },
  iQuita: async () => { const k = U.mes; if (!confirm('¿Quitar ' + infDe(U.inf).n + ' de ' + nMes(k).toLowerCase() + '? Si tenía PDF, se borra de la app.')) return; try { await quitaPdf(k, U.inf); } catch (e) { /* no había PDF */ } delete inf().m[k][U.inf]; delete lavs(k)[U.inf]; if (!Object.keys(inf().m[k]).length) delete inf().m[k]; guardar(); AI.inf(); },
  iPdf: async () => { const b = await damePdf(U.mes, U.inf).catch(() => null); if (!b) return mal('El PDF ya no está en este aparato.'); bajar(nombrePdf(U.mes, U.inf), new Blob([b], { type: 'application/pdf' })); },
  iUsa: async () => { const v = DB.vados, k = U.mes; if (v && v.mes && mk(v.anio, MESES.indexOf(v.mes) + 1) === k) return AV.vados(); const b = await damePdf(k, 'vados').catch(() => null); if (!b) return mal('El PDF ya no está en este aparato.'); AV.vados(); cargaPdf(new File([b], apunte(k, 'vados').n || 'vados.pdf', { type: 'application/pdf' })); },
  iZip: async () => {
    const k = U.mes, z = new JSZip(), sin = []; let n = 0;
    for (const id of Object.keys(inf().m[k] || {})) if (apunte(k, id).pdf) { const b = await damePdf(k, id).catch(() => null); if (b) { z.file(nombrePdf(k, id), b); n++; } else sin.push(infDe(id).n); }
    if (!n) return mal('Los PDF de este mes ya no están en este aparato.');
    if (sin.length) mal('Ya no están en este aparato: ' + sin.join(', ') + '.');
    bajar('INFORMES ' + k.slice(5) + '. ' + MESES[+k.slice(5) - 1] + ' ' + k.slice(0, 4) + '.zip', await z.generateAsync({ type: 'blob', mimeType: 'application/zip' }));
  },
  iPonOrg: () => { $('#forg').value = ''; $('#forg').click(); },
  iOrg: async () => { try { const o = await rellenaOrg(U.mes.slice(0, 4)); await bajar(o.n, o.x); } catch (e) { mal('No he podido rellenar el organigrama.'); } },
  iPara: (i) => { const r = inf().rec[U.prov]; alterna(r.para, i); r.cc = r.cc.filter((x) => !r.para.includes(x)); guardar(); U.d.iq = true; pinta(); },
  iCc: (i) => { const r = inf().rec[U.prov]; alterna(r.cc, i); r.para = r.para.filter((x) => !r.cc.includes(x)); guardar(); U.d.iq = true; pinta(); },
  iPers: (d) => {
    const n = (U.d.inom || '').trim(), e = (U.d.icor || '').trim().replace(/^.*<([^>]+)>.*$/, '$1').replace(/^smtp:/i, ''), r = inf().rec[U.prov];
    if (!n) return mal('Falta el nombre.'); if (!esCorreo(e)) return mal('Ese correo no está bien escrito.');
    let p = DB.contactos.find((x) => plano(x.nombre) === plano(n)); if (p) p.correo = e; else { p = { id: nid(), nombre: n, correo: e, puesto: '', nota: '' }; DB.contactos.push(p); }
    r.para = r.para.filter((x) => x !== p.id); r.cc = r.cc.filter((x) => x !== p.id); r[d].push(p.id); guardar(); U.d.inom = U.d.icor = ''; U.d.iq = true; U.aviso = ''; pinta(); toast(n + ', guardado.');
  },
  iOut: () => {
    const o = correoRec(); if (!o.para.some((x) => esCorreo((contacto(x) || {}).correo))) return mal('Nadie de "Para" tiene el correo puesto.');
    DB.pendiente = { nombre: 'Reclamar informes', tipo: 'Informes', color: '#1E7A46', para: nombres(o.para), cc: nombres(o.cc), asunto: o.asunto, texto: o.texto, que: o.l.map((x) => x.n).join('\n'), espera: false, inf: o.l.map((x) => U.mes + '|' + x.id) };
    guardar(); pinta(true); irA(enlace(o, true));
  },
  iOn: (i) => { const x = inf().lista[+i]; x.on = !x.on; guardar(); pinta(); },
  iMas: () => { inf().lista.push({ id: nid(), n: '', prov: 'div', cada: 1, on: true }); pinta(); const e = document.querySelectorAll('[data-il][data-k=n]'); e[e.length - 1].focus(); },
  iPs: (s) => { const f = U.d['s' + s]; if (!f) return mal('Pon la fecha.'); const l = inf().serv[s]; if (!l.includes(f)) l.push(f); U.d['s' + s] = ''; U.aviso = ''; guardar(); pinta(); toast('Apuntado.'); },
  iQs: (x) => { const p = x.split(' '), d = inf().serv; d[p[0]] = d[p[0]].filter((f) => f !== p[1]); guardar(); pinta(); }
};
function reclamado(l) { l.forEach((x) => { (inf().recl[x] = inf().recl[x] || []).push(iso(new Date())); }); U.mes = l[0].slice(0, 7); guardar(); AI.inf(); }
document.addEventListener('input', (e) => {
  const s = e.target.dataset, v = e.target.value;
  if (s.isal) { inf().rec[U.prov].sal = v; guardar(); const m = $('main .mail'); if (m) m.textContent = correoRec().texto; }
  if (s.il) { const x = inf().lista[+s.il]; x[s.k] = s.k === 'cada' ? +v : v; guardar(); }
});
document.addEventListener('change', (e) => {
  const t = e.target, s = t.dataset;
  if (t.id === 'finf') return meteInformes(t.files);
  if (t.id === 'forg') return cargaOrg(t.files[0]);
  if (s.ic) { const x = U.cola[+s.ic]; x[s.k] = t.value; x.duda = false; U.aviso = ''; pinta(); }
});

/* ---------- incidencias de las lavadoras ---------- */
/* id, cómo se escribe, sección a la que se manda */
const LAV = [['cam', 'lavadora de camales', 'matadero'], ['jumc', 'lavadora de jumbos China', 'matadero'], ['bal1', 'lavadora de baldes CS1', 'despiece'], ['jum1', 'lavadora de jumbos CS1', 'despiece'], ['pal', 'lavadora de palets CS1', 'despiece'], ['cuch', 'lavadora de cuchillos y guantes', 'despiece'], ['jum3', 'lavadora de jumbos CS3', 'cs3']];
const lavDe = (id) => LAV.find((x) => x[0] === id);
const lavs = (k) => { const d = inf(); d.lav = d.lav || {}; d.lavEnv = d.lavEnv || {}; return d.lav[k] || {}; };
const num = (t) => parseFloat(String(t).replace(',', '.'));
const coma = (n) => String(n).replace('.', ',');
/* Lee la hoja de "Lavado Automático" por la posición de cada dato y propone lo que no cuadra. null: no es esa hoja */
async function miraLavadora(buf) {
  const P = await import('./pdf-lector.js'); P.GlobalWorkerOptions.workerSrc = new URL('pdf-motor.js', location.href).href;
  const doc = await P.getDocument({ data: new Uint8Array(buf.slice(0)), verbosity: 0 }).promise, pg = await doc.getPage(1), H = pg.view[3], E = 595 / pg.view[2], F = [];
  (await pg.getTextContent()).items.filter((i) => i.str.trim()).forEach((i) => { const y = (H - i.transform[5]) * E, a = { x: i.transform[4] * E, w: i.width * E, t: i.str.trim() }, f = F.find((q) => Math.abs(q.y - y) < 3); if (f) f.i.push(a); else F.push({ y, i: [a] }); });
  await doc.destroy();
  F.sort((a, b) => a.y - b.y).forEach((f) => { f.i.sort((a, b) => a.x - b.x); let t = '', fin = null; f.i.forEach((a) => { if (fin !== null && a.x - fin > 1.5) t += ' '; t += a.t; fin = a.x + a.w; }); f.t = t; f.p = plano(t); });
  const en = (f, a, b) => f ? f.i.filter((q) => q.x + q.w / 2 >= a && q.x + q.w / 2 <= b).map((q) => q.t).join(' ') : '', y = (r) => (F.find((f) => r.test(f.p)) || {}).y;
  const yp = y(/^parametros/), ys = y(/^seguimiento/), yr = y(/^resultado/), yo = y(/^observaciones/);
  if (!F.some((f) => /lavado automatico/.test(f.p)) || !yp || !ys || !yr || !yo) return null;
  const pa = F.find((f) => f.y > yp && f.y < ys && /^lavado\b/.test(f.p)), me = F.find((f) => f.y > ys && f.y < yr && /^lavado\b/.test(f.p)), l = [];
  const fin = y(/^recibido|recibido por/) || 1e4;
  let obs = F.filter((f) => f.y > yo + 2 && f.y < fin - 4 && !/^elena|diversey:/.test(f.p)).map((f) => f.t).join(' ').replace(/\s+([.,])/g, '$1').replace(/\s+/g, ' ').trim();
  let que = obs.replace(/concentraci[óo]n[^.]*?dentro del rango[^.(]*(\([^)]*\))?\s*\.?/gi, '').replace(/funcionamiento aparentemente correcto\s*\.?/gi, '').trim();
  /* concentración y temperatura: lo medido contra lo que debería ser */
  const teo = (F.filter((f) => pa && Math.abs(f.y - pa.y) < 9).map((f) => en(f, 283, 337)).join(' ').split('(')[0].match(/\d+(?:[.,]\d+)?/g) || []).map(num), real = num(en(me, 148, 190)), T = num(en(pa, 338, 370)), t = num(en(me, 265, 305)), c = num(en(me, 208, 250)), cp = num(en(me, 322, 360));
  if (teo.length && !isNaN(real)) {
    const mn = Math.min(...teo), mx = Math.max(...teo), uno = mn === mx;
    if (real < (uno ? mn * 0.9 : mn) || real > (uno ? mx * 1.2 : mx)) { l.push('Concentración de producto al ' + coma(real) + ' %, cuando debería estar ' + (uno ? 'al ' + coma(mn) + ' %.' : 'entre el ' + coma(mn) + ' % y el ' + coma(mx) + ' %.')); que = que.replace(/concentraci[óo]n[^.]*?por (debajo|encima) del rango[^.]*\.?/gi, '').trim(); }
  }
  if (T && !isNaN(t) && t < T - 5) l.push('Temperatura del agua de lavado a ' + coma(t) + ' °C, cuando debería estar a ' + coma(T) + ' °C.');
  if (c && cp && Math.abs(cp - c) / c > 0.1 && !/conductiv/i.test(que)) l.push('El conductivímetro marca ' + coma(cp) + ' mS y se han medido ' + coma(c) + ' mS.');
  /* inspección de la máquina: + es correcto */
  const fi = F.find((f) => f.y > yp && f.y < ys && /bombas.*filtros/.test(f.p)), fl = F.find((f) => fi && f.y > fi.y + 3 && f.y < fi.y + 16 && /^lavadora/.test(f.p)), CO = { 1: 'suciedad', 2: 'incrustación', 3: 'fallo mecánico', 4: 'fallo eléctrico' };
  if (fi && fl) fl.i.forEach((a) => { const n = (a.t.match(/^[1-4]$/) || [])[0]; if (!n) return; const q = fi.i.filter((z) => !/inspecci/i.test(z.t)).sort((u, v) => Math.abs(u.x + u.w / 2 - a.x - a.w / 2) - Math.abs(v.x + v.w / 2 - a.x - a.w / 2))[0]; l.push(q.t + ': ' + CO[n] + '.'); });
  /* muestras lavadas */
  F.filter((f) => f.y > yr && f.y < yo && /^[1-5]\b/.test(f.t) && f.i[0].x < 160).forEach((f) => { const v = en(f, 215, 262), r = en(f, 345, 430); if (/^[1-3]$/.test(v)) l.push('Muestra ' + f.i[0].t + ': ' + { 1: 'sale con suciedad', 2: 'sale con tacto graso', 3: 'sale con defecto' }[v] + '.'); if (r && !/ausencia/i.test(r)) l.push('Muestra ' + f.i[0].t + ': residuo de detergente (' + r + ').'); });
  que = que.replace(/^[.\s]+/, ''); if (que) l.push(que);
  /* datos para la tabla del correo: nombre, debería, medido, lo que marca la máquina, si está mal */
  const tx = F.filter((f) => pa && Math.abs(f.y - pa.y) < 9).map((f) => en(f, 283, 337)).join(' ').replace(/\s+/g, ' '), ct = (tx.match(/\(\s*([\d.,]+)\s*ms/i) || F.filter((f) => pa && Math.abs(f.y - pa.y) < 9).map((f) => en(f, 428, 485)).join(' ').match(/([\d.,]+)\s*mS/i) || [])[1], pon = (n, u) => isNaN(n) ? '' : coma(n) + ' ' + u, dat = [];
  const pc = teo.length ? [...new Set([Math.min(...teo), Math.max(...teo)])].map(coma).join(' - ') + ' %' : '';
  if (!isNaN(real)) dat.push(['Concentración', pc, pon(real, '%'), '', l.some((q) => /^Concentraci/.test(q))]);
  if (!isNaN(c)) dat.push(['Conductividad', ct ? coma(num(ct)) + ' mS' : '', pon(c, 'mS'), pon(cp, 'mS'), false]);
  if (!isNaN(t)) dat.push(['Temperatura', pon(T, '°C'), pon(t, '°C'), pon(num(en(me, 380, 420)), '°C'), l.some((q) => /^Temperatura/.test(q))]);
  return { obs, l, dat };
}
/* El de cuchillos y guantes viene redactado: se buscan las frases que dicen que algo va mal y los datos de las muestras */
function miraCuchillos(L) {
  const t = L.filter((x) => !/^(christeyns espa|t \+34|certificado|feel our)/i.test(x)).join(' ').replace(/\s+/g, ' '), i = t.search(/1\.\s*Observaciones/i); if (i < 0) return null;
  const j = t.search(/2\.\s*Recomendaciones/i), ob = t.slice(i, j < 0 ? undefined : j), l = [], dat = [];
  const todos = (re, x) => { const o = []; let m; while ((m = re.exec(x))) o.push(m); return o; }, rango = (a) => { const mn = Math.min(...a), mx = Math.max(...a); return coma(mn) + (mx > mn ? ' - ' + coma(mx) : ''); };
  /* filas de las tablas: pantalla, portátil, consigna, real, temperatura que debe y que marca */
  const f = todos(/([\d.,]+)\s*[µμ]S\s+([\d.,]+)\s*mS\s+([\d.,]+)\s*-\s*([\d.,]+)\s+([\d.,]+)\s+(\d+)\s*±\s*(\d+)\s+(\d+)/g, ob).map((m) => ({ d: num(m[1].replace('.', '').replace(',', '.')) / 1000, p: num(m[2]), a: num(m[3]), b: num(m[4]), r: num(m[5]), T: +m[6], e: +m[7], t: +m[8] }));
  if (f.length) {
    const c = f.filter((x) => x.r < x.a || x.r > x.b), q = f.filter((x) => Math.abs(x.t - x.T) > x.e);
    if (c.length) l.push('Concentración de producto al ' + rango(c.map((x) => x.r)) + ' %, cuando debería estar entre el ' + coma(f[0].a) + ' % y el ' + coma(f[0].b) + ' %.');
    if (q.length) l.push('Temperatura de lavado a ' + rango(q.map((x) => x.t)) + ' °C, cuando debería estar a ' + f[0].T + ' ±' + f[0].e + ' °C.');
    dat.push(['Concentración', coma(f[0].a) + ' - ' + coma(f[0].b) + ' %', rango(f.map((x) => x.r)) + ' %', '', c.length > 0], ['Conductividad', '', rango(f.map((x) => x.p)) + ' mS', rango(f.map((x) => Math.round(x.d * 100) / 100)) + ' mS', false], ['Temperatura', f[0].T + ' ±' + f[0].e + ' °C', '', rango(f.map((x) => x.t)) + ' °C', q.length > 0]);
  }
  const pr = todos(/([\d.,]+)\s*bar\b/g, ob).map((m) => num(m[1])).filter((x) => x > 0), pm = (t.match(/presi[óo]n[^.]{0,30}superior a ([\d.,]+) bar/i) || [])[1];
  if (pr.length && pm) { const baja = Math.min(...pr) < num(pm); if (baja) l.push('Presión de lavado baja: ' + rango(pr) + ' bar, cuando debería estar por encima de ' + pm + ' bar.'); dat.push(['Presión', 'Más de ' + pm + ' bar', rango(pr) + ' bar', '', baja]); }
  const fr = ob.replace(/\bpH\s+(\d)/g, 'pH $1').split(/(?<=[a-záéíóúñ)])\.\s+(?=[A-ZÁÉÍÓÚ])|:\s+(?=Se )/).map((x) => x.trim()).filter(Boolean);
  const mete = (x) => { x = x.replace(/^[•\s]+/, ''); x = x[0].toUpperCase() + x.slice(1) + (/\.$/.test(x) ? '' : '.'); if (!l.includes(x)) l.push(x); };
  fr.forEach((x) => {
    const p = plano(x), ph = (x.match(/pH\s*(\d+(?:\s*-\s*\d+)?)/i) || [])[1];
    if (/aclarado/.test(p) && ph && /elevado|incorrecto/.test(p)) return mete('Aclarado incorrecto: pH ' + ph.replace(/\s/g, '') + ' en guantes y cuchillos');
    if (/limpieza/.test(p) && /no es correcta/.test(p)) return mete('La limpieza de los guantes y cuchillos no es correcta');
    if (/obstruid/.test(p)) return mete('Las boquillas o tuberías de paso de agua pueden estar obstruidas');
    if (/perder agua|pierde|fuga|deteriorad|averi|rot[oa]\b|fallo|incorrect|no funciona/.test(p)) mete(x);
  });
  return { obs: 'Informe de Christeyns, con ' + (f.length || 'varias') + ' muestras. Trae también recomendaciones: míralas en el PDF.', l, dat };
}
async function preparaLav(k) {
  const d = inf(); lavs(k); let pinto = false;
  for (const x of LAV) {
    const a = apunte(k, x[0]); if (d.lav[k] && d.lav[k][x[0]]) continue;
    if (!a || a.e === 'NH') continue;
    const r = { obs: '', inc: '', sap: '', est: '', rev: true };
    if (a.e === 'FS') { r.obs = 'Fuera de servicio, según el aviso del ' + largo(a.f) + '.'; r.inc = 'Está fuera de servicio.'; }
    else if (!a.pdf) r.obs = 'No hay PDF. Míralo tú.';
    else {
      if (!pinto) { U.leyendo = 'Leyendo las lavadoras…'; irV('ilav'); pinto = true; await espera(20); }
      let m = null; try { const b = await damePdf(k, x[0]); m = x[0] === 'cuch' ? miraCuchillos(await textoPdf(b, 20)) : await miraLavadora(b); } catch (e) { m = null; }
      if (!m) r.obs = 'No sé leer este informe. Míralo tú.'; else { r.obs = m.obs; r.dat = m.dat; r.inc = m.l.join('\n'); if (!m.l.length) { r.rev = false; r.est = 'OK'; } }
    }
    d.lav[k] = d.lav[k] || {}; d.lav[k][x[0]] = r;
  }
  U.leyendo = ''; guardar();
}
const lavPend = (k, s) => LAV.filter((x) => (!s || x[2] === s) && lavs(k)[x[0]] && !lavs(k)[x[0]].est);
const lavMal = (k, s) => LAV.filter((x) => (!s || x[2] === s) && (lavs(k)[x[0]] || {}).est === 'NO');
const lavSecs = () => SECC.filter((s) => LAV.some((x) => x[2] === s[0]));
const mayus = (t) => t[0].toUpperCase() + t.slice(1);
const lavFrase = (r) => { const t = r.inc.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => /[.!?]$/.test(x) ? x : x + '.').join(' '), s = medida(r.sap); return (t + (s ? ' ' + s + (/[.!?]$/.test(s) ? '' : '.') : '')).trim(); };
function correoLav() {
  const k = U.mes, s = U.sec, c = secCorreo(s) || { para: [], cc: [] }, l = lavMal(k, s), mes = nMes(k).toLowerCase(), d = lavs(k), n = SECC.find((x) => x[0] === s)[1], q = l.map((x) => mayus(x[1]));
  const a = saludo() + '\n\nOs comunico incidencias en ' + (q.length > 1 ? q.slice(0, -1).join(', ') + ' y ' + q[q.length - 1] : q[0]) + ', detectadas por ' + [l.some((x) => x[0] !== 'cuch') ? 'Diversey' : '', l.some((x) => x[0] === 'cuch') ? 'Christeyns' : ''].filter(Boolean).join(' y ') + ', correspondientes a la revisión del mes de ' + mes + '.', z = 'Un saludo.\n' + DB.firma;
  return { l, n, a, z, para: c.para, cc: c.cc || [], asunto: 'Incidencias ' + (l.length === 1 ? l[0][1] : 'lavadoras ' + n) + ' ' + mes + ' ' + k.slice(0, 4), hueco: a + '\n\n\n\n' + z,
    texto: a + '\n\n' + l.map((x) => mayus(x[1]) + '.\n' + lavFrase(d[x[0]])).join('\n\n') + '\n\n' + z };
}
/* lo que se pega: cada lavadora con su tabla de datos y su incidencia */
function lavHtml() {
  const d = lavs(U.mes), B = 'border:1px solid #999999;padding:4px 8px;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;background-color:#FFFFFF;', P = '<p style="font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;margin:10px 0">';
  return lavMal(U.mes, U.sec).map((x) => {
    const r = d[x[0]], t = (r.dat || []).map((f) => '<tr>' + f.map((c, i) => '<td style="' + B + (i ? 'text-align:center;' : '') + (i === 2 && f[4] ? 'font-weight:bold;color:#C00000;' : '') + '">' + (i < 4 ? esc(c) || '-' : '') + '</td>').slice(0, 4).join('') + '</tr>').join('');
    return P + '<b>' + esc(mayus(x[1])) + '.</b></p>' + (t ? '<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse"><tbody><tr>' + ['', 'Debería', 'Medido', 'Lectura de la máquina'].map((c) => '<td bgcolor="#DCE6F1" style="' + B + 'font-weight:bold;text-align:center;background-color:#DCE6F1">' + (c || '&nbsp;') + '</td>').join('') + '</tr>' + t + '</tbody></table>' : '') + P + esc(lavFrase(r)) + '</p>';
  }).join('');
}
function lavEntrada(k) {
  const hay = LAV.some((x) => apunte(k, x[0]) && apunte(k, x[0]).e !== 'NH'); if (!hay) return '';
  const nuevas = LAV.some((x) => { const a = apunte(k, x[0]); return a && a.e !== 'NH' && !lavs(k)[x[0]]; }), p = lavPend(k).length, m = lavMal(k).length;
  return '<h2>Incidencias</h2><button class="paso" data-a="iLav"><span><b>Lavadoras</b><small>' + (nuevas ? 'Hay informes sin mirar' : p ? (p > 1 ? 'Faltan ' : 'Falta ') + p + ' por revisar' : m ? m + ' con incidencia' : 'Sin incidencias') + '</small></span><span class="ir">Revisar</span></button>';
}
function ivLav() {
  if (U.leyendo) return '<div class="card"><h2>' + esc(U.leyendo) + '</h2><p>Tarda unos segundos.</p></div>';
  const k = U.mes, d = lavs(k), a = LAV.filter((x) => d[x[0]] && d[x[0]].rev), b = LAV.filter((x) => d[x[0]] && !d[x[0]].rev), q = lavPend(k).length;
  const ficha = (x) => { const r = d[x[0]], bt = (e, t, c) => '<button class="' + (r.est === e ? c : '') + '" aria-pressed="' + (r.est === e) + '" data-a="iLe" data-v="' + x[0] + ' ' + e + '">' + t + '</button>';
    return '<div class="vado" style="border-left-color:' + (r.rev ? '#FFC000' : '#1E7A46') + '"><div><b>' + esc(infDe(x[0]).n) + '</b></div><div class="small">Informe: ' + esc(r.obs || 'sin observaciones') + '</div>' + (r.rev && r.inc && !r.est ? '<div style="white-space:pre-line"><b>Lo que no cuadra:</b>\n' + esc(r.inc) + '</div>' : '') + '<div class="op">' + bt('OK', 'Sin incidencia', 'ok') + bt('NO', 'Incidencia', 'no') + '</div>' +
      (r.est === 'NO' ? '<label class="f">Incidencia<textarea class="in" rows="4" data-lv="' + x[0] + '" data-k="inc">' + esc(r.inc) + '</textarea></label><label class="f">Aviso SAP<input class="in" data-lv="' + x[0] + '" data-k="sap" value="' + esc(r.sap) + '" placeholder="Número, u otra medida"></label>' : '') + '</div>'; };
  let h = '<p><b>' + nMes(k) + ' ' + k.slice(0, 4) + '. ' + (q ? (q > 1 ? 'Faltan ' : 'Falta ') + q + ' por revisar.' : 'Todo revisado.') + '</b> Lo que pongas se queda guardado.</p>' + a.map(ficha).join('');
  if (b.length) h += '<details' + (U.d.lb ? ' open' : '') + ' data-d="lb"><summary>Ver las que están bien (' + b.length + ')</summary><div style="display:flex;flex-direction:column;gap:12px">' + b.map(ficha).join('') + '</div></details>';
  return h + aviso() + '<h2>Mandar a cada sección</h2>' + lavSecs().map((s) => { const f = lavPend(k, s[0]).length, m = lavMal(k, s[0]).length, t = f ? (f > 1 ? 'Faltan ' : 'Falta ') + f + ' por revisar' : m ? m + ' con incidencia' : 'Sin incidencias, no se manda', ev = inf().lavEnv[k + '|' + s[0]];
    return !f && m ? '<button class="paso" data-a="iLm" data-v="' + s[0] + '"><span><b>' + s[1] + '</b><small>' + t + '</small></span><span class="' + (ev ? 'hecho">Enviado' : 'ir">Mandar') + '</span></button>' : '<div class="paso" style="border-color:#A9BACB"><span><b>' + s[1] + '</b><small>' + t + '</small></span></div>'; }).join('');
}
function ivLmail() {
  if (DB.pendiente) return '';
  const o = correoLav(), sin = [...new Set(o.para.concat(o.cc))].map(contacto).filter((x) => x && !esCorreo(x.correo));
  let h = sin.length ? '<div class="warn" style="display:flex;flex-direction:column;gap:10px"><span>Falta el correo de ' + (sin.length > 1 ? 'estas personas' : 'esta persona') + '. Ponlo aquí y se queda grabado. Si lo dejas vacío, no le llegará.</span>' + sin.map((x) => campo({ k: 'correo', label: x.nombre, tipo: 'email', ph: 'nombre@empresa.com' }, x.correo, 'data-co="' + x.id + '"')).join('') + '</div>' : '';
  h += '<div class="card"><div><b>Para:</b> ' + (esc(nombres(o.para).join(', ')) || 'nadie todavía') + '</div><div><b>CC:</b> ' + (esc(nombres(o.cc).join(', ')) || 'nadie') + '</div><details' + (U.d.vq || !o.para.length ? ' open' : '') + ' data-d="vq"><summary>Cambiar quién va siempre a ' + esc(o.n) + '</summary><p class="small">Son los mismos de las demás incidencias de ' + esc(o.n) + ', también los vados.</p><b>Para</b>' + selector('vPara', o.para) + '<b style="display:block;margin-top:10px">CC</b>' + selector('vCc', o.cc) + '</details><div><b>Asunto:</b> ' + esc(o.asunto) + '</div><div class="mail">' + esc(o.a) + '</div><div style="overflow-x:auto;background:#fff">' + lavHtml() + '</div><div class="mail" style="border:0;padding:0">' + esc(o.z) + '</div></div>';
  return h + aviso() + '<button class="btn" data-a="iLout" data-v="copia">Copiar las tablas y abrir Outlook</button><p class="small">En Outlook, toca el hueco que hay antes de "Un saludo", mantén pulsado y dale a Pegar.</p><button class="btn2" data-a="iLout" data-v="">Abrir Outlook sin tablas, solo con el texto</button>';
}
IV.ilav = ['Lavadoras', ivLav]; IV.ilmail = ['Mandar incidencia', ivLmail];
Object.assign(AI, {
  iLav: async () => { U.d = {}; await preparaLav(U.mes); irV('ilav'); },
  iLe: (x) => { const p = x.split(' '), r = lavs(U.mes)[p[0]]; r.est = r.est === p[1] ? '' : p[1]; if (r.est !== 'OK') r.rev = true; delete inf().lavEnv[U.mes + '|' + lavDe(p[0])[2]]; U.aviso = ''; guardar(); pinta(); },
  iLm: (s) => { U.sec = s; U.d = {}; irV('ilmail'); },
  iLout: async (cop) => {
    const o = correoLav(), d = lavs(U.mes), f = o.l.filter((x) => !d[x[0]].inc.trim() || !d[x[0]].sap.trim());
    if (!o.para.some((x) => esCorreo((contacto(x) || {}).correo))) return mal('Nadie de "Para" tiene el correo puesto.');
    if (f.length && !confirm('Falta la incidencia o el SAP en: ' + f.map((x) => infDe(x[0]).n).join(', ') + '. ¿Mandarlo así?')) return;
    if (cop) {
      const bl = (t, x) => new Blob([x], { type: t });
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': bl('text/html', lavHtml()), 'text/plain': bl('text/plain', o.l.map((x) => mayus(x[1]) + '.\n' + lavFrase(d[x[0]])).join('\n\n')) })]); toast('Copiado. Pégalo en el correo.'); }
      catch (e) { return mal('Este aparato no deja copiar las tablas. Usa el botón de abajo, que lleva solo el texto.'); }
    }
    DB.pendiente = { id: (secCorreo(U.sec) || {}).id, nombre: 'Lavadoras ' + o.n, tipo: 'Incidencias', color: '#24509C', para: nombres(o.para), cc: nombres(o.cc), asunto: o.asunto, texto: o.texto, que: o.l.map((x) => infDe(x[0]).n + ': ' + d[x[0]].inc.trim().replace(/\n/g, ' ') + ' ' + medida(d[x[0]].sap)).join('\n'), espera: false, lav: U.mes + '|' + U.sec };
    guardar(); pinta(true); irA(enlace(Object.assign({}, o, { texto: cop ? o.hueco : o.texto }), true));
  }
});
function lavEnviado(x) { lavs(x.slice(0, 7)); inf().lavEnv[x] = iso(new Date()); U.mes = x.slice(0, 7); U.d = {}; guardar(); irV('ilav'); }
document.addEventListener('input', (e) => { const s = e.target.dataset; if (s.lv) { lavs(U.mes)[s.lv][s.k] = e.target.value; delete inf().lavEnv[U.mes + '|' + lavDe(s.lv)[2]]; guardar(); } });

/* ---------- correos enviados: ¿están guardados en el ordenador? La app no puede verlo, lo marca él ---------- */
const sinPc = () => DB.registro.filter((r) => r.pc === false);
const pcBoton = () => { const l = sinPc(); return l.length ? '<button class="alerta ambar" data-a="pcVer"><b>' + (l.length > 1 ? l.length + ' correos' : '1 correo') + ' sin guardar en el ordenador</b><span>' + esc(l.slice(0, 3).map((r) => r.nombre).join(', ')) + (l.length > 3 ? '…' : '') + '</span></button>' : ''; };
IV.pc = ['Guardar en el ordenador', () => {
  const l = sinPc(); if (!l.length) return '<div class="card"><h2>Todo guardado</h2><p>No queda ningún correo pendiente.</p></div>';
  return '<p>Guarda cada correo enviado en PDF desde Outlook y márcalo aquí.</p>' + l.map((r) => '<div class="card"><b style="font-size:18px">' + esc(r.nombre) + '</b><div>' + esc(r.asunto) + '</div><div class="small">Enviado el ' + fes(r.fecha) + ' a las ' + r.hora + '</div><button class="btn2" data-a="pcSi" data-v="' + r.rid + '">Ya está guardado</button></div>').join('') + (l.length > 1 ? '<button class="btn" data-a="pcTodos">Ya están guardados los ' + l.length + '</button>' : '');
}];
Object.assign(AI, {
  pcVer: () => irV('pc'),
  pcSi: (i) => { const r = DB.registro.find((x) => x.rid === i); r.pc = true; guardar(); pinta(); },
  pcNo: (i) => { const r = DB.registro.find((x) => x.rid === i); r.pc = false; guardar(); pinta(); },
  pcTodos: () => { if (confirm('¿Marcar todos como guardados en el ordenador?')) { sinPc().forEach((r) => { r.pc = true; }); guardar(); pinta(); } }
});

/* Archivo que solo añade: gente nueva, direcciones que falten y quién va en cada sección. No borra nada más */
function anade(n) {
  const busca = (t) => DB.contactos.find((c) => plano(c.nombre).trim() === plano(t).trim()), id = {};
  n.contactos.forEach((x) => {
    let c = busca(x.nombre) || (x.antes ? busca(x.antes) : null);
    if (!c) { c = { id: nid(), nombre: x.nombre, correo: '', puesto: x.puesto || '', nota: '' }; DB.contactos.push(c); }
    if (x.correo && !esCorreo(c.correo)) c.correo = x.correo;
    id[x.nombre] = c.id;
  });
  const ids = (l) => (l || []).map((t) => id[t]).filter(Boolean);
  Object.keys(n.secciones || {}).forEach((s) => { let c = DB.correos.find((x) => x.tipo === 'Incidencias' && plano(x.nombre) === plano(s)); if (!c) { c = { id: nid(), tipo: 'Incidencias', nombre: s, origen: 'casa', para: [], cc: [], claves: '' }; DB.correos.push(c); } if (c) { c.para = ids(n.secciones[s].para); c.cc = ids(n.secciones[s].cc); } });
  (n.pedidos || []).forEach((p) => { if (DB.correos.some((x) => x.tipo === 'Pedidos' && plano(x.nombre) === plano(p.nombre))) return; DB.correos.push(Object.assign({}, p, { id: nid(), tipo: 'Pedidos', para: ids(p.para), cc: ids(p.cc) })); });
  Object.keys(n.reclamar || {}).forEach((p) => { inf().rec[p] = { para: ids(n.reclamar[p].para), cc: ids(n.reclamar[p].cc), sal: n.reclamar[p].saludar || null }; });
}
