'use strict';
/* Correos C.S. Aquí no hay ningún nombre ni dirección: los datos se cargan desde un archivo aparte y se guardan solo en el aparato. */
const CLAVE = 'correos-cs';
const VACIO = { v: 1, firma: '', sep: ',', contactos: [], correos: [], visitas: [], registro: [], pendiente: null, vados: null, excel: {}, inf: null };
let DB = leer();
let U = { tab: 'correos', id: null, vista: 'form', d: {}, q: '', tipo: 'Todos', desde: '', hasta: '', abierto: null, aviso: '' };

function leer() {
  try { return Object.assign({}, VACIO, JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch (e) { return Object.assign({}, VACIO); }
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(DB)); return true; } catch (e) { toast('No se ha podido guardar en este aparato.'); return false; }
}

/* ---------- utilidades ---------- */
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dos = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
const fes = (i) => i ? i.split('-').reverse().join('/') : '';
const plano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cifras = (t) => String(t == null ? '' : t).replace(/\D/g, '');
const miles = (t) => cifras(t).replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const anio = () => new Date().getFullYear();
const contacto = (id) => DB.contactos.find((c) => c.id === id);
const correo = (id) => DB.correos.find((c) => c.id === id);
const nombres = (ids) => ids.map((i) => contacto(i)).filter(Boolean).map((c) => c.nombre);
const ordenados = () => DB.contactos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const esCorreo = (t) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(t || '');
const saludo = () => { const h = new Date().getHours(); return h >= 6 && h < 14 ? 'Buenos días.' : h >= 14 && h < 21 ? 'Buenas tardes.' : 'Buenas noches.'; };
let tt;
function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => { e.style.display = 'none'; }, 4500); }
function fechaEntrega(dias) {
  const d = new Date(); d.setDate(d.getDate() + dias);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return iso(d);
}

/* ---------- dibujos ---------- */
const DIB = {
  cisterna: '<svg aria-hidden="true" width="92" height="50" viewBox="0 0 92 50" fill="currentColor"><rect x="2" y="8" width="60" height="26" rx="13"/><path d="M66 14h13l9 11v13H66z"/><circle cx="18" cy="41" r="7"/><circle cx="46" cy="41" r="7"/><circle cx="76" cy="41" r="7"/><path d="M2 33h86v4H2z"/></svg>',
  lista: '<svg aria-hidden="true" width="60" height="50" viewBox="0 0 60 50" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M4 9l5 5 8-9M4 26l5 5 8-9M4 43l5 5 8-9M28 9h28M28 26h28M28 43h28"/></svg>',
  garrafa: '<svg aria-hidden="true" width="50" height="50" viewBox="0 0 50 50" fill="currentColor"><path fill-rule="evenodd" d="M10 14L20 6h20a5 5 0 0 1 5 5v33a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V24zM24 12v7h14v-7z"/><rect x="7" y="4" width="10" height="7" transform="rotate(-39 12 8)"/></svg>',
  bidon: '<svg aria-hidden="true" width="44" height="50" viewBox="0 0 44 50" fill="currentColor"><rect x="4" y="2" width="36" height="46" rx="4"/><path d="M0 15h44v4H0zM0 31h44v4H0z"/></svg>',
  ropa: '<svg aria-hidden="true" width="32" height="30" viewBox="0 0 32 30" fill="#C8322B"><path d="M10 1c2 4 10 4 12 0l9 5-4 8-4-2v17H9V12l-4 2-4-8z"/></svg>'
};
function matasellos() {
  const d = new Date(), m = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'][d.getMonth()];
  return '<svg aria-hidden="true" width="128" height="60" viewBox="0 0 132 62" fill="none" stroke="#1B2A4A" stroke-width="1.6"><circle cx="31" cy="31" r="28"/><circle cx="31" cy="31" r="19"/><path d="M62 18c8-6 14 6 22 0s14 6 22 0 14 6 22 0M62 31c8-6 14 6 22 0s14 6 22 0 14 6 22 0M62 44c8-6 14 6 22 0s14 6 22 0 14 6 22 0"/><g text-anchor="middle" font-size="10" font-weight="700" fill="#1B2A4A" stroke="none"><text x="31" y="29">' + d.getDate() + ' ' + m + '</text><text x="31" y="41">' + d.getFullYear() + '</text></g></svg>';
}

/* ---------- montar el correo ---------- */
function plantilla(c) { return c.plantillas && U.d.pl >= 0 ? c.plantillas[U.d.pl] : null; }
function camposDe(c) {
  if (c.tipo !== 'Incidencias') return c.campos || [];
  const p = plantilla(c);
  return p ? p.campos : [{ k: 'asunto', label: 'Asunto', ph: 'Incidencia en ' + c.nombre }, { k: 'texto', label: '¿Qué ha pasado?', tipo: 'area', ph: 'Escribe o dicta la incidencia', req: 'Falta contar qué ha pasado.' }];
}
function cuadra(f) {
  /* espacio de cifra (2007) y de punto (2008): ocupan lo mismo que una cifra y un punto */
  const n = f.replace(/\D/g, '').length;
  return f + '\u2007'.repeat(Math.max(0, 4 - n)) + (f.includes('.') ? '' : '\u2008');
}
function montar(c) {
  const d = U.d, m = { saludo: saludo(), firma: DB.firma, año: anio(), numero: (c.numeros || {})[anio()] || '' };
  (c.datos || []).forEach((x) => { m[x.k] = x.v; });
  let asunto = c.asunto || '', texto = c.texto || '', que = '';
  camposDe(c).forEach((f) => { const v = d[f.k] || ''; m[f.k] = f.tipo === 'num' ? miles(v) : f.tipo === 'date' ? fes(v) : v.trim(); });
  if (c.clase === 'productos') {
    const L = '―'.repeat(16);
    const ped = c.productos.filter((p) => +d.cant[p.n]);
    m.productos = L + '\n' + ped.map((p) => p.n + '\nFormato: ' + cuadra(p.f) + ' │ PEDIDO │\u00a0\u00a0\u00a0' + (+d.cant[p.n]) + '\n' + L).join('\n');
    que = ped.map((p) => p.n + ': ' + (+d.cant[p.n])).join('\n');
  } else if (c.clase === 'visita') {
    const v = d.quien, emp = [...new Set(v.map((x) => x.empresa.trim()))].filter(Boolean);
    const f = new Date(d.dia + 'T12:00');
    m.dialargo = f.toLocaleDateString('es-ES', { weekday: 'long' }) + ' día ' + f.getDate() + ' de ' + f.toLocaleDateString('es-ES', { month: 'long' });
    m.empresas = emp.length > 1 ? emp.slice(0, -1).join(', ') + ' y ' + emp[emp.length - 1] : emp[0] || '';
    m.le = v.length > 1 ? 'les' : 'le';
    m.visitantes = v.map((x) => '➤ Empresa: ' + x.empresa.trim() + '\n➤ Nombre: ' + x.nombre.trim() + '\n➤ Talla calzado: ' + x.calzado.trim() + '\n➤ Talla ropa: ' + x.ropa.trim() + (x.nota && x.nombre.trim() === x.orig ? ' (' + x.nota + ')' : '')).join('\n\n');
    que = v.map((x) => x.nombre.trim()).join(', ') + '\n' + fes(d.dia) + ' a las ' + d.hora;
  } else if (c.tipo === 'Incidencias') {
    const p = plantilla(c);
    asunto = p ? p.asunto : (d.asunto || '').trim() || 'Incidencia en ' + c.nombre;
    texto = p ? p.texto : '{saludo}\n\n{texto}\n\nUn saludo.\n{firma}';
    que = asunto;
  } else {
    const lin = (c.campos || []).filter((f) => f.linea && +cifras(d[f.k]));
    m.lineas = lin.map((f) => f.linea.replace('{n}', miles(d[f.k]) + (+cifras(d[f.k]) === 1 ? ' unidad' : ' unidades'))).join('\n');
    que = lin.length ? m.lineas : (c.campos || []).map((f) => miles(d[f.k]) + ' ' + (f.unidad || '')).join(', ');
  }
  const pon = (t) => t.replace(/\{([a-zñ]+)\}/g, (x, k) => k in m ? m[k] : x).replace(/\n{3,}/g, '\n\n').trim();
  return { asunto: pon(asunto), texto: pon(texto), que };
}
function falta(c) {
  const d = U.d;
  for (const f of camposDe(c)) {
    const v = f.tipo === 'num' ? +cifras(d[f.k]) : (d[f.k] || '').trim();
    if (f.req && !v) return f.req;
  }
  if (c.alguno && !(c.campos || []).some((f) => +cifras(d[f.k]))) return c.alguno;
  if (c.clase === 'productos' && !c.productos.some((p) => +d.cant[p.n])) return 'Pon la cantidad de algún producto.';
  if (c.clase === 'visita') {
    if (!d.quien.length) return 'Elige quién viene.';
    if (d.quien.some((x) => !x.nombre.trim() || !x.empresa.trim() || !x.ropa.trim() || !x.calzado.trim())) return 'Faltan datos de alguna visita.';
  }
  if (c.numeros && !c.numeros[anio()]) return 'Falta el número de pedido de ' + anio() + '.';
  if (!d.para.length) return 'No va a nadie. Elige al menos una persona en "Para".';
  return '';
}

/* ---------- abrir en Outlook ---------- */
function enlace(o, conTexto) {
  const dirs = (ids) => ids.map((i) => (contacto(i) || {}).correo).filter(esCorreo).map((x) => encodeURIComponent(x).replace(/%40/g, '@')).join(DB.sep === ';' ? ';' : ',');
  const p = [], cc = dirs(o.cc);
  if (cc) p.push('cc=' + cc);
  p.push('subject=' + encodeURIComponent(o.asunto));
  if (conTexto) p.push('body=' + encodeURIComponent(o.texto.replace(/\n/g, '\r\n')));
  return 'mailto:' + dirs(o.para) + '?' + p.join('&');
}
let irA = (u) => { location.href = u; };
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } a.remove(); return ok;
  }
}
async function abrirCorreo() {
  const c = correo(U.id), m = montar(c), o = { para: U.d.para, cc: U.d.cc, asunto: m.asunto, texto: m.texto };
  let u = enlace(o, true);
  const pc = /Windows|Macintosh|X11/.test(navigator.userAgent) && !('ontouchend' in document);
  DB.pendiente = { id: c.id, nombre: c.nombre, tipo: c.tipo, color: c.color || '#1B2A4A', para: nombres(o.para), cc: nombres(o.cc), asunto: o.asunto, texto: o.texto, que: m.que, espera: !!c.confirma };
  guardar();
  if (pc && u.length > 1900) {
    /* Windows corta los enlaces largos: se copia el texto y se pega a mano */
    u = enlace(o, false);
    toast(await copiar(o.texto) ? 'El correo es largo: el texto ya está copiado. Pégalo en Outlook con Ctrl + V.' : 'El correo es largo: usa el botón "Copiar el texto" y pégalo en Outlook.');
  }
  pinta();
  irA(u);
}
function enviado(si) {
  const p = DB.pendiente; DB.pendiente = null;
  if (si && p) {
    const d = new Date();
    DB.registro.unshift(Object.assign({ rid: nid(), fecha: iso(d), hora: dos(d.getHours()) + ':' + dos(d.getMinutes()), llega: '', pc: false }, p));
    if (p.lav) return lavEnviado(p.lav);
    if (p.inf) return reclamado(p.inf);
    if (p.vado && DB.vados) { DB.vados.enviado[p.vado] = true; guardar(); return irV('venv'); }
    U = Object.assign(U, { tab: 'registro', id: null, tipo: 'Todos', desde: '', hasta: '', abierto: null });
  }
  guardar(); pinta();
}

/* ---------- pantallas ---------- */
function campo(f, v, extra) {
  const at = 'data-c="' + esc(f.k) + '" ' + (extra || '');
  if (f.tipo === 'area') return '<label class="f">' + esc(f.label) + '<textarea class="in" rows="' + (f.filas || 5) + '" placeholder="' + esc(f.ph) + '" ' + at + '>' + esc(v) + '</textarea></label>';
  const t = { date: 'type="date"', time: 'type="time"', num: 'type="text" inputmode="numeric"', email: 'type="email" autocapitalize="off" autocorrect="off"' }[f.tipo] || 'type="text"';
  return '<label class="f">' + esc(f.label) + '<input class="in" ' + t + ' value="' + esc(v) + '" placeholder="' + esc(f.ph) + '" ' + at + '></label>';
}
const chip = (a, v, t, on) => '<button class="chip' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" data-a="' + a + '" data-v="' + esc(v) + '">' + esc(t) + '</button>';
const selector = (accion, ids) => DB.contactos.length ? '<div class="chips">' + ordenados().map((c) => chip(accion, c.id, c.nombre, ids.includes(c.id))).join('') + '</div>' : '<p class="small">Todavía no hay nadie en Contactos.</p>';
const aviso = () => U.aviso ? '<p class="warn" role="alert">' + esc(U.aviso) + '</p>' : '';

function vInicio() {
  if (!DB.correos.length) return '<div class="card"><h2>Falta cargar tus datos</h2><p>Toca el botón y elige el archivo <b>mis-datos-correos.json</b>. Solo hay que hacerlo una vez en cada aparato.</p></div><button class="btn" data-a="cargar">Cargar mis datos</button>';
  const q = plano(U.q.trim());
  const ok = (c) => !q || q.split(/\s+/).every((w) => plano([c.nombre, c.tipo, c.claves, nombres(c.para || []).join(' ')].join(' ')).includes(w));
  const de = (t) => DB.correos.filter((c) => c.tipo === t && ok(c));
  const ped = de('Pedidos'), rop = de('Ropa'), inc = de('Incidencias');
  let h = '';
  if (ped.length) h += '<div class="stamps">' + ped.map((c) => '<button class="stamp" data-a="abrir" data-v="' + c.id + '"><span class="c" style="background:' + esc(c.color) + ';color:' + esc(c.tinta || '#fff') + '">' + (DIB[c.dibujo] || DIB.lista) + '<b>' + esc(c.nombre) + '</b></span></button>').join('') + '</div>';
  if (!q) h = ivBoton() + pcBoton() + h;
  if (!q || q.split(/\s+/).every((w) => 'vados del mes diversey excel sap incidencias'.includes(w))) h += vvBoton();
  if (!q || q.split(/\s+/).every((w) => 'informes del mes diversey organigrama satelites lavadora reclamar'.includes(w))) h += ivEntrada();
  h += rop.map((c) => '<button class="wide" data-a="abrir" data-v="' + c.id + '">' + DIB.ropa + esc(c.nombre) + '</button>').join('');
  if (inc.length || !q) h += '<h2>Incidencias</h2><div class="chips">' + inc.map((c) => '<button class="sec' + (c.origen === 'casa' ? ' own' : '') + '" data-a="abrir" data-v="' + c.id + '">' + esc(c.nombre) + '</button>').join('') + (q ? '' : '<button class="sec new" data-a="nueva">+ Nueva sección</button>') + '</div>' + (inc.length ? '<p class="small">Azul: de casa. Blanco: subcontratas.</p>' : '');
  return h || '<p>No hay ningún correo con ese nombre.</p>';
}
function vForm(c) {
  const d = U.d; let h = '';
  if (c.plantillas) h += '<div class="chips">' + c.plantillas.map((p, i) => chip('pl', i, p.nombre, d.pl === i)).join('') + chip('pl', -1, 'Otra cosa', d.pl === -1) + '</div>';
  if (c.clase === 'visita') {
    h += '<div class="f"><b>¿Quién viene?</b></div><div class="chips">' + DB.visitas.map((v) => chip('quien', v.id, v.nombre, d.quien.some((x) => x.id === v.id))).join('') + '<button class="chip" data-a="visitaNueva">+ Visita nueva</button></div>';
  }
  h += camposDe(c).map((f) => campo(f, d[f.k])).join('');
  if (c.clase === 'visita') h += d.quien.map((x, i) => '<div class="card"><div class="row"><b>' + esc(x.orig || 'Visita nueva') + '</b><button class="btn3 del" style="flex:0" data-a="quitaVisita" data-v="' + i + '">Quitar</button></div>' +
    [['nombre', 'Nombre'], ['empresa', 'Empresa'], ['ropa', 'Talla ropa'], ['calzado', 'Talla calzado']].map((f) => campo({ k: f[0], label: f[1] }, x[f[0]], 'data-vi="' + i + '"')).join('') +
    (x.orig ? '<p class="small">Si lo cambias aquí, vale solo para este correo.</p>' : '<button class="btn2" data-a="guardaVisita" data-v="' + i + '">Guardar para otras veces</button>') + '</div>').join('');
  if (c.clase === 'productos') h += '<div class="card" style="padding:0 12px;gap:0">' + c.productos.map((p) => '<div class="prod"><span class="n">' + esc(p.n) + '<small>Formato ' + esc(p.f) + '</small></span><button data-a="menos" data-v="' + esc(p.n) + '" aria-label="Quitar uno de ' + esc(p.n) + '">−</button><input inputmode="numeric" aria-label="Cantidad de ' + esc(p.n) + '" data-p="' + esc(p.n) + '" value="' + (d.cant[p.n] || '') + '" placeholder="0"><button data-a="mas" data-v="' + esc(p.n) + '" aria-label="Añadir uno de ' + esc(p.n) + '">+</button></div>').join('') + '</div>';
  if (c.numeros) h += c.numeros[anio()] ? '<p>Número de pedido ' + anio() + ': <b>' + esc(c.numeros[anio()]) + '</b></p>' : '<div class="warn">' + campo({ k: 'x', label: 'Falta el número de pedido de ' + anio() + '. Ponlo una vez y se queda grabado:', tipo: 'num' }, '', 'data-num="' + c.id + '" data-y="' + anio() + '"') + '</div>';
  h += '<div class="card"><div><b>Para:</b> ' + (esc(nombres(d.para).join(', ')) || 'nadie todavía') + '</div><div><b>CC:</b> ' + (esc(nombres(d.cc).join(', ')) || 'nadie') + '</div>' +
    '<details' + (d.abrePara ? ' open' : '') + ' data-d="abrePara"><summary>Cambiar "Para" solo en este correo</summary>' + selector('dPara', d.para) + '</details>' +
    '<details' + (d.abreCc ? ' open' : '') + ' data-d="abreCc"><summary>Poner gente en copia (CC)</summary>' + selector('dCc', d.cc) + '</details></div>';
  return h + aviso() + '<button class="btn" data-a="ver">Ver el correo</button><button class="btn2" data-a="editar">Editar datos y quién va siempre</button>';
}
function vVer(c) {
  const m = montar(c), d = U.d;
  const sin = [...new Set(d.para.concat(d.cc))].map(contacto).filter((x) => x && !esCorreo(x.correo));
  let h = '';
  if (sin.length && !DB.pendiente) h += '<div class="warn" style="display:flex;flex-direction:column;gap:10px"><span>A ' + (sin.length > 1 ? 'estas personas les falta' : 'esta persona le falta') + ' el correo. Ponlo aquí y se queda grabado. Si lo dejas vacío, no le llegará.</span>' + sin.map((x) => campo({ k: 'correo', label: x.nombre, tipo: 'email', ph: 'nombre@empresa.com' }, x.correo, 'data-co="' + x.id + '"')).join('') + '</div>';
  h += '<div class="card"><div><b>Para:</b> ' + esc(nombres(d.para).join(', ')) + '</div><div><b>CC:</b> ' + (esc(nombres(d.cc).join(', ')) || 'nadie') + '</div><div><b>Asunto:</b> ' + esc(m.asunto) + '</div><div class="mail">' + esc(m.texto) + '</div></div>';
  if (DB.pendiente) return h;
  return h + aviso() + '<button class="btn" data-a="outlook">Abrir en Outlook</button><button class="btn2" data-a="copiaTexto">Copiar el texto</button>';
}
function vEditar(c) {
  let h = '<label class="f">Nombre<input class="in" data-e="nombre" value="' + esc(c.nombre) + '"></label>';
  if (c.tipo === 'Incidencias') h += '<div class="chips">' + chip('origen', 'casa', 'De casa', c.origen === 'casa') + chip('origen', 'sub', 'Subcontrata', c.origen !== 'casa') + '</div>';
  if (c.numeros) h += campo({ k: 'x', label: 'Número de pedido de ' + anio(), tipo: 'num' }, c.numeros[anio()], 'data-num="' + c.id + '" data-y="' + anio() + '"');
  h += (c.campos || []).filter((f) => 'def' in f).map((f) => '<label class="f">' + esc(f.label) + ' que salen puestas<input class="in" inputmode="numeric" data-def="' + f.k + '" value="' + esc(f.def) + '"></label>').join('');
  h += (c.datos || []).map((x, i) => '<label class="f">' + esc(x.label) + (x.multi ? '<textarea class="in" rows="7" data-dato="' + i + '">' + esc(x.v) + '</textarea>' : '<input class="in" data-dato="' + i + '" value="' + esc(x.v) + '">') + '</label>').join('');
  h += '<h2>Va siempre en "Para"</h2>' + selector('ePara', c.para) + '<h2>Va siempre en copia (CC)</h2>' + selector('eCc', c.cc);
  if (c.clase === 'productos') h += '<h2>Productos</h2>' + c.productos.map((p, i) => '<div class="row"><input class="in" style="flex:3" aria-label="Producto" data-pn="' + i + '" value="' + esc(p.n) + '"><input class="in" style="flex:1;min-width:0" aria-label="Formato" data-pf="' + i + '" value="' + esc(p.f) + '"><button class="btn3 del" style="flex:0" data-a="quitaProd" data-v="' + i + '">Quitar</button></div>').join('') + '<button class="btn2" data-a="masProd">Añadir producto</button>';
  if (c.clase === 'visita') h += '<h2>Visitas guardadas</h2>' + DB.visitas.map((v) => '<div class="card">' + [['nombre', 'Nombre'], ['empresa', 'Empresa'], ['ropa', 'Talla ropa'], ['nota', 'Nota de la talla'], ['calzado', 'Talla calzado']].map((f) => '<label class="f">' + f[1] + '<input class="in" data-vg="' + v.id + '" data-k="' + f[0] + '" value="' + esc(v[f[0]]) + '"></label>').join('') + '<button class="btn3 del" data-a="borraVisita" data-v="' + v.id + '">Borrar esta visita</button></div>').join('');
  if (c.texto) h += '<details><summary>Cambiar el texto del correo</summary><p class="small" style="margin-bottom:8px">Lo que va entre llaves, como {numero}, lo rellena la app. No lo borres.</p><label class="f">Asunto<input class="in" data-e="asunto" value="' + esc(c.asunto) + '"></label><label class="f" style="margin-top:12px">Texto<textarea class="in" rows="16" data-e="texto">' + esc(c.texto) + '</textarea></label></details>';
  h += '<button class="btn" data-a="listo">Listo</button>';
  if (c.tipo === 'Incidencias') h += '<button class="btn3 del" data-a="borraSeccion">Borrar esta sección</button>';
  return h;
}
function vNueva() {
  const d = U.d;
  return '<label class="f">Nombre de la sección<input class="in" data-c="nombre" value="' + esc(d.nombre) + '"></label><div class="chips">' + chip('nOrigen', 'casa', 'De casa', d.origen === 'casa') + chip('nOrigen', 'sub', 'Subcontrata', d.origen === 'sub') + '</div><b>¿A quién va siempre? Lo puedes dejar para luego.</b>' + selector('dPara', d.para) + aviso() + '<button class="btn" data-a="creaSeccion">Guardar sección</button>';
}
function filtrados() {
  return DB.registro.filter((r) => (U.tipo === 'Todos' || r.tipo === U.tipo) && (!U.desde || r.fecha >= U.desde) && (!U.hasta || r.fecha <= U.hasta));
}
function vRegistro() {
  const l = filtrados();
  return '<div class="chips">' + ['Todos', 'Pedidos', 'Ropa', 'Incidencias', 'Informes'].map((t) => chip('tipo', t, t, U.tipo === t)).join('') + '</div><div class="row">' +
    '<label class="f">Desde<input class="in" type="date" data-r="desde" value="' + U.desde + '"></label><label class="f">Hasta<input class="in" type="date" data-r="hasta" value="' + U.hasta + '"></label></div>' +
    (l.length ? '<button class="btn2" data-a="pdf">Sacar informe en PDF (' + l.length + ')</button>' : '<p>No hay ningún correo apuntado' + (DB.registro.length ? ' con ese filtro' : ' todavía') + '.</p>') +
    l.map((r) => '<div class="card" style="border-top:6px solid ' + esc(r.color) + '"><div class="row"><b style="font-size:18px">' + esc(r.nombre) + '</b><span class="small" style="text-align:right">' + fes(r.fecha) + ' ' + r.hora + '</span></div><div style="white-space:pre-line">' + esc(r.que) + '</div>' +
      (r.espera ? '<label class="f ' + (r.llega ? '' : 'warn') + '">' + (r.llega ? 'Llega el' : 'Pendiente de fecha. ¿Cuándo llega?') + '<input class="in" type="date" data-llega="' + r.rid + '" value="' + r.llega + '"></label>' : '') +
      ('pc' in r ? '<div class="chips">' + chip(r.pc ? 'pcNo' : 'pcSi', r.rid, r.pc ? 'Guardado en el ordenador' : 'Sin guardar en el ordenador', r.pc) + '</div>' : '') +
      '<button class="btn3" data-a="verReg" data-v="' + r.rid + '">' + (U.abierto === r.rid ? 'Cerrar' : 'Ver el correo') + '</button>' +
      (U.abierto === r.rid ? '<div><b>Para:</b> ' + esc(r.para.join(', ')) + '</div><div><b>CC:</b> ' + (esc(r.cc.join(', ')) || 'nadie') + '</div><div><b>Asunto:</b> ' + esc(r.asunto) + '</div><div class="mail">' + esc(r.texto) + '</div><button class="btn3 del" data-a="borraReg" data-v="' + r.rid + '">Borrar del registro</button>' : '') + '</div>').join('');
}
function vContactos() {
  if (U.id) {
    const c = contacto(U.id);
    return '<label class="f">Nombre<input class="in" data-cx="nombre" value="' + esc(c.nombre) + '"></label><label class="f">Correo<input class="in" type="email" autocapitalize="off" autocorrect="off" data-cx="correo" value="' + esc(c.correo) + '" placeholder="nombre@empresa.com"></label><label class="f">Puesto o sección<input class="in" data-cx="puesto" value="' + esc(c.puesto) + '"></label><label class="f">Para acordarme de quién es<textarea class="in" rows="3" data-cx="nota" placeholder="Por ejemplo: gafas, turno de mañana">' + esc(c.nota) + '</textarea></label>' + aviso() + '<button class="btn" data-a="guardaContacto">Guardar</button><button class="btn3 del" data-a="borraContacto">Borrar esta persona</button>';
  }
  const q = plano(U.q.trim());
  const l = ordenados().filter((c) => !q || plano([c.nombre, c.correo, c.puesto, c.nota].join(' ')).includes(q));
  const sin = DB.contactos.filter((c) => !esCorreo(c.correo)).length;
  return (sin && !q ? '<p class="warn">Hay ' + sin + ' sin correo. Tócalos para ponérselo.</p>' : '') + l.map((c) => '<button class="card" style="text-align:left;gap:2px" data-a="contacto" data-v="' + c.id + '"><b style="font-size:18px">' + esc(c.nombre) + '</b>' + (c.puesto ? '<span>' + esc(c.puesto) + '</span>' : '') + (c.nota ? '<span class="small">' + esc(c.nota) + '</span>' : '') + (esCorreo(c.correo) ? '<span class="small" style="overflow-wrap:anywhere">' + esc(c.correo) + '</span>' : '<span style="color:#A3231D;font-weight:700">Falta su correo</span>') + '</button>').join('') + (l.length ? '' : '<p>No hay nadie con ese nombre.</p>');
}
function vDatos() {
  const ys = new Date().getMonth() === 11 ? [anio(), anio() + 1] : [anio()], ped = DB.correos.filter((c) => c.numeros);
  return ys.map((y) => ped.length ? '<h2>Números de pedido de ' + y + '</h2>' + ped.map((c) => campo({ k: 'x', label: c.nombre, tipo: 'num', ph: 'Falta el de ' + y }, c.numeros[y], 'data-num="' + c.id + '" data-y="' + y + '"')).join('') : '').join('') +
    '<h2>Firma</h2><input class="in" aria-label="Firma" data-g="firma" value="' + esc(DB.firma) + '">' +
    '<h2>Copia de seguridad</h2><p>Todo se guarda solo en este aparato. Haz una copia de vez en cuando, y úsala para pasar los datos a otro.</p><button class="btn2" data-a="copia">Hacer copia</button><button class="btn2" data-a="cargar">Cargar una copia</button>' +
    '<h2>Si Outlook junta los destinatarios</h2><p>Cambia el signo que los separa y prueba otra vez.</p><div class="chips">' + chip('sep', ',', 'Coma ,', DB.sep !== ';') + chip('sep', ';', 'Punto y coma ;', DB.sep === ';') + '</div>';
}

function pinta(arriba) {
  const c = U.tab === 'correos' && U.id ? correo(U.id) : null;
  let t, cuerpo, atras = false, busca = '';
  if (U.tab === 'correos') {
    if (c) { atras = true; t = U.vista === 'editar' ? 'Editar ' + c.nombre : c.nombre; cuerpo = { form: vForm, ver: vVer, editar: vEditar }[U.vista](c); }
    else if (U.vista === 'nueva') { atras = true; t = 'Nueva sección'; cuerpo = vNueva(); }
    else if (IV[U.vista]) { atras = true; t = tituloI(); cuerpo = IV[U.vista][1](); }
    else if (VV[U.vista]) { atras = true; t = VV[U.vista][0] || SECC.find((x) => x[0] === U.sec)[1]; if (U.vista !== 'vados' && !DB.vados) U.vista = 'vados'; if (U.vista === 'venv') t = mesBien(DB.vados.mes) + ' ' + DB.vados.anio; cuerpo = VV[U.vista][1](); }
    else { t = 'Mis correos'; busca = DB.correos.length ? '¿Qué tienes que mandar?' : ''; cuerpo = '<div id="lista" style="display:contents">' + vInicio() + '</div>'; }
  } else if (U.tab === 'registro') { t = 'Registro'; cuerpo = vRegistro(); }
  else if (U.tab === 'contactos') { atras = !!U.id; t = U.id ? 'Persona' : 'Contactos'; busca = U.id ? '' : 'Nombre, puesto o cómo es'; cuerpo = (U.id ? '' : '<button class="btn2" data-a="masContacto">Añadir persona</button>') + '<div id="lista" style="display:contents">' + vContactos() + '</div>'; }
  else { t = 'Datos'; cuerpo = vDatos(); }
  const p = DB.pendiente;
  const ask = p ? '<div class="ask"><b style="font-size:18px">' + esc(p.nombre) + ': ¿lo has enviado?</b><div class="row"><button class="y" data-a="si">Sí, enviado</button><button data-a="no">No</button></div></div>' : '';
  const viejo = $('main'), y = viejo && !arriba ? viejo.scrollTop : 0;
  const esperan = DB.registro.filter((r) => r.espera && !r.llega).length;
  $('#app').innerHTML = '<div class="air"></div><header>' + (atras ? '<button class="back" data-a="atras" aria-label="Volver"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>' : '') + '<h1>' + esc(t) + '</h1>' + (atras ? '' : matasellos()) + '</header><main>' + ask + (busca ? '<input class="in search" type="search" id="busca" aria-label="Buscar" placeholder="' + busca + '" value="' + esc(U.q) + '">' : '') + cuerpo + '</main><nav>' +
    [['correos', 'Correos'], ['registro', 'Registro' + (esperan ? ' (' + esperan + ')' : '')], ['contactos', 'Contactos'], ['datos', 'Datos']].map((x) => '<button data-a="tab" data-v="' + x[0] + '"' + (U.tab === x[0] ? ' class="on" aria-current="page"' : '') + '>' + x[1] + '</button>').join('') + '</nav>';
  $('main').scrollTop = y;
}

/* ---------- acciones ---------- */
const alterna = (l, x) => { const i = l.indexOf(x); if (i < 0) l.push(x); else l.splice(i, 1); };
function abrir(id) {
  const c = correo(id), d = { para: (c.para || []).slice(), cc: (c.cc || []).slice(), cant: {}, quien: [], pl: c.plantillas ? 0 : -1 };
  (c.campos || []).forEach((f) => { if ('def' in f) d[f.k] = f.def; if (f.dias) d[f.k] = fechaEntrega(f.dias); });
  U.id = id; U.vista = 'form'; U.d = d; U.aviso = '';
}
const A = {
  ...AV,
  ...AI,
  tab: (v) => { DB.contactos = DB.contactos.filter((c) => c.nombre.trim()); U.tab = v; U.id = null; U.vista = 'form'; U.q = ''; U.aviso = ''; pinta(true); },
  atras: () => {
    U.aviso = '';
    if (U.tab === 'contactos') { const c = contacto(U.id); if (c && !c.nombre.trim()) { DB.contactos = DB.contactos.filter((x) => x !== c); guardar(); } U.id = null; }
    else if (IV[U.vista]) return U.vista === 'inf' || U.vista === 'pc' ? A.tab('correos') : U.vista === 'ilmail' ? irV('ilav') : AI.inf();
    else if (VV[U.vista]) return U.vista === 'vados' ? A.tab('correos') : irV({ vrev: 'vados', venv: 'vrev', vmail: 'venv' }[U.vista]);
    else if (U.vista === 'ver') U.vista = 'form';
    else if (U.vista === 'editar') return A.listo();
    else { U.id = null; U.vista = 'form'; }
    pinta(true);
  },
  abrir: (v) => { abrir(v); pinta(true); },
  ver: () => { U.aviso = falta(correo(U.id)); if (!U.aviso) U.vista = 'ver'; pinta(!U.aviso); if (U.aviso) { const e = $('main [role=alert]'); if (e) e.scrollIntoView({ block: 'center' }); } },
  outlook: () => {
    if (!U.d.para.some((i) => esCorreo((contacto(i) || {}).correo))) { U.aviso = 'Nadie de "Para" tiene el correo puesto.'; return pinta(); }
    abrirCorreo();
  },
  copiaTexto: async () => toast(await copiar(montar(correo(U.id)).texto) ? 'Texto copiado.' : 'No se ha podido copiar.'),
  si: () => enviado(true), no: () => enviado(false),
  pl: (v) => { U.d.pl = +v; U.aviso = ''; pinta(); },
  dPara: (v) => { alterna(U.d.para, v); U.d.cc = U.d.cc.filter((x) => !U.d.para.includes(x)); U.aviso = ''; pinta(); },
  dCc: (v) => { alterna(U.d.cc, v); U.d.para = U.d.para.filter((x) => !U.d.cc.includes(x)); pinta(); },
  mas: (v) => { U.d.cant[v] = (+U.d.cant[v] || 0) + 1; U.aviso = ''; pinta(); },
  menos: (v) => { U.d.cant[v] = Math.max(0, (+U.d.cant[v] || 0) - 1); pinta(); },
  quien: (v) => { const i = U.d.quien.findIndex((x) => x.id === v); if (i >= 0) U.d.quien.splice(i, 1); else { const p = DB.visitas.find((x) => x.id === v); U.d.quien.push(Object.assign({ orig: p.nombre }, p)); } U.aviso = ''; pinta(); },
  visitaNueva: () => { U.d.quien.push({ id: '', orig: '', nombre: '', empresa: '', ropa: '', calzado: '', nota: '' }); pinta(); },
  quitaVisita: (v) => { U.d.quien.splice(+v, 1); pinta(); },
  guardaVisita: (v) => { const x = U.d.quien[+v]; if (!x.nombre.trim()) return toast('Pon antes el nombre.'); x.id = nid(); x.orig = x.nombre.trim(); DB.visitas.push({ id: x.id, nombre: x.orig, empresa: x.empresa.trim(), ropa: x.ropa.trim(), calzado: x.calzado.trim(), nota: '' }); guardar(); pinta(); toast('Visita guardada.'); },
  borraVisita: (v) => { if (confirm('¿Borrar esta visita guardada?')) { DB.visitas = DB.visitas.filter((x) => x.id !== v); guardar(); pinta(); } },
  editar: () => { U.vista = 'editar'; pinta(true); },
  listo: () => { const c = correo(U.id); if (!c.nombre.trim()) return toast('Falta el nombre.'); if (c.productos) c.productos = c.productos.filter((p) => p.n.trim()); guardar(); abrir(U.id); pinta(true); },
  ePara: (v) => { const c = correo(U.id); alterna(c.para, v); c.cc = c.cc.filter((x) => !c.para.includes(x)); guardar(); pinta(); },
  eCc: (v) => { const c = correo(U.id); alterna(c.cc, v); c.para = c.para.filter((x) => !c.cc.includes(x)); guardar(); pinta(); },
  origen: (v) => { correo(U.id).origen = v; guardar(); pinta(); },
  masProd: () => { correo(U.id).productos.push({ n: '', f: '20' }); pinta(); },
  quitaProd: (v) => { const l = correo(U.id).productos; if (!l[+v].n.trim() || confirm('¿Quitar ' + l[+v].n + ' de la lista?')) { l.splice(+v, 1); guardar(); pinta(); } },
  borraSeccion: () => { if (confirm('¿Borrar la sección ' + correo(U.id).nombre + '?')) { DB.correos = DB.correos.filter((c) => c.id !== U.id); guardar(); A.tab('correos'); } },
  nueva: () => { U.id = null; U.vista = 'nueva'; U.d = { nombre: '', origen: 'casa', para: [], cc: [] }; U.aviso = ''; pinta(true); },
  nOrigen: (v) => { U.d.origen = v; pinta(); },
  creaSeccion: () => {
    const n = U.d.nombre.trim();
    U.aviso = !n ? 'Falta el nombre de la sección.' : DB.correos.some((c) => plano(c.nombre) === plano(n)) ? 'Ya hay una con ese nombre.' : '';
    if (U.aviso) return pinta();
    DB.correos.push({ id: nid(), tipo: 'Incidencias', nombre: n, origen: U.d.origen, para: U.d.para, cc: [], claves: '' }); guardar(); A.tab('correos'); toast('Sección ' + n + ' guardada.');
  },
  tipo: (v) => { U.tipo = v; pinta(true); },
  verReg: (v) => { U.abierto = U.abierto === v ? null : v; pinta(); },
  borraReg: (v) => { if (confirm('¿Borrar este correo del registro? No se puede recuperar.')) { DB.registro = DB.registro.filter((r) => r.rid !== v); guardar(); pinta(); } },
  contacto: (v) => { U.id = v; U.aviso = ''; U.c = Object.assign({}, contacto(v)); pinta(true); },
  masContacto: () => { const c = { id: nid(), nombre: '', correo: '', puesto: '', nota: '' }; DB.contactos.push(c); U.id = c.id; U.c = Object.assign({}, c); U.aviso = ''; pinta(true); },
  guardaContacto: () => {
    const n = U.c; n.nombre = n.nombre.trim(); n.correo = n.correo.trim().replace(/^.*<([^>]+)>.*$/, '$1').replace(/^smtp:/i, '');
    U.aviso = !n.nombre ? 'Falta el nombre.' : n.correo && !esCorreo(n.correo) ? 'Ese correo no está bien escrito.' : '';
    Object.assign(contacto(U.id), U.aviso ? {} : n);
    if (U.aviso) { const real = contacto(U.id), copia = Object.assign({}, real); Object.assign(real, n); pinta(); Object.assign(real, copia); return; }
    guardar(); U.id = null; pinta(true); toast('Guardado.');
  },
  borraContacto: () => {
    const c = contacto(U.id);
    if (!confirm('¿Borrar a ' + (c.nombre || 'esta persona') + '? Se quita también de todos los correos.')) return;
    DB.contactos = DB.contactos.filter((x) => x !== c);
    DB.correos.forEach((x) => { x.para = x.para.filter((i) => i !== c.id); x.cc = x.cc.filter((i) => i !== c.id); });
    Object.values(inf().rec).forEach((x) => { x.para = x.para.filter((i) => i !== c.id); x.cc = x.cc.filter((i) => i !== c.id); });
    guardar(); U.id = null; pinta(true);
  },
  sep: (v) => { DB.sep = v; guardar(); pinta(); },
  cargar: () => { $('#file').value = ''; $('#file').click(); },
  copia: () => bajar('copia-correos-' + iso(new Date()) + '.json', new Blob([JSON.stringify(DB, null, 1)], { type: 'application/json' })),
  pdf: () => bajar('informe-correos-' + iso(new Date()) + '.pdf', informe(filtrados()))
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v); });
document.addEventListener('toggle', (e) => { if (e.target.dataset && e.target.dataset.d) U.d[e.target.dataset.d] = e.target.open; }, true);
document.addEventListener('input', (e) => {
  const t = e.target, s = t.dataset, v = t.value;
  if (t.id === 'busca') { U.q = v; $('#lista').innerHTML = U.tab === 'contactos' ? vContactos() : vInicio(); return; }
  if (s.num) { const c = correo(s.num); c.numeros[s.y] = v.trim(); return void guardar(); }
  if (s.co) { const x = v.trim().replace(/^smtp:/i, ''); contacto(s.co).correo = x; return void guardar(); }
  if (s.vi) { U.d.quien[+s.vi][s.c] = v; return; }
  if (s.p) { U.d.cant[s.p] = +cifras(v) || 0; return; }
  if (s.cx) { U.c[s.cx] = v; return; }
  if (s.g) { DB[s.g] = v; return void guardar(); }
  if (s.vg) { DB.visitas.find((x) => x.id === s.vg)[s.k] = v; return void guardar(); }
  const c = U.id && U.tab === 'correos' ? correo(U.id) : null;
  if (c && s.e) { c[s.e] = v; return void guardar(); }
  if (c && s.def) { c.campos.find((f) => f.k === s.def).def = cifras(v); return void guardar(); }
  if (c && s.dato) { c.datos[+s.dato].v = v; return void guardar(); }
  if (c && s.pn) { c.productos[+s.pn].n = v; return void guardar(); }
  if (c && s.pf) { c.productos[+s.pf].f = v; return void guardar(); }
  if (s.c) U.d[s.c] = v;
});
document.addEventListener('change', (e) => {
  const s = e.target.dataset;
  if (s.r) { U[s.r] = e.target.value; pinta(); }
  if (s.llega) { DB.registro.find((r) => r.rid === s.llega).llega = e.target.value; guardar(); pinta(); }
  if (s.num && U.vista === 'form' && U.tab === 'correos') { U.aviso = ''; pinta(); }
});
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  let n;
  try { n = JSON.parse(await f.text()); } catch (x) { return toast('Ese archivo no vale.'); }
  if (n && n.solo === 'anadir' && Array.isArray(n.contactos)) {
    if (!DB.correos.length) return toast('Carga antes tus datos.');
    if (!confirm('Se añade la gente del archivo' + (n.secciones ? ', se pone quién va en: ' + Object.keys(n.secciones).join(', ') : '') + (n.pedidos ? ' y el pedido de ' + n.pedidos.map((p) => p.nombre).join(', ') : '') + '. Lo demás no se toca. ¿Seguir?')) return;
    anade(n); if (guardar()) { A.tab('correos'); toast(n.pedidos ? 'Pedido añadido.' : 'Gente añadida.'); } return;
  }
  if (!n || !Array.isArray(n.correos) || !Array.isArray(n.contactos)) return toast('Ese archivo no es de esta app.');
  if (DB.correos.length && !confirm('Se va a cambiar todo lo que hay ahora en este aparato por lo del archivo, también el registro. ¿Seguir?')) return;
  DB = Object.assign({}, VACIO, n);
  if (guardar()) { A.tab('correos'); toast('Datos cargados.'); }
});

/* ---------- bajar archivos ---------- */
async function bajar(nombre, blob) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios && navigator.canShare) {
    const f = new File([blob], nombre, { type: blob.type });
    if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('Guardado en Descargas: ' + nombre);
}

/* ---------- informe en PDF, sin librerías ---------- */
function informe(l) {
  const W = 595, H = 842, M = 50, pags = []; let y = 0, s = '';
  const cv = document.createElement('canvas').getContext('2d');
  const limpia = (t) => String(t).replace(/[│┃]/g, '|').replace(/―/g, '-').replace(/➤/g, '>').replace(/[\u2007\u2008\u00a0]/g, ' ');
  const EXT = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
  const cod = (t) => [...limpia(t)].map((c) => { const n = EXT[c] || c.codePointAt(0); return n > 255 ? '?' : n > 126 || '()\\'.includes(c) ? '\\' + n.toString(8).padStart(3, '0') : n < 32 ? ' ' : c; }).join('');
  const nueva = () => { if (s) pags.push(s); s = ''; y = H - M; };
  const lin = (t, z, neg, x) => { if (y - z < M) nueva(); y -= z * 1.35; s += 'BT /' + (neg ? 'F2' : 'F1') + ' ' + z + ' Tf ' + (x || M) + ' ' + y.toFixed(1) + ' Td (' + cod(t) + ') Tj ET\n'; };
  const parte = (t, z, neg) => {
    cv.font = (neg ? 'bold ' : '') + z + 'px Helvetica, Arial, sans-serif';
    String(t).split('\n').forEach((p) => {
      let a = '';
      limpia(p).split(' ').forEach((w) => { const b = a ? a + ' ' + w : w; if (cv.measureText(b).width > (W - 2 * M) * 0.96 && a) { lin(a, z, neg); a = w; } else a = b; });
      lin(a, z, neg);
    });
  };
  nueva();
  lin('Registro de correos enviados', 18, true);
  const fs = l.map((r) => r.fecha).sort();
  parte('Del ' + fes(U.desde || fs[0]) + ' al ' + fes(U.hasta || fs[fs.length - 1]) + '. ' + (U.tipo === 'Todos' ? 'Todos los tipos' : U.tipo) + '. Total: ' + l.length + '.', 11);
  l.forEach((r) => {
    if (y < M + 110) nueva();
    y -= 12; s += '0.6 w ' + M + ' ' + y.toFixed(1) + ' m ' + (W - M) + ' ' + y.toFixed(1) + ' l S\n';
    parte(fes(r.fecha) + '  ' + r.hora + '  -  ' + r.nombre, 13, true);
    parte('Asunto: ' + r.asunto, 11);
    if (r.que && r.que !== r.asunto) parte(r.que, 11);
    if (r.llega) parte('Fecha de llegada: ' + fes(r.llega), 11);
    parte('Para: ' + r.para.join(', '), 10);
    if (r.cc.length) parte('CC: ' + r.cc.join(', '), 10);
  });
  pags.push(s);
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'], kids = [];
  pags.forEach((p, i) => {
    p += 'BT /F1 9 Tf ' + (W - M - 60) + ' 28 Td (P\\341gina ' + (i + 1) + ' de ' + pags.length + ') Tj ET\n';
    kids.push((o.length + 1) + ' 0 R');
    o.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ' + (o.length + 2) + ' 0 R>>', '<</Length ' + p.length + '>>\nstream\n' + p + 'endstream');
  });
  o[1] = '<</Type/Pages/Kids[' + kids.join(' ') + ']/Count ' + pags.length + '>>';
  let d = '%PDF-1.4\n'; const pos = [];
  o.forEach((x, i) => { pos.push(d.length); d += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; });
  const xr = d.length;
  d += 'xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size ' + (o.length + 1) + '/Root 1 0 R>>\nstartxref\n' + xr + '\n%%EOF';
  return new Blob([d], { type: 'application/pdf' });
}

/* ---------- arranque ---------- */
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
pinta(true);
