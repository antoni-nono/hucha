'use strict';
/* =====================================================================
   Hucha — control de gastos personal.
   Todo se guarda SOLO en este dispositivo (localStorage). Sin servidor.
   ===================================================================== */

const STORE_KEY = 'hucha.v1';
/* Las piezas de otros proyectos van dentro de la web (carpeta lib/), nunca desde otra página:
   así nadie de fuera puede cambiarlas. La CSP de index.html bloquea cualquier otra. */
const libURL = f => new URL('lib/' + f, document.baseURI).href;
const TESSERACT_DIR = 'tesseract-5.1.1';
const TESSERACT_URL = libURL(TESSERACT_DIR + '/tesseract.min.js');
const XLSX_URL = libURL('xlsx-0.20.3.full.min.js');

/* ---------- Categorías ---------- */
const CATS = [
  { id: 'super', name: 'Supermercado', short: 'Súper', icon: 'carrito', type: 'need', color: '#4c9a6a' },
  { id: 'casa', name: 'Casa y facturas', short: 'Casa', icon: 'casa', type: 'need', color: '#4f7fb8' },
  { id: 'transporte', name: 'Transporte', short: 'Transporte', icon: 'bus', type: 'need', color: '#3f8f9b' },
  { id: 'salud', name: 'Salud y cuidado', short: 'Salud y cuidado', icon: 'salud', type: 'need', color: '#5aa39a' },
  { id: 'comer', name: 'Comer fuera', short: 'Comer fuera', icon: 'cubiertos', type: 'want', color: '#d08a4e' },
  { id: 'delivery', name: 'Comida a domicilio', short: 'Domicilio', icon: 'moto', type: 'want', color: '#c9666f' },
  { id: 'cafe', name: 'Cafés y snacks', short: 'Cafés', icon: 'taza', type: 'want', color: '#9a7353' },
  { id: 'ocio', name: 'Ocio y planes', short: 'Ocio', icon: 'ticket', type: 'want', color: '#8b72c2' },
  { id: 'compras', name: 'Compras', short: 'Compras', icon: 'bolsa', type: 'want', color: '#c26f9b' },
  { id: 'subs', name: 'Suscripciones', short: 'Suscrip.', icon: 'pantalla', type: 'want', color: '#6c74c4' },
  { id: 'viajes', name: 'Viajes', short: 'Viajes', icon: 'avion', type: 'want', color: '#c4a245' },
  { id: 'otros', name: 'Otros', short: 'Otros', icon: 'caja', type: 'want', color: '#7c8784' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const catOf = id => CAT[id] || CAT.otros;

/* Palabras clave → categoría (comercios habituales en España). El orden importa. */
const RULES = [
  ['delivery', ['glovo', 'just eat', 'justeat', 'uber eats', 'ubereats', 'deliveroo', 'telepizza', 'dominos', 'foodora']],
  ['subs', ['netflix', 'spotify', 'hbo', 'max', 'disney', 'prime video', 'amazon prime', 'apple com bill', 'icloud', 'youtube', 'chatgpt', 'openai', 'claude', 'anthropic', 'gimnasio', 'gym', 'basic fit', 'basicfit', 'dazn', 'movistar plus', 'filmin', 'audible', 'crunchyroll', 'patreon', 'duolingo', 'google one', 'dropbox', 'adobe', 'canva', 'notion', 'twitch', 'suscripcion']],
  ['super', ['suma', 'hiperdino', 'superdino', 'mercadona', 'carrefour', 'lidl', 'aldi', 'dia', 'alcampo', 'eroski', 'consum', 'hipercor', 'ahorramas', 'bonpreu', 'caprabo', 'condis', 'froiz', 'gadis', 'spar', 'supercor', 'masymas', 'supermercado', 'super', 'fruteria', 'carniceria', 'panaderia', 'mercado', 'coviran', 'family cash', 'bonarea']],
  ['cafe', ['starbucks', 'cafe', 'cafes', 'cafeteria', 'granier', 'costa coffee', 'tim hortons', 'churreria', 'pasteleria', 'vending', 'heladeria']],
  ['comer', ['restaurante', 'bar', 'burger', 'mcdonalds', 'mc donalds', 'kfc', 'taberna', 'vips', 'foster', 'goiko', 'pizzeria', 'sushi', 'tapas', 'cerveceria', 'five guys', 'montaditos', 'rodilla', 'taco bell', 'popeyes', 'wok', 'kebab', 'tagliatella', 'ginos', 'asador', 'meson']],
  ['transporte', ['renfe', 'metro', 'emt', 'tmb', 'cabify', 'uber', 'bolt', 'freenow', 'free now', 'taxi', 'gasolinera', 'gasolina', 'repsol', 'cepsa', 'galp', 'bp', 'shell', 'parking', 'aparcamiento', 'bicimad', 'bicing', 'alsa', 'peaje', 'autopista', 'blablacar', 'ouigo', 'iryo', 'abono transporte']],
  ['casa', ['alquiler', 'comunidad', 'endesa', 'iberdrola', 'naturgy', 'holaluz', 'totalenergies', 'movistar', 'vodafone', 'orange', 'digi', 'yoigo', 'masmovil', 'pepephone', 'lowi', 'simyo', 'finetwork', 'jazztel', 'agua', 'canal de isabel', 'seguro hogar', 'leroy merlin', 'bauhaus', 'bricomart', 'luz', 'gas natural', 'internet', 'fibra']],
  ['salud', ['farmacia', 'clinica', 'dentista', 'hospital', 'medico', 'optica', 'fisio', 'fisioterapia', 'sanitas', 'adeslas', 'dkv', 'asisa', 'psicologo', 'psicologa', 'parafarmacia', 'peluqueria', 'peluqueros', 'peluquero', 'barberia', 'barber', 'hairsal', 'hair', 'estetica', 'manicura', 'depilacion']],
  ['ocio', ['cine', 'cines', 'yelmo', 'cinesa', 'kinepolis', 'entradas', 'ticketmaster', 'steam', 'playstation', 'nintendo', 'xbox', 'teatro', 'museo', 'concierto', 'discoteca', 'bolera', 'escape room', 'casa del libro', 'libreria',
    'padel', 'tenis', 'golf', 'karting', 'bowling', 'escalada', 'kayak', 'surf', 'surfing', 'bodyboard', 'surfcamp', 'diving', 'divers', 'dive', 'buceo', 'submarinismo', 'scuba', 'pub', 'club', 'fiesta', 'cocteleria', 'copas']],
  ['viajes', ['iberia', 'vueling', 'ryanair', 'easyjet', 'air europa', 'booking', 'airbnb', 'hotel', 'hostal', 'expedia', 'edreams', 'volotea', 'binter']],
  ['compras', ['amazon', 'amzn', 'zara', 'primark', 'shein', 'aliexpress', 'temu', 'corte ingles', 'decathlon', 'ikea', 'fnac', 'mediamarkt', 'media markt', 'pccomponentes', 'mango', 'pull bear', 'bershka', 'stradivarius', 'sephora', 'druni', 'primor', 'miniso', 'tiger', 'wallapop', 'vinted', 'h m', 'uniqlo', 'nike', 'adidas',
    'bazar', 'papeleria']],
];

/* Tipos de ocio (subcategorías). El usuario puede añadir los suyos (state.ocioSubs). */
const OCIO_SUBS = [
  { id: 'fiesta', icon: 'copa', name: 'Fiesta' },
  { id: 'buceo', icon: 'mascara', name: 'Buceo' },
  { id: 'surf', icon: 'ola', name: 'Surf' },
  { id: 'deporte', icon: 'raqueta', name: 'Otro deporte' },
  { id: 'gym', icon: 'mancuerna', name: 'Gimnasio' },
  { id: 'amigos', icon: 'personas', name: 'Amigos' },
  { id: 'cultura', icon: 'claqueta', name: 'Cine y cultura' },
];
const SUB_RULES = [
  ['buceo', ['diving', 'divers', 'dive', 'buceo', 'submarinismo', 'scuba', 'padi']],
  ['surf', ['surf', 'surfing', 'bodyboard', 'surfcamp']],
  ['gym', ['gimnasio', 'gym', 'crossfit', 'basic fit', 'basicfit', 'mcfit', 'altafit', 'yoga', 'pilates']],
  ['deporte', ['padel', 'tenis', 'golf', 'karting', 'bowling', 'bolera', 'escalada', 'kayak', 'futbol', 'polideportivo']],
  ['fiesta', ['discoteca', 'pub', 'club', 'fiesta', 'cocteleria', 'copas']],
  ['cultura', ['cine', 'cines', 'yelmo', 'cinesa', 'kinepolis', 'teatro', 'museo', 'concierto', 'ticketmaster', 'entradas', 'libreria', 'casa del libro']],
];

/* Grupos para "Tu mes": juntan categorías parecidas. No cambian cómo se apunta un gasto.
   - Comida = Súper + Comer fuera + Domicilio + Cafés
   - Deporte = tipos de ocio deportivos (buceo, surf, pádel, gimnasio…) y el gimnasio/CrossFit aunque esté en otra categoría */
const GROUPS = {
  comida: { id: 'comida', name: 'Comida', icon: 'cubiertos', color: '#d08a4e', cats: ['super', 'comer', 'delivery', 'cafe'] },
  deporte: { id: 'deporte', name: 'Deporte', icon: 'mancuerna', color: '#3fa7d6' },
};
const SPORT_SUBS = new Set(['buceo', 'surf', 'deporte', 'gym']);
const SPORT_RE = /\b(gimnasio|gym|crossfit|cross fit|basic ?fit|mcfit|altafit|yoga|pilates|padel|tenis|surf|buceo|diving|escalada|boulder|natacion|piscina|running|correr|futbol|baloncesto|ciclismo|bici|boxeo|kite|windsurf|paddle|senderismo|trail|apnea|skate|esqui|ski|deporte|deportes)\b/;
const isSportSub = sb => !!sb && (SPORT_SUBS.has(sb.id) || SPORT_RE.test(norm(sb.name)));
function groupOf(e) {
  const c = catOf(e.cat).id;
  if (GROUPS.comida.cats.includes(c)) return GROUPS.comida;
  if (c === 'ocio' && isSportSub(subOf('ocio', e.sub))) return GROUPS.deporte;
  if (['ocio', 'subs', 'salud', 'otros'].includes(c) && !e.sub && /\b(gimnasio|gym|crossfit|basic ?fit|mcfit|altafit)\b/.test(norm(e.note || ''))) return GROUPS.deporte;
  return catOf(c);
}

/* Fijos y variables. Fijo = lo que pagas cada mes (alquiler, plaza, CrossFit, suscripciones).
   Un seguro no cuenta solo como fijo: muchos se pagan una vez al año (si es mensual, se marca a mano).
   Se decide al mostrar y calcular, sin cambiar los datos: primero lo que marcaste en ese gasto,
   luego lo aprendido de ese comercio y si no, por la categoría. Un imprevisto nunca es fijo. */
const FIXED_RE = /\b(alquiler|hipoteca|comunidad|plaza|garaje|cochera|trastero|crossfit|cross fit|gimnasio|gym|basic ?fit|mcfit|altafit|cuota|mensualidad)\b/;
const NOT_FIXED_RE = /\b(leroy|bauhaus|bricomart|ikea|ferreteria|bricolaje)\b/;
function fixedByDefault(e) {
  const c = catOf(e.cat).id, n = norm(e.note || '');
  if (c === 'subs') return true;
  if (c === 'ocio' && e.sub === 'gym') return true;
  if (c === 'casa') return !NOT_FIXED_RE.test(n);
  return !['super', 'comer', 'delivery', 'cafe', 'viajes'].includes(c) && FIXED_RE.test(n);
}
/** ¿Es fijo? ignoreOwn: sin mirar lo marcado en ese gasto (para saber qué saldría solo). */
function isFixed(e, ignoreOwn = false) {
  if (e.extra) return false;
  if (e.source === 'fijo') return true;
  if (!ignoreOwn && typeof e.fixed === 'boolean') return e.fixed;
  const k = merchantKey(e.note || '');
  if (k && state.fixedMap && typeof state.fixedMap[k] === 'boolean') return state.fixedMap[k];
  return fixedByDefault(e);
}

const BADGES = [
  { id: 'first', icon: 'brote', name: 'Primer paso', desc: 'Apunta tu primer gasto' },
  { id: 'streak3', icon: 'llama', name: '3 días', desc: 'Racha de 3 días' },
  { id: 'streak7', icon: 'rayo', name: 'Una semana', desc: 'Racha de 7 días' },
  { id: 'streak30', icon: 'trofeo', name: 'Un mes', desc: 'Racha de 30 días' },
  { id: 'nospend1', icon: 'hoja', name: 'Día zen', desc: 'Un día sin gastar' },
  { id: 'nospend5', icon: 'calma', name: '5 días zen', desc: '5 días sin gastar en un mes' },
  { id: 'capture', icon: 'camara', name: 'Fotógrafo', desc: 'Apunta desde una captura' },
  { id: 'goal', icon: 'diana', name: 'Con rumbo', desc: 'Crea una meta' },
  { id: 'goaldone', icon: 'estrella', name: '¡Conseguido!', desc: 'Completa una meta' },
  { id: 'resist', icon: 'escudo', name: 'Escudo', desc: 'Resiste una compra' },
  { id: 'resist100', icon: 'mancuerna', name: 'Voluntad', desc: '100 € sin gastar gracias a la lista de espera' },
  { id: 'underbudget', icon: 'corona', name: 'Mes redondo', desc: 'Termina un mes dentro del presupuesto' },
  { id: 'backup', icon: 'guardar', name: 'Precavido', desc: 'Haz una copia de seguridad' },
];

const SRC_ICON = { ia: ['mensaje', 'Apuntado con el asistente'], ocr: ['camara', 'Desde una captura'], csv: ['banco', 'Del banco'], paste: ['portapapeles', 'Texto pegado'], wish: ['arena', 'De la lista de espera'] };
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_S = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const GOAL_EMOJIS = ['🛟', '🏖️', '✈️', '💻', '🚗', '🏠', '🎓', '🎁', '🎸', '🐶', '💍', '🌱'];

/* =====================================================================
   Utilidades
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sum = arr => arr.reduce((a, e) => a + (e.amount || 0), 0);
const fmt2 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fmt0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const money = n => fmt2.format(Math.round((n || 0) * 100) / 100);
const moneyR = n => fmt0.format(Math.round(n || 0));
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayISO = () => toISO(new Date());
const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const diffDays = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 86400000);
const clampDay = (y, m, day) => Math.min(day, new Date(y, m + 1, 0).getDate());
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = s => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isTouch = () => matchMedia('(pointer: coarse)').matches;

/* =====================================================================
   Iconos (guía de diseño: línea fina de 1,7 px, sin emojis en pantalla)
   Dibujos propios en una rejilla de 24 × 24; el trazo y el color los pone .ic en styles.css.
   Los emojis que ya están en los datos (metas, tipos de ocio, notas…) NO se tocan:
   solo al mostrarlos se cambian por su icono (iconOf) o se quitan del texto (show).
   ===================================================================== */
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICONS = {
  anillo: circ(12, 14.5, 5.5) + 'M9 4h6l2 2.5-5 3-5-3z',
  arena: 'M7 4h10M7 20h10M8 4c0 4 1.5 6 4 8-2.5 2-4 4-4 8M16 4c0 4-1.5 6-4 8 2.5 2 4 4 4 8',
  auto: circ(12, 12, 8) + 'M12 4v16M12 8.5h7M12 12h8M12 15.5h7',
  avion: 'M10.5 13.5l-7-2.5 1-1.5 7 .5 4.4-4.6c.9-.9 2.6-1.2 3.2-.6s.3 2.3-.6 3.2L14 12.5l.6 7-1.6 1zM10.5 13.5L7 17l-2.5-.3',
  baja: 'M12 5v13.5M6.5 13l5.5 5.5 5.5-5.5',
  balanza: 'M12 4.5v15M8 19.5h8M5 7.5h14M5 7.5l-2.2 6h4.4zM19 7.5l-2.2 6h4.4z',
  banco: 'M4 9.5l8-5 8 5zM5 19.5h14M7 12.5v4M12 12.5v4M17 12.5v4',
  billete: 'M3.5 7h17v10h-17z' + circ(12, 12, 2.3) + 'M6.5 12h.01M17.5 12h.01',
  birrete: 'M12 5l9 4.5-9 4.5-9-4.5zM7 11.7V16c2.5 2.2 7.5 2.2 10 0v-4.3M21 9.5V15',
  bolsa: 'M5.5 8h13l1 12h-15zM9 10.5V7a3 3 0 0 1 6 0v3.5',
  borrar: 'M9 6h11v12H9l-5.5-6zM12 9.5l5 5M17 9.5l-5 5',
  brote: 'M12 20v-8M12 12c0-3.5-2.5-5.5-6.5-5.5 0 3.7 2.5 5.5 6.5 5.5zM12 14.5c0-3 2.2-4.7 6-4.7 0 3.2-2.2 4.7-6 4.7z',
  brujula: circ(12, 12, 8) + 'M15.5 8.5l-2 5-5 2 2-5z',
  bus: 'M7 4.5h10a2 2 0 0 1 2 2V17H5V6.5a2 2 0 0 1 2-2zM5 11.5h14M7.5 17v2M16.5 17v2M8 14.3h.01M16 14.3h.01',
  buscar: circ(10.5, 10.5, 6) + 'M15 15l5 5',
  caja: 'M12 3.5l7.5 4v9l-7.5 4-7.5-4v-9zM4.5 7.5l7.5 4 7.5-4M12 11.5v9',
  calendario: 'M4.5 6h15v13.5h-15zM4.5 10h15M8.5 3.8v3.7M15.5 3.8v3.7M8.5 13.5h.01M12 13.5h.01M15.5 13.5h.01M8.5 16.5h.01M12 16.5h.01',
  calma: circ(12, 6, 2.2) + 'M12 10.5c-2 0-3 1.5-3 3.5l-4 3c2 1.5 12 1.5 14 0l-4-3c0-2-1-3.5-3-3.5z',
  camara: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4z' + circ(12, 13, 3.2),
  campana: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  candado: 'M6 11h12v8.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  carrito: 'M3 4.5h2.3l2.2 10.5h10.2l2-7H6' + circ(9, 18.7, 1.2) + circ(16.5, 18.7, 1.2),
  casa: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  claqueta: 'M4 10h16v9.5H4zM4 10l-.6-3 15.8-3.2.6 3zM8.3 9.1L10 5.7M13.3 8.1L15 4.7',
  clip: 'M18.5 11.5l-7 7a4.2 4.2 0 0 1-6-6l7.5-7.5a2.8 2.8 0 0 1 4 4l-7.3 7.3a1.4 1.4 0 0 1-2-2l6.5-6.5',
  coche: 'M4.5 17v-4.5l2-5h11l2 5V17zM4.5 12.5h15M6.5 17v2M17.5 17v2M7.5 14.8h.01M16.5 14.8h.01',
  compartir: 'M12 14V4M8.5 7L12 3.5 15.5 7M8 10.5H5.5V20h13v-9.5H16',
  copa: 'M5 5h14l-7 8zM12 13v7M8.5 20h7',
  corazon: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  corona: 'M4.5 8l3.7 3.5L12 6l3.8 5.5L19.5 8 18 18H6z',
  crono: circ(12, 13, 7) + 'M12 9.5V13M10 3.5h4M12 3.5V6',
  cubiertos: 'M7.5 4v16M5 4v4.5a2.5 2.5 0 0 0 5 0V4M16.5 20V4.5c-1.5.5-2.5 2.5-2.5 5.5 0 2.4.8 3.7 2.5 3.7',
  der: 'M9.5 5.5L16 12l-6.5 6.5',
  destello: 'M12 4l1.9 6.1L20 12l-6.1 1.9L12 20l-1.9-6.1L4 12l6.1-1.9z',
  diana: circ(12, 12, 8) + circ(12, 12, 4.5) + circ(12, 12, 1),
  duda: circ(12, 12, 8) + 'M9.7 9.7a2.4 2.4 0 1 1 3.3 2.3c-.7.3-1 .8-1 1.5M12 16.3h.01',
  enlace: 'M10 14a3.5 3.5 0 0 0 5 0l3.5-3.5a3.5 3.5 0 0 0-5-5l-1.2 1.2M14 10a3.5 3.5 0 0 0-5 0l-3.5 3.5a3.5 3.5 0 0 0 5 5l1.2-1.2',
  escudo: 'M12 3.5L19 6v5.5c0 4.3-2.8 7.3-7 9-4.2-1.7-7-4.7-7-9V6zM9 12l2.2 2.2L15.2 10',
  estrella: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z',
  etiqueta: 'M4 4.5h7.5L20 13l-7 7-9-8.5zM8 8.3h.01',
  frasco: 'M8 4h8v2.5H8zM8.5 6.5C6.5 7.5 6 9 6 11v8.5h12V11c0-2-.5-3.5-2.5-4.5M6 13.5h12',
  gota: 'M12 4c3.5 4.2 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.8 5.5-10z',
  guardar: 'M12 4v10.5M8 10.5l4 4 4-4M4.5 15.5V19h15v-3.5',
  hoja: 'M6 18.5C5 10 10 5 19.5 5c0 9-4.5 14-13.5 13.5zM4.5 20.5c2-5 5-8.5 9.5-10.5',
  hucha: 'M5 12.5C5 9.2 8 7 11.5 7H15l2.5-2v3.2c.9.7 1.5 1.5 1.9 2.5H21v4h-2.2a6 6 0 0 1-1.8 1.9v2.9h-2.5V18h-4v1.5H8v-2.7a5.3 5.3 0 0 1-3-4.3zM5 12c-1.2 0-2-.7-2-2M9.5 9.7c1-.4 2.5-.4 3.5 0M16 11.7h.01',
  huella: circ(6.8, 11, 1.5) + circ(10, 6.7, 1.5) + circ(14.2, 6.7, 1.5) + circ(17.4, 11, 1.5) + 'M12.1 11.5c-2.5 0-4.7 3-4.7 5 0 1.7 1.5 2.5 2.8 2.2s2.5-.3 3.8 0 2.8-.5 2.8-2.2c0-2-2.2-5-4.7-5z',
  info: circ(12, 12, 8) + 'M12 11.2V16M12 8.2h.01',
  izq: 'M14.5 5.5L8 12l6.5 6.5',
  juego: 'M8 8h8a4.5 4.5 0 0 1 4.2 6.5c-.6 2-2.6 2.5-4 1l-1-1H8.8l-1 1c-1.4 1.5-3.4 1-4-1A4.5 4.5 0 0 1 8 8zM8 10.3v2.9M6.5 11.7h3M15.8 11.7h.01',
  lapiz: 'M5 19l1-4L16.5 4.5l3 3L9 18zM14.5 6.5l3 3',
  libro: 'M12 6.5C10 5 7 4.8 4 5.3V18c3-.5 6-.2 8 1.2 2-1.4 5-1.7 8-1.2V5.3c-3-.5-6-.3-8 1.2zM12 6.5v12.7',
  llama: 'M12 3.5c.5 3.5 5.5 5.5 5.5 10.3a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.2-4.6.2 1.5.9 2.3 1.8 2.6-.4-3.3.2-6 1.5-8.3z',
  lluvia: 'M7.5 15a4 4 0 0 1 .3-8 5 5 0 0 1 9.5 1.3A3.4 3.4 0 0 1 17 15zM9 17.8l-.8 2M12.5 17.8l-.8 2M16 17.8l-.8 2',
  luna: 'M19.5 14.5a8 8 0 0 1-10-10 8 8 0 1 0 10 10z',
  mancuerna: 'M9 12h6M6.5 7.5v9M9 6.5v11M15 6.5v11M17.5 7.5v9M4 10.5v3M20 10.5v3',
  mas: 'M12 5v14M5 12h14',
  mascara: 'M3.5 8h15v3.5A3.5 3.5 0 0 1 15 15c-1.8 0-2.3-2-4-2s-2.2 2-4 2a3.5 3.5 0 0 1-3.5-3.5zM21 4.5V16a3 3 0 0 1-3 3h-4',
  mensaje: 'M4.5 5.5h15V16h-8l-4 3.5V16h-3zM8 9.2h8M8 12.3h5',
  moneda: circ(12, 12, 8) + 'M15 9.2a4 4 0 1 0 0 5.6M7.5 11H12M7.5 13.2h4',
  montana: 'M3.5 19l6-11.5 3.5 6 2-3 5.5 8.5z',
  moto: circ(6.5, 17, 2.5) + circ(17.5, 17, 2.5) + 'M9 17h5.5M11.5 17l-1.3-4.5H4M17.5 14.5L15.2 7h-2.7M13.5 17l2.6-6.8',
  movil: 'M7 3.5h10v17H7zM12 7.5V13M9.7 11l2.3 2.3 2.3-2.3M11 17.5h2',
  muro: 'M4 6h16v12H4zM4 10h16M4 14h16M10 6v4M15 10v4M9 14v4',
  musica: circ(7.5, 17, 2.5) + circ(16.5, 15.5, 2.5) + 'M10 17V6.5l9-2v11',
  nube: 'M7.5 17.5a4 4 0 0 1 .3-8 5 5 0 0 1 9.5 1.3 3.4 3.4 0 0 1-.3 6.7z',
  ok: circ(12, 12, 8) + 'M8.5 12.2l2.5 2.5 4.6-5',
  ola: 'M3 18c2 0 2.5-1.5 4.5-1.5S10 18 12 18s2.5-1.5 4.5-1.5S19 18 21 18M4 13C5 7.5 9 5 13 5.5c3.3.4 5 2.5 5 4.7-1.5-1.5-4-1.5-5 0-.8 1.3-.2 2.6 1 3',
  pantalla: 'M4 5.5h16v11H4zM9 20h6',
  papelera: 'M5 7h14M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 10.5v6M13.5 10.5v6',
  personas: circ(9, 8.5, 3) + 'M3.5 19a5.5 5.5 0 0 1 11 0M15.5 5.8a3 3 0 0 1 0 5.4M17 14.2a5.5 5.5 0 0 1 3.5 4.8',
  pin: 'M12 20.5c-4-4.5-6.5-7.5-6.5-10.7a6.5 6.5 0 0 1 13 0c0 3.2-2.5 6.2-6.5 10.7z' + circ(12, 9.8, 2.3),
  playa: 'M4.5 13.5a8 8 0 0 1 14-5.5zM11.5 10.8L15 20M4 20h16',
  portapapeles: 'M8.5 5.5H6v14h12v-14h-2.5M9 4h6v3.2H9zM9 11.5h6M9 15h4',
  portatil: 'M6 5.5h12v9H6zM6 14.5l-2.5 4h17l-2.5-4',
  puntos: circ(6, 12, 0.7) + circ(12, 12, 0.7) + circ(18, 12, 0.7),
  raqueta: circ(14.5, 9.5, 5.5) + 'M10.6 13.4l-6.1 6.1M11.5 7.5l5 5M14.5 5.5l4 4M10.5 10.5l3 3',
  rayo: 'M13 3.5l-7 10h5l-1 7 7-10h-5z',
  regalo: 'M4 9h16v3.5H4zM5.5 12.5V20h13v-7.5M12 9v11M12 9C8 9 6.5 7.8 6.5 6.1 6.5 4.9 7.4 4 8.6 4 10.7 4 12 6.5 12 9zM12 9c4 0 5.5-1.2 5.5-2.9C17.5 4.9 16.6 4 15.4 4 13.3 4 12 6.5 12 9z',
  repetir: 'M5 11.5V10a3 3 0 0 1 3-3h10.5M15.5 4l3 3-3 3M19 12.5V14a3 3 0 0 1-3 3H5.5M8.5 20l-3-3 3-3',
  salud: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10zM12 10.3v4.4M9.8 12.5h4.4',
  salvavidas: circ(12, 12, 8) + circ(12, 12, 3.2) + 'M6.4 6.4l3.3 3.3M14.3 14.3l3.3 3.3M17.6 6.4l-3.3 3.3M9.7 14.3l-3.3 3.3',
  silencio: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4M4 4l16 16',
  sol: circ(12, 12, 3.8) + 'M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18',
  sube: 'M12 19V5.5M6.5 11L12 5.5l5.5 5.5',
  subir: 'M12 15V4.5M8 8.5l4-4 4 4M4.5 15.5V19h15v-3.5',
  taza: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.5a2.3 2.3 0 0 1 0 4.6H16M8.5 3.5v2M12.5 3.5v2',
  tendencia: 'M4 7l6 6 3.5-3.5L20 16M20 11.5V16h-4.5',
  ticket: 'M4 7h16v3.2a2 2 0 0 0 0 3.6V17H4v-3.2a2 2 0 0 0 0-3.6zM14 7v2M14 11v2M14 15v2',
  trofeo: 'M8 4.5h8V10a4 4 0 0 1-8 0zM8 6H5c0 3 1 4.5 3.2 4.7M16 6h3c0 3-1 4.5-3.2 4.7M12 14v6M8.5 20h7',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
};
/** Icono de línea. Con título lo leen los lectores de pantalla (para cuando va solo, sin texto al lado). */
const ic = (name, title = '') => `<svg class="ic" viewBox="0 0 24 24" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'}>${title ? `<title>${title}</title>` : ''}<path d="${Object.hasOwn(ICONS, name) ? ICONS[name] : ICONS.etiqueta}"/></svg>`;
/* Emoji guardado en los datos → icono. Lo que no esté aquí sale como una etiqueta. */
const EMOJI_ICON = {
  '🛟': 'salvavidas', '🏖': 'playa', '🏝': 'playa', '🌴': 'playa', '✈': 'avion', '🧳': 'avion', '🌍': 'avion', '💻': 'portatil', '📱': 'movil', '🚗': 'coche', '🏍': 'moto', '🛵': 'moto', '🏠': 'casa', '🏡': 'casa',
  '🎓': 'birrete', '📚': 'libro', '🎁': 'regalo', '🎄': 'regalo', '🎸': 'musica', '🎵': 'musica', '🎶': 'musica', '🎤': 'musica', '🐶': 'huella', '🐕': 'huella', '🐱': 'huella', '🐾': 'huella', '💍': 'anillo', '🌱': 'brote', '🌿': 'hoja',
  '🪩': 'copa', '🍸': 'copa', '🍻': 'copa', '🍺': 'copa', '🤿': 'mascara', '🏄': 'ola', '🌊': 'ola', '🎾': 'raqueta', '🏓': 'raqueta', '🏸': 'raqueta', '🏋': 'mancuerna', '💪': 'mancuerna', '👫': 'personas', '👥': 'personas', '🎬': 'claqueta', '🎭': 'claqueta',
  '🧗': 'montana', '⛰': 'montana', '🏔': 'montana', '🥾': 'montana', '🎮': 'juego', '🎲': 'juego', '✨': 'destello', '⭐': 'estrella', '❤': 'corazon', '🎉': 'ticket', '🎟': 'ticket', '📸': 'camara', '📷': 'camara', '🍽': 'cubiertos', '☕': 'taza', '🛍': 'bolsa', '🛒': 'carrito',
  '🐷': 'hucha', '💰': 'moneda', '💶': 'billete', '🎯': 'diana', '🧘': 'calma', '💊': 'salud', '📺': 'pantalla', '📦': 'caja',
};
/** Icono de algo de la app (icon) o de algo guardado con emoji (metas y tipos de ocio tuyos). */
const iconOf = x => ic(x.icon || EMOJI_ICON[[...String(x.emoji || '')][0]] || 'etiqueta');
/** Texto sin emojis. Si no queda nada, se deja como estaba. */
const sinEmojis = s => { const a = String(s ?? ''); return a.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}][\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}\p{Extended_Pictographic}\p{Regional_Indicator}]*/gu, ' ').replace(/[^\S\n\u00a0\u202f]+/g, ' ').trim() || a; };
/** Para enseñar un texto tuyo (nota, meta, antojo…): sin emojis y escapado. En los campos de editar va esc(), tal cual. */
const show = s => esc(sinEmojis(s));

function niceDate(iso) {
  const t = todayISO();
  if (iso === t) return 'Hoy';
  if (iso === addDays(t, -1)) return 'Ayer';
  const d = fromISO(iso);
  return `${cap(WEEKDAYS[d.getDay()])} ${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
}

/** Convierte "1.234,56", "-12,50 €", "12.50" o "(3,20)" en número. */
function parseAmount(raw) {
  if (raw == null) return NaN;
  if (typeof raw === 'number') return raw;
  let s = String(raw).replace(/eur/gi, '').replace(/[€\s ]/g, '').replace(/^\+/, '').replace(/[−–]/g, '-');
  const neg = /^-/.test(s) || /-$/.test(s) || /^\(.*\)$/.test(s);
  s = s.replace(/[-()]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) { const parts = s.split(','); const dec = parts.pop(); s = parts.join('') + '.' + dec; }
  else if (ld > -1) {
    const dots = (s.match(/\./g) || []).length;
    if (dots > 1 || s.length - ld - 1 === 3) s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return isNaN(n) ? NaN : (neg ? -n : n);
}

function validISO(y, m, d) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getMonth() !== m - 1) return null;
  return toISO(dt);
}

/** Fechas "fuertes": 2026-11-13, 13/11/2026, 13-11-26, 13.11.2026 */
function parseDateStrict(s) {
  s = String(s || '').trim();
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validISO(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return validISO(+m[3], +m[2], +m[1]);
  return null;
}
const MONTH_DATE_RE = /\b(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(?:\s*(?:de\s+)?(\d{4}))?/i;
/** Además de las fuertes: "13 nov", "13 de noviembre", "13/11" */
function parseDateLoose(s) {
  const strict = parseDateStrict(s);
  if (strict) return strict;
  const now = new Date();
  const fix = iso => (iso && iso > addDays(todayISO(), 1)) ? addDays(iso, -365) : iso;
  let m = norm(s).match(MONTH_DATE_RE);
  if (m) {
    const mi = MONTHS_S.indexOf(m[2] === 'set' ? 'sep' : m[2]) + 1;
    const iso = validISO(m[3] ? +m[3] : now.getFullYear(), mi, +m[1]);
    return m[3] ? iso : fix(iso);
  }
  m = String(s).match(/\b(\d{1,2})\/(\d{1,2})\b(?!\/)/);
  if (m) return fix(validISO(now.getFullYear(), +m[2], +m[1]));
  return null;
}

function cleanNote(s) {
  let t = String(s || '')
    .replace(/\b(compra|pago)\s+(con\s+)?(en\s+)?(tarj(eta)?\.?|tj\.?|m[oó]vil)?(\s+(de\s+)?(cr[eé]dito|d[eé]bito))?/gi, ' ')
    .replace(/\btransacci[oó]n\b|\brecibo\b|\badeudo\b|\btarj(eta)?\b\.?\s*\d*|\b\d{4,}\b|\b\d*x{3,}\d*\b|\*+\d+/gi, ' ')
    .replace(/,?\s+s\.?\s?[al]\.?(u\.?)?\s*$/i, '')
    .replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(/^(en|por|con|de|a)\s+|\s+(en|por|con|de|a)$/i, '').trim();
  if (t && t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase());
  return cap(t.slice(0, 40));
}

function merchantKey(s) { return words(s).filter(x => x.length > 1 && !/^\d+$/.test(x)).slice(0, 2).join(' '); }
/** Clave aprendida para este texto: la exacta o, si no, la que empieza por la misma palabra ("Fifo" → "fifo diving"). */
function learnedKey(s) {
  const k = merchantKey(s);
  if (!k) return null;
  if (state.merchantMap[k]) return k;
  const w0 = k.split(' ')[0];
  if (w0.length < 4 || /^(bizum|compra|pago|recibo|transferencia|cafe|bar|super|tienda|restaurante)$/.test(w0)) return null;
  return Object.keys(state.merchantMap).find(x => x.split(' ')[0] === w0) || null;
}

function autoCat(text) {
  if (!text) return null;
  const k = learnedKey(text);
  if (k) return state.merchantMap[k];
  const w = words(text), ws = ' ' + w.join(' ') + ' ', joined = w.join('');
  for (const [cat, keys] of RULES) {
    for (const key of keys) {
      if (key.includes(' ')) { if (ws.includes(' ' + key + ' ')) return cat; }
      else if (w.includes(key) || (key.length >= 6 && joined.includes(key))) return cat;
    }
  }
  return null;
}
/** Aprende "este comercio va en esta categoría (y tipo de ocio)". La próxima vez se pone solo. */
function learn(note, cat, sub = '') {
  const k = merchantKey(note);
  if (!k) return;
  state.merchantMap[k] = cat;
  state.merchantSub = state.merchantSub || {};
  if (cat === 'ocio' && sub) state.merchantSub[k] = sub; else delete state.merchantSub[k];
}
const subsOf = cat => (cat === 'ocio' ? [...OCIO_SUBS, ...(state.ocioSubs || [])] : []);
const subOf = (cat, id) => (id ? subsOf(cat).find(s => s.id === id) || null : null);
/** Tipo de ocio: primero lo aprendido, luego palabras clave. */
function guessSub(text) {
  if (!text) return '';
  const k = learnedKey(text);
  if (k && state.merchantMap[k] === 'ocio' && state.merchantSub?.[k]) return state.merchantSub[k];
  const w = words(text), ws = ' ' + w.join(' ') + ' ', joined = w.join('');
  for (const [sub, keys] of SUB_RULES) {
    for (const key of keys) {
      if (key.includes(' ') ? ws.includes(' ' + key + ' ') : (w.includes(key) || (key.length >= 6 && joined.includes(key)))) return sub;
    }
  }
  return '';
}
const learnedCat = text => { const k = learnedKey(text); return (k && state.merchantMap[k]) || null; };

const loadedScripts = {};
function loadScript(src) {
  if (!loadedScripts[src]) {
    loadedScripts[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = () => { delete loadedScripts[src]; rej(new Error('sin conexión')); };
      document.head.appendChild(s);
    });
  }
  return loadedScripts[src];
}

/* =====================================================================
   Datos
   ===================================================================== */
const DEFAULT = () => ({
  v: 1,
  settings: { income: 0, saveGoal: 0, startDay: 1, hoursMonth: 160, onboarded: false, lastBackup: null },
  expenses: [],   // {id, amount, cat, note, date, ts, source, recurringId?, sub?, extra?, fixed?}  extra = imprevisto (va aparte); fixed = marcado a mano como fijo o variable
  fixedMap: {},   // comercio → true (fijo cada mes) / false (variable), aprendido al marcarlo
  recurring: [],  // {id, name, amount, cat, day, created}
  goals: [],      // {id, name, emoji, target, saved, created}
  wishlist: [],   // {id, name, price, created, waitH, status: waiting|bought|resisted, decided, offer?, moved?, goalId?}  offer = ofrecer pasar el dinero a una meta; moved = lo que ya has pasado, y a cuál
  noSpend: [],    // fechas ISO marcadas como "hoy no he gastado"
  merchantMap: {},
  merchantSub: {},  // comercio → tipo de ocio aprendido
  ocioSubs: [],     // tipos de ocio creados por el usuario {id, emoji, name}
  badges: {},
  resistedTotal: 0,
  dismissed: {},
  weekly: {},     // { lunesISO: { done, goal } } revisión semanal
  paydays: {},    // { inicioDelMesISO: { amount, goalId? } | { skip: true } } día de cobro: ahorro ya apartado
});

/* ---------- Datos que vienen de fuera (copia restaurada o nube) ----------
   Cada dato conocido se deja en su tipo correcto, para que un archivo manipulado no pueda
   colar código ni bloquear la app. Los datos normales salen idénticos (la mezcla entre
   dispositivos depende de eso) y lo que no se conoce se conserva, por si es de una versión más nueva. */
const isId = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !(v in {});
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && toISO(fromISO(v)) === v;
function cleanState(raw) {
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = v => { const n = typeof v === 'number' ? v : parseAmount(v); return isFinite(n) ? n : 0; };
  const str = (v, max = 5000) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, max);
  const id = (v, o, i) => { if (isId(v)) return v; const t = String(v ?? '').replace(/[^\w-]/g, '').slice(0, 64); return isId(t) ? t : i === undefined ? undefined : 'sin-id-' + i; };   // siempre el mismo resultado: la mezcla se guía por el id
  const cat = v => (isId(v) ? v : 'otros');
  const day = (v, ts) => (isDay(v) ? v : typeof ts === 'number' && isDay(toISO(new Date(ts))) ? toISO(new Date(ts)) : todayISO());
  const emoji = v => str(v, 16).replace(/[<>&"'`]/g, '') || '✨';
  // fix(o, {campo: función}): solo toca los campos que existen
  const fix = (o, rules, i) => { const out = { ...o }; delete out['__proto__']; for (const k in rules) if (k in out) { const v = rules[k](out[k], out, i); if (v === undefined) delete out[k]; else out[k] = v; } return out; };
  const list = (v, need, rules) => (Array.isArray(v) ? v : []).filter(obj).map((o, i) => fix({ ...need, ...o }, rules, i));
  const map = (v, okKey, val) => Object.fromEntries(Object.entries(obj(v) ? v : {}).filter(([k]) => !(k in {}) && okKey(k)).map(([k, x]) => [k, val(x)]).filter(([, x]) => x !== undefined));
  const any = () => true;
  const opt = test => v => (test(v) ? v : undefined);
  const bool = v => !!v;
  return fix(raw, {
    settings: v => fix(obj(v) ? v : {}, {
      income: num, saveGoal: num, hoursMonth: num, startDay: x => Math.min(31, Math.max(1, Math.round(num(x)) || 1)),
      onboarded: bool, calm: bool, theme: opt(isId), accent: opt(isId), startedOn: opt(isDay), lastBackup: x => (isDay(x) ? x : null),
    }),
    expenses: v => list(v, { id: '', amount: 0, cat: 'otros', date: '' }, {
      id, amount: num, cat, note: x => str(x), date: (x, o) => day(x, o.ts), ts: num, source: x => (isId(x) ? x : 'manual'),
      recurringId: x => id(x), sub: opt(isId), extra: bool, fixed: opt(x => typeof x === 'boolean'),
    }),
    recurring: v => list(v, { id: '', name: '', amount: 0, cat: 'otros', day: 1 }, {
      id, name: x => str(x), amount: num, cat, day: x => Math.min(31, Math.max(1, Math.round(num(x)) || 1)), created: opt(isDay),
    }),
    goals: v => list(v, { id: '', name: '', emoji: '🛟', target: 0, saved: 0 }, { id, name: x => str(x), emoji, target: num, saved: num, created: opt(isDay) }),
    wishlist: v => list(v, { id: '', name: '', price: 0, created: 0, waitH: 48, status: 'waiting' }, {
      id, name: x => str(x), price: num, created: num, waitH: num, status: x => (isId(x) ? x : 'waiting'), decided: num, offer: bool, moved: num, goalId: opt(isId),
    }),
    ocioSubs: v => list(v, { id: '', name: '', emoji: '✨' }, { id, name: x => str(x), emoji }),
    noSpend: v => (Array.isArray(v) ? v : []).filter(isDay),
    merchantMap: v => map(v, any, opt(isId)),
    merchantSub: v => map(v, any, opt(isId)),
    fixedMap: v => map(v, any, opt(x => typeof x === 'boolean')),
    badges: v => map(v, isId, x => (isDay(x) ? x : x ? todayISO() : undefined)),
    dismissed: v => map(v, any, x => (x ? true : undefined)),
    weekly: v => map(v, isDay, w => (obj(w) ? fix(w, {
      done: bool,
      goal: g => (obj(g) ? fix(g, { type: x => (isId(x) ? x : 'total'), cat, label: x => str(x), limit: num, target: x => Math.min(7, Math.max(1, Math.round(num(x)) || 1)) }) : null),
    }) : undefined)),
    paydays: v => map(v, isDay, x => (obj(x) ? fix(x, { amount: num, goalId: opt(isId), skip: bool }) : undefined)),
    resistedTotal: num,
    mig: v => (obj(v) ? v : {}),
  });
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT();
    const s = JSON.parse(raw), d = DEFAULT();
    return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
  } catch (e) { return DEFAULT(); }
}
let state = load();
/* Una sola vez: la peluquería deja de ser "Compras" y pasa a "Salud y cuidado" (gasto habitual, no capricho). */
(function migratePeluqueria() {
  state.mig = state.mig || {};
  if (state.mig.peluq) return;
  const isPeluq = t => /peluq|barber|hairsal|\bhair\b|estetica|manicura/.test(norm(t));
  const keys = new Set();
  for (const e of state.expenses) if (e.cat === 'compras' && isPeluq(e.note)) { e.cat = 'salud'; keys.add(merchantKey(e.note)); }
  for (const r of state.recurring) if (r.cat === 'compras' && isPeluq(r.name)) r.cat = 'salud';
  for (const k of Object.keys(state.merchantMap)) if (state.merchantMap[k] === 'compras' && (isPeluq(k) || keys.has(k))) state.merchantMap[k] = 'salud';
  state.mig.peluq = 1;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* sin espacio */ }
})();
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('No se ha podido guardar (¿memoria llena?)', { icon: 'info' }); }
}
function save() {
  persist();
  syncSoon();
}

const ui = { tab: 'hoy', sub: 'metas', monthOffset: 0, cat: null, day: null, fv: null };   // fv: fijos | variables desplegado en Mes   // sub: parte de la pestaña Ahorro (metas | pistas)

/* =====================================================================
   Lógica: periodos, presupuesto, racha, gastos fijos
   ===================================================================== */
function periodRange(offset = 0, refISO = todayISO()) {
  const S = state.settings.startDay || 1;
  const r = fromISO(refISO);
  let y = r.getFullYear(), m = r.getMonth();
  if (r.getDate() < clampDay(y, m, S)) m -= 1;
  const base = new Date(y, m + offset, 1);
  y = base.getFullYear(); m = base.getMonth();
  const start = toISO(new Date(y, m, clampDay(y, m, S)));
  const nx = new Date(y, m + 1, 1);
  const end = addDays(toISO(new Date(nx.getFullYear(), nx.getMonth(), clampDay(nx.getFullYear(), nx.getMonth(), S))), -1);
  const label = S === 1
    ? `${cap(MONTHS[m])} ${y}`
    : `${fromISO(start).getDate()} ${MONTHS_S[fromISO(start).getMonth()]} – ${fromISO(end).getDate()} ${MONTHS_S[fromISO(end).getMonth()]}`;
  return { start, end, days: diffDays(start, end) + 1, key: start, label };
}
const inRange = p => state.expenses.filter(e => e.date >= p.start && e.date <= p.end);
/** Imprevistos y gastos gordos: van aparte, no cuentan en el día a día. */
const daily = arr => arr.filter(e => !e.extra);

function recurringDateIn(r, p) {
  const s = fromISO(p.start);
  for (let i = 0; i < 2; i++) {
    const b = new Date(s.getFullYear(), s.getMonth() + i, 1);
    const iso = toISO(new Date(b.getFullYear(), b.getMonth(), clampDay(b.getFullYear(), b.getMonth(), r.day)));
    if (iso >= p.start && iso <= p.end) return iso;
  }
  return null;
}
/** ¿Ese fijo cuenta en esa fecha? Desde el mes en que lo añadiste (aunque su día ya hubiera pasado:
    el alquiler del día 1 añadido el 4 también es de este mes), pero nunca antes de empezar a usar la app. */
function recurringCounts(r, iso) {
  if (r.created && iso < periodRange(0, r.created).start) return false;
  const st = state.settings.startedOn;
  return !(st && iso < st);
}
/** Apunta solos los gastos fijos cuando llega su día. */
function applyRecurring() {
  const t = todayISO();
  let added = 0;
  for (const off of [-1, 0]) {
    const p = periodRange(off);
    for (const r of state.recurring) {
      const iso = recurringDateIn(r, p);
      if (!iso || iso > t || !recurringCounts(r, iso)) continue;
      if (state.expenses.some(e => e.recurringId === r.id && e.date === iso)) continue;
      state.expenses.push({ id: uid(), amount: r.amount, cat: r.cat, note: r.name, date: iso, ts: Date.now(), source: 'fijo', recurringId: r.id });
      added++;
    }
  }
  if (added) save();
}
/** Fijos de este periodo que aún no han llegado: [{ r, iso }]. */
function pendingRecurringList(p) {
  const t = todayISO();
  return state.recurring.map(r => ({ r, iso: recurringDateIn(r, p) })).filter(x => x.iso && x.iso > t).sort((a, b) => a.iso.localeCompare(b.iso));
}
function pendingRecurring(p) {
  const t = todayISO();
  return state.recurring.reduce((a, r) => {
    const iso = recurringDateIn(r, p);
    return a + (iso && iso > t ? r.amount : 0);
  }, 0);
}

/** Presupuesto de un periodo. El primer mes (si empiezas a usar la app a mitad)
    es proporcional a los días que quedan: lo de antes ya lo gastaste sin apuntarlo. */
function periodBudget(p) {
  const s = state.settings;
  const full = s.income > 0 ? Math.max(0, s.income - (s.saveGoal || 0)) : 0;
  const st = s.startedOn;
  if (full && st && st > p.start && st <= p.end) return full * (diffDays(st, p.end) + 1) / p.days;
  return full;
}

/** Cuentas del mes en curso. plus: un gasto imaginario, para saber cómo quedarían (no se guarda). */
function budgetInfo(plus) {
  const s = state.settings, p = periodRange(0), t = todayISO();
  const all = inRange(p);
  if (plus && plus.date >= p.start && plus.date <= p.end) all.push(plus);
  const ex = daily(all), spent = sum(ex);
  const spentToday = sum(ex.filter(e => e.date === t && !isFixed(e)));   // un fijo que llega hoy no se come el "Hoy puedes gastar"
  const extra = sum(all.filter(e => e.extra));
  const budget = periodBudget(p);
  const firstMonth = !!(s.startedOn && s.startedOn > p.start && s.startedOn <= p.end);
  const pending = pendingRecurring(p);
  const daysLeft = diffDays(t, p.end) + 1;
  const remaining = budget - spent - pending;
  const startOfDay = budget - (spent - spentToday) - pending;
  const perDay = startOfDay / daysLeft;
  return { p, budget, spent, spentToday, pending, daysLeft, remaining, daily: perDay, todayLeft: perDay - spentToday, hasBudget: budget > 0, firstMonth, extra };
}

const HABIT_SOURCES = ['manual', 'ocr', 'paste', 'wish', 'ia'];
function loggedDays() {
  const set = new Set(state.noSpend);
  for (const e of state.expenses) if (HABIT_SOURCES.includes(e.source)) set.add(e.date);
  return set;
}
/** Racha "con perdón": un día suelto sin apuntar no la rompe; dos seguidos, sí. */
function streak() {
  const days = loggedDays();
  let d = todayISO();
  if (!days.has(d)) d = addDays(d, -1);
  let count = 0, miss = 0;
  for (let i = 0; i < 2000; i++) {
    if (days.has(d)) { count++; miss = 0; }
    else if (++miss >= 2) break;
    d = addDays(d, -1);
  }
  return count;
}
function noSpendDays() {
  const spentDays = new Set(state.expenses.filter(e => !isFixed(e)).map(e => e.date));
  return state.noSpend.filter(d => !spentDays.has(d));
}

/* =====================================================================
   Revisión semanal (1 minuto): cómo fue la semana pasada + una intención.
   Semanas de lunes a domingo. Sin gastos fijos: así se ven los hábitos.
   ===================================================================== */
const weekStart = (iso = todayISO()) => addDays(iso, -((fromISO(iso).getDay() + 6) % 7));
const habitExp = (from, to) => state.expenses.filter(e => !isFixed(e) && !e.extra && e.date >= from && e.date <= to);
const round5 = n => Math.max(5, Math.round(n / 5) * 5);

function weekStats(mon) {
  const sun = addDays(mon, 6), list = habitExp(mon, sun);
  const byCat = {};
  list.forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + e.amount; });
  const perDay = [...Array(7)].map((_, i) => { const d = addDays(mon, i); return { d, v: sum(list.filter(e => e.date === d)) }; });
  const logged = loggedDays();
  const zenSet = new Set(noSpendDays());
  const resisted = state.wishlist.filter(w => w.status === 'resisted' && w.decided && (d => d >= mon && d <= sun)(toISO(new Date(w.decided))));
  return {
    mon, sun, list, total: sum(list),
    cats: Object.entries(byCat).sort((a, b) => b[1] - a[1]),
    perDay,
    zen: perDay.filter(x => zenSet.has(x.d)).length,
    active: perDay.filter(x => logged.has(x.d)).length,
    resisted,
  };
}
const weekLabel = mon => {
  const a = fromISO(mon), b = fromISO(addDays(mon, 6));
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MONTHS_S[b.getMonth()]}` : `${a.getDate()} ${MONTHS_S[a.getMonth()]} – ${b.getDate()} ${MONTHS_S[b.getMonth()]}`;
};

/** Intenciones posibles para esta semana, a partir de cómo fue la pasada. */
function weekGoalOptions(w) {
  const opts = [];
  if (w.total > 0) { const limit = round5(w.total * 0.9); opts.push({ type: 'total', limit, label: `Gastar menos de ${limit} € esta semana` }); }
  const want = w.cats.find(([c, v]) => catOf(c).type === 'want' && v >= 10);
  if (want) { const limit = round5(want[1] * 0.75); opts.push({ type: 'cat', cat: want[0], limit, label: `Menos de ${limit} € en ${catOf(want[0]).name.toLowerCase()}` }); }
  const n = Math.min(3, w.zen + 1);
  opts.push({ type: 'zen', target: n, label: `${n} ${n === 1 ? 'día' : 'días'} sin gastar` });
  return opts;
}
function weekGoalProgress(g, mon = weekStart()) {
  const t = todayISO();
  if (g.type === 'zen') { const v = noSpendDays().filter(d => d >= mon && d <= t).length; return { v, max: g.target, done: v >= g.target }; }
  const v = sum(habitExp(mon, t).filter(e => g.type !== 'cat' || e.cat === g.cat));
  return { v, max: g.limit, over: v > g.limit };
}

function weeklyCardHTML() {
  const mon = weekStart(), wk = state.weekly[mon];
  if (!wk?.done) {
    if (state.dismissed['week' + mon]) return '';
    const w = weekStats(addDays(mon, -7));
    if (!w.list.length && !w.zen) return '';   // la semana pasada no hubo nada que revisar
    return `<div class="card hint">${ic('calendario')} <b>Tu semana en 1 minuto</b><br><span class="muted small">Cómo fue la semana pasada y, si quieres, una pequeña intención para esta.</span>
      <div style="margin-top:10px"><button class="btn sm primary" data-action="weekOpen">Empezar</button></div>
      <button class="x" data-action="dismiss" data-k="week${mon}" aria-label="Ahora no">${ICON_X}</button></div>`;
  }
  if (!wk.goal) return '';
  const g = wk.goal, p = weekGoalProgress(g, mon);
  let body;
  if (g.type === 'zen') {
    body = `<div class="week-dots">${[...Array(g.target)].map((_, i) => `<i class="${i < p.v ? 'on' : ''}"></i>`).join('')}</div>
      <div class="muted small">${p.done ? '¡Conseguido!' : `Llevas ${p.v} de ${esc(g.target)}. Marca "Hoy no he gastado nada" cuando toque.`}</div>`;
  } else {
    body = p.over ? `<div class="muted small" style="margin-top:6px">Esta semana se ha estirado un poco, y está bien: pasa. El lunes, semana nueva.</div>`
      : `<div class="bar" style="margin:10px 0 6px"><i style="width:${Math.min(100, p.v / p.max * 100)}%"></i></div>
      <div class="muted small">Llevas ${money(p.v)} · te quedan ${money(p.max - p.v)}</div>`;
  }
  return `<section class="card"><div class="week-goal-head"><b>${ic('diana')} Esta semana: ${show(g.label)}</b><button class="btn link" data-action="weekOpen">Ver resumen</button></div>${body}</section>`;
}

let wkr = null;   // revisión abierta
function weekOpen() {
  const mon = weekStart(), w = weekStats(addDays(mon, -7));
  const options = weekGoalOptions(w), cur = state.weekly[mon]?.goal;
  const pick = cur ? options.findIndex(o => o.type === cur.type) : -1;
  wkr = { step: 0, mon, w, prev: weekStats(addDays(mon, -14)), options, pick: state.weekly[mon]?.done && !cur ? 'none' : pick };
  openSheet(weekHTML(), 'week');
}
function weekWins(w, prev) {
  const wins = [];
  if (prev.total > 0 && w.total < prev.total - 1) wins.push(['tendencia', `${moneyR(prev.total - w.total)} menos que la semana anterior`]);
  if (w.zen) wins.push(['hoja', `${w.zen} ${w.zen === 1 ? 'día' : 'días'} sin gastar`]);
  if (w.resisted.length) wins.push(['escudo', `Resististe ${w.resisted.length === 1 ? 'un antojo' : w.resisted.length + ' antojos'} (${moneyR(sum(w.resisted.map(x => ({ amount: x.price }))))})`]);
  if (w.active >= 4) wins.push(['lapiz', `Apuntaste tus gastos ${w.active} de 7 días`]);
  const calm = w.perDay.filter(x => x.v > 0).sort((a, b) => a.v - b.v)[0];
  if (calm && wins.length < 3 && w.perDay.filter(x => x.v > 0).length > 1) wins.push(['calma', `Tu día más tranquilo: el ${WEEKDAYS[fromISO(calm.d).getDay()]} (${money(calm.v)})`]);
  return wins.slice(0, 3);
}
function weekHTML() {
  const { step, w, prev, options } = wkr, N = 4;
  const head = `<div class="ob-step">${step + 1} de ${N} · Semana del ${weekLabel(w.mon)}</div>`;
  let body = '';
  if (step === 0) {
    const max = Math.max(...w.perDay.map(x => x.v), 1);
    let cmp = '';
    if (prev.total > 0) {
      const diff = w.total - prev.total;
      cmp = Math.abs(diff) < 1 ? 'Igual que la semana anterior.'
        : diff < 0 ? `<b>${moneyR(-diff)} menos</b> que la semana anterior.`
        : `${moneyR(diff)} más que la semana anterior. Sin drama: para eso lo miramos.`;
    }
    body = `<h2>La semana pasada gastaste</h2><div class="big-number">${moneyR(w.total)}</div>
      <p class="muted small">Sin contar gastos fijos ni imprevistos. ${cmp}</p>
      <div class="week-bars">${w.perDay.map(x => `<div><i style="height:${Math.max(4, x.v / max * 100)}%;${x.v ? '' : 'opacity:.35'}"></i><span>${'LMXJVSD'[(fromISO(x.d).getDay() + 6) % 7]}</span></div>`).join('')}</div>`;
  } else if (step === 1) {
    body = `<h2>¿Dónde se fue?</h2>${w.cats.length ? `<div class="week-cats">${w.cats.slice(0, 3).map(([c, v]) => `<div class="week-cat"><span class="ico">${iconOf(catOf(c))}</span>
        <span class="grow"><b>${catOf(c).name}</b><span class="bar"><i style="width:${v / w.total * 100}%;background:${catOf(c).color}"></i></span></span><b class="num">${moneyR(v)}</b></div>`).join('')}</div>
        ${w.cats.length > 3 ? `<p class="muted small">Y ${moneyR(w.total - w.cats.slice(0, 3).reduce((s, x) => s + x[1], 0))} en el resto.</p>` : ''}`
      : '<p class="muted">No apuntaste gastos (aparte de los fijos).</p>'}`;
  } else if (step === 2) {
    const wins = weekWins(w, prev);
    body = `<h2>Lo que salió bien</h2><ul class="week-wins">${(wins.length ? wins : [['brote', 'Estás aquí, revisando tu semana: eso ya es un paso.']]).map(([e, t]) => `<li><span>${ic(e)}</span><span>${t}</span></li>`).join('')}</ul>`;
  } else {
    body = `<h2>Una intención para esta semana</h2><p class="muted small">Opcional y sin castigos: solo una pista para tener en mente.</p>
      <div class="week-opts">${options.map((o, i) => `<button class="week-opt ${wkr.pick === i ? 'on' : ''}" data-action="weekPick" data-i="${i}">${esc(o.label)}</button>`).join('')}
      <button class="week-opt ${wkr.pick === 'none' ? 'on' : ''}" data-action="weekPick" data-i="none">Esta semana, solo observar</button></div>`;
  }
  const last = step === N - 1;
  return `${sheetHead('')}<div class="wk-review">${head}${body}
    <button class="btn primary w100" data-action="${last ? 'weekDone' : 'weekNext'}" ${last && wkr.pick === -1 ? 'disabled' : ''}>${last ? 'Listo' : 'Siguiente'}</button>
    ${step ? '<button class="btn link w100" data-action="weekBack">Atrás</button>' : ''}</div>`;
}
function weekDone() {
  const o = wkr.pick === 'none' ? null : wkr.options[wkr.pick];
  state.weekly[wkr.mon] = { done: true, goal: o ? { ...o } : null };
  // Guarda solo las últimas semanas para que no crezca sin fin
  Object.keys(state.weekly).sort().slice(0, -12).forEach(k => delete state.weekly[k]);
  save(); closeSheet(); render(); confetti();
  toast(o ? 'Intención guardada. ¡Buena semana!' : 'Revisión hecha. ¡Buena semana!', { icon: 'check' });
}

/* =====================================================================
   Día de cobro: apartar el ahorro antes de gastar.
   La tarjeta sale PAY_DAYS días desde el día de cobro y luego se va sin reproches.
   El dinero lo mueves tú en el banco; aquí solo se apunta en la meta.
   ===================================================================== */
const PAY_DAYS = 7;
const moneyShort = n => (n % 1 ? money(n) : moneyR(n));   // 150 €, no 150,00 €
const openGoals = () => state.goals.filter(g => g.saved < g.target);
const payWanted = () => state.settings.onboarded && (state.settings.saveGoal > 0 || openGoals().length > 0);
/** Inicio del mes con el ahorro aún por apartar, o null si no toca. */
function payPending() {
  const p = periodRange(0), st = state.settings.startedOn;
  if (!payWanted() || (st && st > p.start) || diffDays(p.start, todayISO()) >= PAY_DAYS) return null;
  // Una marca cercana también vale: si cambias el día de cobro en Ajustes, no se pide dos veces
  return Object.keys(state.paydays).some(k => Math.abs(diffDays(k, p.start)) < 15) ? null : p.start;
}
const nextPayday = () => payPending() || periodRange(1).start;
/** Meta que recibe el ahorro: la que acabas de elegir, la de la última vez o la primera sin acabar. */
function payGoal() {
  const open = openGoals(), last = Object.keys(state.paydays).sort().reverse().map(k => state.paydays[k].goalId).find(Boolean);
  return open.find(g => g.id === ui.payGoal) || open.find(g => g.id === last) || open[0] || null;
}
function payCardHTML() {
  const key = payPending();
  if (!key) return '';
  const n = state.settings.saveGoal, g = payGoal(), open = openGoals();
  const dest = g ? show(g.name) : 'tu cuenta de ahorro';
  return `<section class="card pay">
    <div class="label">${ic('billete')} ${key === todayISO() ? 'Hoy es día de cobro' : '¿Ya has cobrado?'}</div>
    <h3>Pasa ${n > 0 ? moneyShort(n) : 'algo'} a ${dest}</h3>
    <p class="muted small">Hazlo en la app de tu banco y vuelve.${n > 0 ? ' Tu «Hoy puedes gastar» ya cuenta con ello.' : ''}</p>
    ${open.length > 1 ? `<div class="chips">${open.map(x => `<button class="chip ${x === g ? 'on' : ''}" aria-pressed="${x === g}" data-action="payPick" data-id="${esc(x.id)}">${iconOf(x)} ${show(x.name)}</button>`).join('')}</div>` : ''}
    ${n > 0 ? '<button class="btn primary w100" data-action="payDone">Hecho, ya lo he pasado</button><button class="btn link" data-action="payOther">He pasado otra cantidad</button>'
    : '<button class="btn primary w100" data-action="payOther">Apuntar cuánto he pasado</button>'}
    ${g ? '' : '<button class="btn link" data-action="newGoal">Ponerle una meta a ese ahorro</button>'}
    <button class="x" data-action="paySkip" aria-label="Este mes no">${ICON_X}</button>
  </section>`;
}
/** Suma (o resta) a una meta por su id. Devuelve la meta, o undefined si no hay. */
function addToGoal(id, v) {
  const g = state.goals.find(x => x.id === id);
  if (g) g.saved = Math.max(0, Math.round((g.saved + v) * 100) / 100);
  return g;
}
function payDone(n) {
  const key = payPending(), g = payGoal();
  if (!key || !(n > 0)) return;
  const id = g && g.id, now = addToGoal(id, n);
  state.paydays[key] = { amount: n, ...(id ? { goalId: id } : {}) };
  Object.keys(state.paydays).sort().slice(0, -24).forEach(k => delete state.paydays[k]);
  save(); render(); confetti();
  toast(!now ? `${moneyShort(n)} apartados. Lo demás ya es para vivir` : now.saved >= now.target ? `¡Meta "${now.name}" conseguida!` : `${moneyShort(n)} más para ${now.name}`,
    { icon: 'hucha', undo: () => { addToGoal(id, -n); delete state.paydays[key]; } });
  checkBadges();
}

/* =====================================================================
   Antojos que acaban en una meta
   Al decir «Ya no lo quiero» sale una tarjeta que ofrece pasar ese dinero a
   una meta. Se guarda en el antojo (offer) para que siga ahí si sales a la
   app del banco y vuelves. A los WISH_DAYS días se va sola.
   ===================================================================== */
const WISH_DAYS = 7;
const wishReadyAt = w => w.created + w.waitH * 3600e3;
const wishOffer = () => (openGoals().length ? state.wishlist.filter(w => w.offer && w.status === 'resisted' && Date.now() - w.decided < WISH_DAYS * 864e5).sort((a, b) => b.decided - a.decided)[0] : null) || null;
/** Antojo que ya se puede decidir. En Hoy sale WISH_DAYS días; luego espera en Ahorro sin insistir. */
const wishReady = () => state.wishlist.filter(w => w.status === 'waiting' && !state.dismissed['wish' + w.id] && (ms => ms >= 0 && ms < WISH_DAYS * 864e5)(Date.now() - wishReadyAt(w))).sort((a, b) => wishReadyAt(a) - wishReadyAt(b))[0] || null;
function wishOfferHTML() {
  const w = wishOffer();
  if (!w) return '';
  const g = payGoal(), open = openGoals();
  return `<section class="card pay wish-offer">
    <div class="label">${ic('escudo')} Te quedas con ${moneyShort(w.price)}</div>
    <h3>¿Los pasas a ${show(g.name)}?</h3>
    <p class="muted small">Hazlo en la app de tu banco y vuelve.</p>
    ${open.length > 1 ? `<div class="chips">${open.map(x => `<button class="chip ${x === g ? 'on' : ''}" aria-pressed="${x === g}" data-action="payPick" data-id="${esc(x.id)}">${iconOf(x)} ${show(x.name)}</button>`).join('')}</div>` : ''}
    <button class="btn primary w100" data-action="wishMove" data-id="${esc(w.id)}">Hecho, ya los he pasado</button><button class="btn link" data-action="wishMoveOther" data-id="${esc(w.id)}">He pasado otra cantidad</button>
    <button class="x" data-action="wishKeep" data-id="${esc(w.id)}" aria-label="No, gracias">${ICON_X}</button>
  </section>`;
}
function wishReadyHTML() {
  const w = wishReady();
  return !w ? '' : `<section class="card pay wish-ready">
    <div class="label">${ic('arena')} Ya puedes decidir</div>
    <h3>${show(w.name)} · ${moneyShort(w.price)}</h3>
    <p class="muted small">Ha pasado el tiempo. ¿Todavía lo quieres?</p>
    <div class="btn-row"><button class="btn ghost" data-action="wishBuy" data-id="${esc(w.id)}">Sí, lo compro</button><button class="btn good" data-action="wishResist" data-id="${esc(w.id)}">Ya no lo quiero</button></div>
    <button class="x" data-action="dismiss" data-k="wish${esc(w.id)}" aria-label="Ahora no: sigue en Ahorro">${ICON_X}</button>
  </section>`;
}
function wishMove(id, n) {
  const w = state.wishlist.find(x => x.id === id), g = payGoal();
  if (!w || !w.offer || !g || !(n > 0)) return;
  const gid = g.id, now = addToGoal(gid, n);
  delete w.offer; w.moved = n; w.goalId = gid;
  save(); render(); confetti();
  toast(now.saved >= now.target ? `¡Meta "${now.name}" conseguida!` : `${moneyShort(n)} más para ${now.name}`, { icon: 'hucha', undo: () => {
    addToGoal(gid, -n);
    const x = state.wishlist.find(y => y.id === id);
    if (x) { x.offer = true; delete x.moved; delete x.goalId; }
  } });
  checkBadges();
}

/* =====================================================================
   Detector de ahorro
   ===================================================================== */
function detectSubscriptions() {
  const res = new Map();
  for (const r of state.recurring) if (r.cat === 'subs') res.set('r' + r.id, { name: r.name, amount: r.amount });
  const since = periodRange(-3).start;
  const groups = {};
  for (const e of state.expenses) {
    if (e.date < since || isFixed(e) || catOf(e.cat).type !== 'want') continue;
    const k = merchantKey(e.note);
    if (k) (groups[k] = groups[k] || []).push(e);
  }
  for (const [k, arr] of Object.entries(groups)) {
    const months = new Set(arr.map(e => periodRange(0, e.date).key));
    if (months.size < 2 || arr.length > months.size * 1.5) continue;
    const avg = sum(arr) / arr.length;
    if (avg >= 1.5 && arr.every(e => Math.abs(e.amount - avg) <= avg * 0.12)) res.set('k' + k, { name: arr[arr.length - 1].note, amount: avg });
  }
  return [...res.values()];
}

function computeInsights() {
  const out = [];
  if (state.expenses.length < 5) return out;
  const t = todayISO(), p = periodRange(0), cur = daily(inRange(p));
  const variable = cur.filter(e => !isFixed(e));
  const elapsed = diffDays(p.start, t) + 1, frac = elapsed / p.days;
  const monthly = tot => (elapsed >= 7 ? tot / frac : tot);
  const b = budgetInfo();

  // Ritmo del mes
  if (b.hasBudget && b.remaining > 0 && elapsed >= 5 && variable.length >= 3) {   // si el mes ya se estiró, no se insiste
    const fixedTot = sum(cur.filter(e => isFixed(e))) + b.pending;
    const proj = fixedTot + sum(variable) / frac;
    if (proj > b.budget * 1.03) {
      const perDay = (proj - b.budget) / b.daysLeft;
      out.push({ id: 'pace', tone: 'tip', icon: 'brujula', title: 'Este mes va algo justo', text: `Si te apetece ajustar, con unos ${moneyR(Math.max(perDay, 1))} menos al día cuadra. Y si no, tampoco pasa nada.` });
    } else if (proj < b.budget * 0.95) {
      out.push({ id: 'pace', tone: 'good', icon: 'sol', title: 'Vas bien este mes', text: `A este ritmo acabarías con ≈ ${moneyR(b.budget - proj)} de margen. ¿Lo mandas a una meta cuando acabe el mes?` });
    }
  }

  // Suscripciones y pagos repetidos
  const subs = detectSubscriptions();
  if (subs.length) {
    const m = subs.reduce((a, s) => a + s.amount, 0);
    const cheapest = Math.min(...subs.map(s => s.amount));
    out.push({ id: 'subs', tone: 'tip', icon: 'pantalla', title: `${subs.length} ${subs.length === 1 ? 'pago que se repite' : 'pagos que se repiten'}: ${money(m)}/mes`, text: `Son ${moneyR(m * 12)} al año: ${subs.map(s => `${show(s.name)} (${money(s.amount)})`).join(', ')}. ¿Usas cada una al menos una vez por semana? Si no, cancélala y vuelve cuando la eches de menos.`, save: cheapest * 12, saveText: `Cancelar la más barata: ${moneyR(cheapest * 12)}/año` });
  }

  // Comida a domicilio
  const del = variable.filter(e => e.cat === 'delivery');
  if (del.length >= 2) {
    const mo = monthly(sum(del)), s = mo * 0.5 * 0.65 * 12;
    out.push({ id: 'delivery', tone: 'tip', icon: 'moto', title: `${del.length} pedidos a domicilio: ${money(sum(del))}`, text: `Truco TDAH: ten 2–3 "cenas de emergencia" en casa (pasta, huevos, congelados) para los días sin energía. Cambiar la mitad de los pedidos por eso ahorra mucho.`, save: s, saveText: `≈ ${moneyR(s)}/año` });
  }

  // Cafés
  const cafes = variable.filter(e => e.cat === 'cafe');
  if (cafes.length >= 6) {
    const mo = monthly(sum(cafes)), s = mo * 0.5 * 12;
    out.push({ id: 'cafe', tone: 'tip', icon: 'taza', title: `${cafes.length} cafés y snacks: ${money(sum(cafes))}`, text: `No hace falta dejarlos: prueba a llevar un termo dos días por semana o elige "días de café" fijos.`, save: s, saveText: `La mitad: ${moneyR(s)}/año` });
  }

  // Gastos hormiga
  const small = variable.filter(e => e.amount <= 8 && catOf(e.cat).type === 'want' && e.cat !== 'cafe');
  if (small.length >= 5) {
    const mo = monthly(sum(small)), s = mo * 0.5 * 12;
    out.push({ id: 'goteo', tone: 'tip', icon: 'gota', title: `Gastos hormiga: ${small.length} compras pequeñas`, text: `Compras de menos de 8 € que suman ${money(sum(small))} este mes. Una a una no se notan; juntas, sí.`, save: s, saveText: `Recortando la mitad: ${moneyR(s)}/año` });
  }

  // Categorías que se disparan
  // Solo meses completos (el primer mes que usas la app suele estar a medias)
  const firstDate = state.expenses.reduce((m, e) => (e.date < m ? e.date : m), t);
  const prev = [1, 2, 3].map(o => periodRange(-o)).filter(pp => pp.start >= firstDate)
    .map(pp => daily(inRange(pp)).filter(e => !isFixed(e))).filter(a => a.length >= 5);
  if (prev.length) {
    for (const c of CATS) {
      const avg = prev.reduce((a, arr) => a + sum(arr.filter(e => e.cat === c.id)), 0) / prev.length;
      const mine = variable.filter(e => e.cat === c.id), now = sum(mine);
      // Solo se proyecta a fin de mes lo que se compra a menudo (no un pago mensual suelto)
      const frequent = mine.length >= 4 && c.id !== 'subs' && c.id !== 'casa';
      const proj = elapsed >= 10 && frequent ? now / frac : now;
      if (avg >= 20 && proj > avg * 1.3 && proj - avg >= 25) {
        out.push({ id: 'spike-' + c.id, tone: 'warn', icon: c.icon, title: `${c.name}: más que de costumbre`, text: `Llevas ${money(now)} y sueles gastar ≈ ${moneyR(avg)} al mes.${proj !== now ? ` A este ritmo acabarías en ≈ ${moneyR(proj)}.` : ''} ¿Ha pasado algo especial o se ha colado la costumbre?` });
      }
    }
  }

  // Fines de semana
  if (variable.length >= 10) {
    const we = variable.filter(e => [0, 6].includes(fromISO(e.date).getDay()));
    const share = sum(we) / Math.max(sum(variable), 1);
    if (share > 0.5) out.push({ id: 'weekend', tone: 'tip', icon: 'calendario', title: `Los findes se llevan el ${Math.round(share * 100)} %`, text: 'De tus gastos variables, más de la mitad cae en sábado y domingo. Prueba a decidir el viernes cuánto quieres gastar el finde (y apúntalo en una nota).' });
  }

  // Sitio más repetido
  const byM = {};
  for (const e of variable) { const k = merchantKey(e.note); if (k) (byM[k] = byM[k] || []).push(e); }
  const covered = new Set(out.map(i => i.id));
  const top = Object.values(byM).filter(a => a.length >= 4 && a[0].cat !== 'super' && !covered.has(a[0].cat)).sort((a, b) => sum(b) - sum(a))[0];
  if (top) out.push({ id: 'top', tone: 'tip', icon: 'pin', title: `${show(top[top.length - 1].note)}: ${top.length} veces este mes`, text: `Suman ${money(sum(top))}. No está mal ni bien: solo para que lo sepas. ¿Te compensa?` });

  // 50/30/20
  if (state.settings.income > 0 && elapsed >= 10) {
    const wants = sum(cur.filter(e => catOf(e.cat).type === 'want'));
    const share = monthly(wants) / state.settings.income;
    if (share > 0.35) out.push({ id: '5030', tone: 'warn', icon: 'balanza', title: `Caprichos: ${Math.round(share * 100)} % de tus ingresos`, text: 'La regla 50/30/20 sugiere ≈ 30 % para caprichos. No es una ley, es una brújula: mira qué categoría de "caprichos" te aporta menos y empieza por ahí.' });
  }

  if (state.resistedTotal > 0) out.push({ id: 'resisted', tone: 'good', icon: 'escudo', title: `Has evitado gastar ${moneyR(state.resistedTotal)}`, text: 'Gracias a la lista de espera. Eso es dinero que sigue siendo tuyo.' });

  const order = { warn: 0, tip: 1, good: 2 };
  return out.filter(i => !state.dismissed['ins:' + i.id + ':' + p.key])
    .sort((a, b) => order[a.tone] - order[b.tone] || (b.save || 0) - (a.save || 0));
}

/* =====================================================================
   Logros
   ===================================================================== */
const BADGE_RULES = {
  first: () => state.expenses.some(e => HABIT_SOURCES.includes(e.source)),
  streak3: () => streak() >= 3,
  streak7: () => streak() >= 7,
  streak30: () => streak() >= 30,
  nospend1: () => noSpendDays().length >= 1,
  nospend5: () => { const p = periodRange(0); return noSpendDays().filter(d => d >= p.start && d <= p.end).length >= 5; },
  capture: () => state.expenses.some(e => e.source === 'ocr' || e.source === 'ia'),
  goal: () => state.goals.length > 0,
  goaldone: () => state.goals.some(g => g.saved >= g.target),
  resist: () => state.wishlist.some(w => w.status === 'resisted'),
  resist100: () => state.resistedTotal >= 100,
  underbudget: () => {
    const pp = periodRange(-1), b = periodBudget(pp); if (!b) return false;
    const ex = daily(inRange(pp));
    return ex.filter(e => !isFixed(e)).length >= 10 && sum(ex) <= b;
  },
  backup: () => !!state.settings.lastBackup,
};
function checkBadges() {
  const newly = BADGES.filter(b => !state.badges[b.id] && BADGE_RULES[b.id]());
  if (!newly.length) return;
  newly.forEach(b => { state.badges[b.id] = todayISO(); });
  save();
  newly.forEach((b, i) => setTimeout(() => celebrate(b), 700 + i * 3000));
}

/* =====================================================================
   UI básica: render, hojas, avisos, confeti
   ===================================================================== */
function render() {
  const views = { hoy: viewHoy, mes: viewMes, ahorro: viewAhorro };
  $('#view').innerHTML = views[ui.tab]();
  $$('.tabbar [data-tab]').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === ui.tab);
    b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false');
  });
  const n = new Date();
  $('#topTitle').innerHTML = { hoy: `Hoy<small>${cap(WEEKDAYS[n.getDay()])}, ${n.getDate()} de ${MONTHS[n.getMonth()]}</small>`, mes: 'Mes', ahorro: 'Ahorro' }[ui.tab];
  $('.topbar .icon-btn').hidden = ui.tab !== 'hoy';   // el engranaje vive en Hoy
}

let sheetKind = null;
const FULL_SHEETS = ['add', 'settings', 'ai'];   // a pantalla completa
function openSheet(html, kind = '') {
  const root = $('#sheetRoot');
  root.innerHTML = `<div class="overlay" data-action="overlay"></div><div class="sheet ${FULL_SHEETS.includes(kind) ? 'full' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  root.classList.add('open');
  sheetKind = kind;
  document.body.classList.add('noscroll');
  initWheels();
}
function setSheet(html) { const s = $('.sheet'); if (s) { const top = s.scrollTop; s.innerHTML = html; s.scrollTop = top; initWheels(); } }
function closeSheet() {
  const root = $('#sheetRoot');
  root.classList.remove('open');
  root.innerHTML = '';
  sheetKind = null; add = null;
  document.body.classList.remove('noscroll');
}
const ICON_X = ic('x');
/** Cabecera de una hoja: título en el centro exacto, cerrar a la derecha y, si hace falta, volver a la izquierda. */
const sheetHead = (title = '', back = '') => `<div class="sheet-head">${back ? `<button class="icon-btn" data-action="${back}" aria-label="Atrás">${ic('izq')}</button>` : '<span></span>'}<h2>${title}</h2><button class="icon-btn" data-action="closeSheet" aria-label="Cerrar">${ICON_X}</button></div>`;

let toastTimer;
function toast(msg, opts = {}) {
  const el = $('#toast');
  el.innerHTML = `${opts.icon ? ic(opts.icon) : ''}<span>${show(msg)}</span>${opts.undo ? '<button type="button">Deshacer</button>' : ''}`;
  el.classList.add('show');
  if (opts.undo) el.querySelector('button').onclick = () => { opts.undo(); save(); el.classList.remove('show'); render(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), opts.undo ? 5500 : 3200);
}

function confetti() {
  if (state.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const wrap = document.createElement('div');
  wrap.className = 'confetti';
  const colors = ['#405b49', '#c5dcbd', '#2e6548', '#a8d4af', '#e4ba6e'];
  for (let i = 0; i < 46; i++) {
    const s = document.createElement('span');
    s.style.left = Math.random() * 100 + '%';
    s.style.background = colors[i % colors.length];
    s.style.animationDuration = 1.4 + Math.random() * 1.2 + 's';
    s.style.animationDelay = Math.random() * 0.3 + 's';
    s.style.transform = `rotate(${Math.random() * 360}deg)`;
    wrap.appendChild(s);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 3000);
}
function celebrate(b) {
  const el = $('#celebrate');
  el.innerHTML = `<div class="e">${iconOf(b)}</div><div><b>¡Logro desbloqueado!</b><div>${esc(b.name)} — <span class="muted">${esc(b.desc)}</span></div></div>`;
  el.classList.add('show');
  confetti();
  setTimeout(() => el.classList.remove('show'), 3200);
}
function shake(sel) { const el = $(sel); if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

function listRows(arr) {
  return `<ul class="rows">${arr.map(e => {
    const c = catOf(e.cat);
    return `<li><button class="row" data-action="editExpense" data-id="${esc(e.id)}">
      <span class="ico">${iconOf(c)}</span>
      <span class="row-main"><span class="row-title">${show(e.note || c.name)}</span><span class="row-sub">${esc(c.name)}${(sb => (sb ? ` · ${show(sb.name)}` : ''))(subOf(e.cat, e.sub))}${e.extra ? ' · imprevisto' : ''}${isFixed(e) ? ' · fijo' : ''}${Object.hasOwn(SRC_ICON, e.source) ? ' ' + ic(...SRC_ICON[e.source]) : ''}</span></span>
      <span class="row-amt">${money(e.amount)}</span></button></li>`;
  }).join('')}</ul>`;
}
const byRecent = (a, b) => (b.date.localeCompare(a.date)) || (b.ts - a.ts);

/* =====================================================================
   Ánimo cuando el mes o el día se estiran
   Una sola frase, que cambia cada día. Primero las que salen de tus
   números (solo si son verdad), luego frases generales. Nunca se dice
   cuánto te has pasado.
   ===================================================================== */
const CHEER_MONTH = [
  'Un mes apretado lo tiene cualquiera. No dice nada de ti.',
  'Un mes no hace un año. El siguiente empieza limpio.',
  'Lo importante no es no pasarse nunca, sino seguir mirando. Y aquí sigues.',
  'Vas mejor de lo que crees: sigues apuntando cuando cuesta.',
];
const CHEER_DAY = [
  'Un día alto se reparte solo entre los que quedan. Nada más.',
  'Hay días así. Tu cifra de mañana ya está recalculada.',
  'Un día no cambia el mes. Sigues en marcha.',
];
/** Lo ahorrado en un mes: lo que cobras menos todo lo gastado (con fijos e imprevistos).
    Si es menos del 15 % de lo que quieres ahorrar (o casi nada), devuelve null y no se dice. */
function savedInMonth(p, all, current) {
  const s = state.settings;
  if (!(s.income > 0) || (s.startedOn && s.startedOn > p.start && s.startedOn <= p.end)) return null;   // primer mes a medias: no cuadra
  const saved = s.income - sum(all) - (current ? pendingRecurring(p) : 0);
  const min = s.saveGoal > 0 ? s.saveGoal * 0.15 : s.income * 0.05;
  return saved >= Math.max(5, min) ? saved : null;
}
function cheerHTML({ mode, p, all, current }) {
  const t = todayISO(), lines = [];
  // Siempre que sea una cifra que merezca la pena: cuánto has ahorrado (en euros, nunca en %)
  const saved = savedInMonth(p, all, current);
  const top = saved === null ? '' : current
    ? `Aun así, de momento este mes has ahorrado <b>${moneyR(saved)}</b>.`
    : `Aun así, ese mes ahorraste <b>${moneyR(saved)}</b>.`;
  if (saved !== null && !current) lines.push(`Si cada mes ahorras eso, serían <b>${moneyR(saved * 12)}</b> en un año.`);
  if (current) {
    // Menos que el mes pasado a estas alturas (en el día a día)
    const prevP = periodRange(-1), prev = daily(inRange(prevP));
    const base = sum(prev.filter(e => e.date <= addDays(prevP.start, diffDays(p.start, t))));
    if (prev.length && base > 0 && sum(daily(all)) < base) lines.push('Aunque vaya justo, vas gastando <b>menos que el mes pasado</b> a estas alturas.');
    const logged = [...loggedDays()].filter(d => d >= p.start && d <= t).length;
    if (logged >= 3) lines.push(`Llevas <b>${logged} días</b> apuntando este mes. Mirar tus cuentas cuando aprietan es lo más difícil, y lo estás haciendo.`);
  }
  if (all.some(e => e.extra)) lines.push(current
    ? 'Han salido imprevistos. Eso no es gastar mal: es que la vida a veces cuesta dinero.'
    : 'Ese mes hubo imprevistos. Pasa: la vida a veces cuesta dinero.');
  lines.push(...(mode === 'day' ? CHEER_DAY : CHEER_MONTH));
  const n = Math.floor(fromISO(t).getTime() / 864e5);
  return top
    ? `<div class="cheer"><div>${ic('corazon')} ${top}</div><div class="cheer-2">${lines[n % lines.length]}</div></div>`
    : `<div class="cheer">${ic('corazon')} ${lines[n % lines.length]}</div>`;
}

/* =====================================================================
   Vista: HOY
   ===================================================================== */
function viewHoy() {
  const b = budgetInfo(), t = todayISO();
  const todays = state.expenses.filter(e => e.date === t).sort(byRecent);
  const manualToday = todays.filter(e => !isFixed(e));
  let html = '';

  if (isIOS() && !isStandalone() && !state.dismissed.install) {
    html += `<div class="card hint">${ic('movil')} <b>Instálala en tu iPhone</b> para que no se borren tus datos: toca <b>Compartir</b> ${ic('compartir')} y luego <b>Añadir a pantalla de inicio</b>.<button class="x" data-action="dismiss" data-k="install" aria-label="Cerrar aviso">${ICON_X}</button></div>`;
  }

  // Vuelves tras unos días sin apuntar: sin reproches, se empieza por hoy
  const logged = loggedDays(), lastLog = [...logged].filter(d => d < t).sort().pop();
  if (lastLog && diffDays(lastLog, t) >= 3 && !logged.has(t) && !state.dismissed['back' + t]) {
    html += `<div class="card hint"><b>¡Hola de nuevo!</b> No hace falta recuperar todo lo de estos días: empieza por hoy. Si algo gordo fue un imprevisto, márcalo como <b>Imprevisto</b> y va aparte.<button class="btn primary w100 back-shot" data-action="capture">${ic('camara')} Sube una captura del banco</button><button class="x" data-action="dismiss" data-k="back${t}" aria-label="Cerrar aviso">${ICON_X}</button></div>`;
  }

  if (b.hasBudget) {
    const pct = Math.min(100, b.budget ? (b.spent + b.pending) / b.budget * 100 : 0);
    const stretched = b.remaining <= 0;   // el mes se ha estirado: no se enseña cuánto, solo se sigue
    let label, big, sub, mood;   // mood: [icono, texto, color]; el color nunca va solo
    if (stretched) {
      const nx = fromISO(addDays(b.p.end, 1));
      label = 'Hoy llevas'; big = moneyR(b.spentToday);
      mood = ['info', 'Este mes se ha estirado', 'warn'];
      sub = `Apunta igual: sirve para ver en qué se va.<br>El ${nx.getDate()} de ${MONTHS[nx.getMonth()]} empiezas de cero.`;
    } else if (b.todayLeft < 0) {
      const left = b.daysLeft - 1;
      label = 'Mañana puedes gastar'; big = moneyR(b.remaining / left); mood = ['info', 'Hoy has llegado al límite', 'warn'];
      sub = `Lo de hoy ya está. Quedan ${moneyR(b.remaining)} para ${left} ${left === 1 ? 'día' : 'días'}.`;
    } else {
      label = 'Hoy puedes gastar'; big = moneyR(b.todayLeft); mood = b.todayLeft < 0.5 ? ['info', 'Hoy has llegado al límite', 'warn'] : ['check', 'Vas bien hoy', 'good'];
      sub = `Quedan <b>${moneyR(b.remaining)}</b> para ${b.daysLeft} ${b.daysLeft === 1 ? 'día' : 'días'}${b.pending ? `<br>${moneyR(b.pending)} guardados para fijos` : ''}`
        + (b.firstMonth ? '<br><small>Primer mes: el presupuesto es proporcional a los días que quedan.</small>' : '');
    }
    html += `<section class="hero">
      <div class="label">${label}</div>
      <div class="big-number">${big}</div>
      <div class="mood ${mood[2]}">${ic(mood[0])} ${mood[1]}</div>
      <div class="sub">${sub}</div>
      ${stretched ? '' : `<div class="bar"><i style="width:${pct}%"></i></div>
      <div class="bar-legend"><span>Gastado ${moneyR(b.spent + b.pending)}${state.recurring.length ? ' con fijos' : ''}</span><span>de ${moneyR(b.budget)}</span></div>`}
      ${b.extra ? `<div class="extra-note">${ic('lluvia')} Imprevistos este mes: <b>${moneyR(b.extra)}</b> · van aparte</div>` : ''}
      ${stretched || b.todayLeft < 0 ? cheerHTML({ mode: stretched ? 'month' : 'day', p: b.p, all: inRange(b.p), current: true }) : ''}
    </section>`;
  } else {
    html += `<section class="hero"><div class="label">Este mes llevas</div><div class="big-number">${moneyR(b.spent)}</div>
      <div class="sub">Dime cuánto cobras y te diré cuánto puedes gastar cada día.</div>
      <button class="btn primary w100" data-action="openSettings">Poner mis ingresos</button></section>`;
  }

  html += payCardHTML() + (wishOfferHTML() || wishReadyHTML());

  // Racha
  const st = streak(), days = logged;
  const mon = addDays(t, -((fromISO(t).getDay() + 6) % 7));
  const dots = [...Array(7)].map((_, i) => {
    const d = addDays(mon, i);
    return `<div class="dot ${days.has(d) ? 'on' : ''} ${d === t ? 'today' : ''}" title="${niceDate(d)}">${'LMXJVSD'[i]}</div>`;
  }).join('');
  const marked = state.noSpend.includes(t);
  html += `<section class="card">
    <div class="streak-n">${st ? `${ic('llama')} ${st} ${st === 1 ? 'día' : 'días'} de racha` : `${ic('brote')} Hoy puedes empezar tu racha`}</div>
    <div class="muted small">Cuenta cada día que apuntas algo. Saltarte un día suelto no la rompe.</div>
    <div class="week">${dots}</div>
    ${manualToday.length === 0 && !marked ? `<button class="btn ghost w100" data-action="noSpendToday">${ic('hoja')} Hoy no he gastado nada</button>` : ''}
    ${manualToday.length === 0 && marked ? `<div class="pill-note">${ic('hoja')} Hoy, día sin gastos (de momento)</div>` : ''}
  </section>`;

  html += weeklyCardHTML();

  if (todays.length) html += `<section class="card"><h3>Hoy · ${money(sum(todays))}</h3>${listRows(todays)}</section>`;
  else html += `<section class="card empty"><div class="empty-ic">${ic('moneda')}</div><p>Aún no has apuntado nada hoy.<br>Toca <b>+</b> y lo tienes en 2 toques.</p></section>`;

  // Empujoncitos (uno cada vez, para no saturar)
  const tip = computeInsights()[0];
  if (b.hasBudget && !state.recurring.length && !state.dismissed.fixed) {
    html += `<div class="card hint">${ic('repetir')} <b>¿Tienes gastos fijos?</b> (alquiler, móvil, gimnasio…) Añádelos una vez y se apuntarán solos cada mes.
      <div style="margin-top:10px"><button class="btn sm primary" data-action="openSettings">Añadir fijos</button></div>
      <button class="x" data-action="dismiss" data-k="fixed" aria-label="Cerrar aviso">${ICON_X}</button></div>`;
  } else if (tip) {
    html += `<section class="card"><button class="tip-card" data-tab="ahorro" data-sub="pistas"><span class="lead">${iconOf(tip)}</span><span class="grow"><b>${tip.title}</b><br><span class="muted small">Toca para ver más pistas de ahorro</span></span>${ic('der')}</button></section>`;
  }

  const last = state.settings.lastBackup;
  if (state.expenses.length >= 15 && (!last || diffDays(last, t) > 30)) {
    html += `<div class="card hint">${ic('guardar')} <b>Haz una copia</b> (10 segundos). Tus datos solo viven en este dispositivo.
      <div style="margin-top:10px"><button class="btn sm primary" data-action="exportBackup">Guardar copia</button></div></div>`;
  }
  return html;
}

/* =====================================================================
   Vista: MES
   ===================================================================== */
function donut(parts, total) {
  const R = 60, C = 2 * Math.PI * R;
  let off = 0;
  const segs = parts.map(p => {
    const len = p.v / total * C;
    const s = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${p.c.color}" stroke-width="24" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"/>`;
    off += len;
    return s;
  }).join('');
  return `<svg viewBox="0 0 160 160" class="donut" role="img" aria-label="Gasto por categoría"><circle r="${R}" cx="80" cy="80" fill="none" stroke="var(--track)" stroke-width="24"/>${segs}</svg>`;
}

function viewMes() {
  const off = ui.monthOffset, p = periodRange(off), t = todayISO();
  const ex = inRange(p), total = sum(ex), extraTot = sum(ex.filter(e => e.extra)), dayTot = total - extraTot;
  const prevP = periodRange(off - 1), prevEx = daily(inRange(prevP));
  let html = `<div class="month-nav"><button data-action="month" data-d="-1" aria-label="Mes anterior">${ic('izq')}</button><b>${p.label}</b><button data-action="month" data-d="1" aria-label="Mes siguiente" ${off >= 0 ? 'disabled' : ''}>${ic('der')}</button></div>`;

  let cmp = '';
  if (prevEx.length) {
    const base = off === 0 ? sum(prevEx.filter(e => e.date <= addDays(prevP.start, diffDays(p.start, t)))) : sum(prevEx);
    if (base > 0) {
      const d = (dayTot - base) / base * 100;
      cmp = `<span class="cmp ${d > 0 ? 'up' : 'down'}">${ic(d > 0 ? 'sube' : 'baja')} ${Math.abs(Math.round(d))} % ${off === 0 ? 'vs. el mes pasado a estas alturas' : 'vs. el mes anterior'}</span>`;
    }
  }
  const budget = periodBudget(p);
  // Los fijos que aún no han llegado este mes (alquiler del día 5…) también cuentan en el total
  const pend = off === 0 ? pendingRecurringList(p) : [], pendTot = pend.reduce((a, x) => a + x.r.amount, 0);
  const grand = total + pendTot, dayAll = dayTot + pendTot;
  html += `<section class="hero"><div class="label">Gastado en total${state.recurring.length ? ', con fijos' : ''}</div><div class="big-number">${money(grand)}</div>${cmp}
    ${extraTot ? `<div class="extra-note">${ic('lluvia')} ${moneyR(extraTot)} fueron imprevistos · van aparte</div>` : ''}
    ${budget ? `<div class="bar" style="margin-top:14px"><i style="width:${Math.min(100, dayAll / budget * 100)}%"></i></div><div class="bar-legend"><span>${dayAll <= budget ? `${Math.round(dayAll / budget * 100)} % del presupuesto` : 'Mes apretado, sin drama'}</span><span>${extraTot ? 'día a día · ' : ''}${moneyR(budget)}</span></div>` : ''}
    ${budget && dayAll > budget ? cheerHTML({ mode: 'month', p, all: ex, current: off === 0 }) : ''}
  </section>`;

  if (!ex.length && !pend.length) return html + `<section class="card empty"><div class="empty-ic">${ic('calendario')}</div><p>No hay gastos en este periodo.</p></section>`;

  html += fixedVarHTML(ex, pend);
  if (!ex.length) return html;

  const gmap = new Map();
  for (const e of ex) { const g = groupOf(e); if (!gmap.has(g.id)) gmap.set(g.id, { c: g, items: [] }); gmap.get(g.id).items.push(e); }
  const byCat = [...gmap.values()].map(x => ({ ...x, v: sum(x.items) })).sort((a, b) => b.v - a.v);
  html += `<section class="card"><h3>¿En qué se va?</h3>
    <div class="donut-wrap">${donut(byCat, total)}<div class="donut-center"><div><b>${moneyR(total)}</b><small>${ex.length} ${ex.length === 1 ? 'gasto' : 'gastos'}</small></div></div></div>
    <ul class="legend">${byCat.map(x => `<li><button data-action="filterCat" data-cat="${x.c.id}" class="${ui.cat === x.c.id ? 'on' : ''}" aria-expanded="${ui.cat === x.c.id}">
      <span class="sw" style="--c:${x.c.color}">${iconOf(x.c)}</span><span>${x.c.name}</span><span class="pct">${Math.round(x.v / total * 100)} %</span><b class="num">${money(x.v)}</b><span class="chev" aria-hidden="true"></span></button>${groupLine(x.c.id, x.items)}${ui.cat === x.c.id ? catDetail(x.items) : ''}</li>`).join('')}</ul>
    <p class="muted small" style="margin:8px 0 0">Toca un grupo para ver en qué te lo has gastado. Comida junta súper, comer fuera, domicilio y cafés; Deporte, el ocio deportivo y el gimnasio.</p></section>`;

  const needs = sum(ex.filter(e => catOf(e.cat).type === 'need')), wants = total - needs;
  html += `<section class="card"><h3>Necesidades vs. caprichos</h3>
    <div class="split"><i style="width:${needs / total * 100}%;background:#4c9a6a"></i><i style="width:${wants / total * 100}%;background:#d08a4e"></i></div>
    <div class="split-legend"><span><i class="sw-dot" style="background:#4c9a6a"></i>Necesidades <b>${moneyR(needs)}</b></span><span><i class="sw-dot" style="background:#d08a4e"></i>Caprichos <b>${moneyR(wants)}</b></span></div>
    <p class="muted small" style="margin:8px 0 0">"Caprichos" no es malo: es lo que puedes ajustar si lo necesitas.</p></section>`;

  html += calendarHTML(p, ex, t);

  const list = ex.filter(e => !ui.day || e.date === ui.day).sort(byRecent);
  const groups = {};
  for (const e of list) (groups[e.date] = groups[e.date] || []).push(e);
  const filters = [
    ui.day ? `<button class="pill" data-action="pickDay" data-d="${ui.day}">${niceDate(ui.day)} ${ICON_X}</button>` : '',
  ].join(' ');
  html += `<section class="card" id="movs"><h3>Movimientos ${filters}</h3>
    ${list.length ? Object.entries(groups).map(([d, arr]) => `<div class="day-head"><span>${niceDate(d)}</span><span>${money(sum(arr))}</span></div>${listRows(arr)}`).join('')
      : `<p class="muted">${ui.day && ui.day <= t ? 'Ese día no gastaste nada.' : 'No hay gastos con este filtro.'}</p>`}
  </section>`;
  return html;
}

/** Fijos y variables del mes. Fijos: cada gasto (se toca para cambiarlo) y los que aún no han llegado.
    Variables: por grupo, con los imprevistos aparte. */
function fixedVarHTML(ex, pend) {
  const fixed = ex.filter(e => isFixed(e)), vars = ex.filter(e => !isFixed(e));
  const fTot = sum(fixed) + pend.reduce((a, x) => a + x.r.amount, 0), vTot = sum(vars), all = fTot + vTot;
  const C_FIX = '#6c74c4', C_VAR = '#d08a4e';
  const pct = v => (all ? Math.round(v / all * 100) : 0);
  const row = (k, icon, color, name, v, inner) => `<li><button data-action="fvOpen" data-k="${k}" class="${ui.fv === k ? 'on' : ''}" aria-expanded="${ui.fv === k}">
      <span class="sw" style="--c:${color}">${ic(icon)}</span><span>${name}</span><span class="pct">${pct(v)} %</span><b class="num">${money(v)}</b><span class="chev" aria-hidden="true"></span></button>${ui.fv === k ? inner : ''}</li>`;

  const pendRows = pend.map(({ r, iso }) => { const d = fromISO(iso); return `<li><div class="cd-row"><span class="cd-date">${d.getDate()} ${MONTHS_S[d.getMonth()]}</span>
      <span class="cd-note pend">${iconOf(catOf(r.cat))} ${show(r.name)}<small class="muted">Aún no ha llegado</small></span><b class="num">${money(r.amount)}</b></div></li>`; }).join('');
  const fixedInner = fixed.length || pend.length
    ? (fixed.length ? catDetail(fixed, true).replace(/<\/ul>$/, pendRows + '</ul>') : `<ul class="cat-detail">${pendRows}</ul>`)
    : '<p class="muted small fv-empty">Aún no hay fijos este mes.</p>';

  const gm = new Map();
  for (const e of vars) {
    const sb = subOf(e.cat, e.sub), c = catOf(e.cat);   // lo más concreto: Surf, Súper, Comer fuera…
    const g = e.extra ? { id: 'extra', icon: 'lluvia', name: 'Imprevistos' } : sb ? { ...sb, id: 's' + sb.id } : { id: c.id, icon: c.icon, name: c.short };
    const r = gm.get(g.id) || { g, v: 0 }; r.v += e.amount; gm.set(g.id, r);
  }
  const varInner = vars.length
    ? `<div class="sub-line">${[...gm.values()].sort((a, b) => b.v - a.v).map(x => `<span>${iconOf(x.g)} ${show(x.g.name)} <b class="num">${moneyR(x.v)}</b></span>`).join('')}</div>`
    : '<p class="muted small fv-empty">Aún no hay gastos variables este mes.</p>';

  const noFixed = !state.recurring.length;
  return `<section class="card"><h3>Fijos y variables</h3>
    ${all ? `<div class="split"><i style="width:${fTot / all * 100}%;background:${C_FIX}"></i><i style="width:${vTot / all * 100}%;background:${C_VAR}"></i></div>` : ''}
    <ul class="legend">${row('fijos', 'repetir', C_FIX, 'Fijos', fTot, fixedInner)}${row('variables', 'carrito', C_VAR, 'Variables', vTot, varInner)}</ul>
    <p class="muted small" style="margin:8px 0 0">Fijos: lo que pagas cada mes (alquiler, plaza, CrossFit, suscripciones). Un seguro anual no cuenta como fijo. Para cambiar uno, tócalo y marca o quita <b>Fijo cada mes</b>; también puedes marcarlo al apuntar.</p>
    ${noFixed ? `<div class="fv-add"><p class="small">¿Pagas alquiler o plaza por transferencia? Añádelos una vez y se sumarán solos cada mes.</p><button class="btn sm primary" data-action="openSettings">${ic('mas')} Añadir fijos</button></div>` : ''}
  </section>`;
}

/** Desglose de un grupo: "24 nov · Mercadona · 22 €". Cada gasto se puede tocar para cambiarlo. */
function catDetail(items, allFixed = false) {
  const arr = [...items].sort(byRecent);
  const many = new Set(arr.map(e => catOf(e.cat).id)).size > 1;
  return `<ul class="cat-detail">${arr.map(e => {
    const d = fromISO(e.date), sb = subOf(e.cat, e.sub), ico = sb ? iconOf(sb) : many ? iconOf(catOf(e.cat)) : '';
    return `<li><button data-action="editExpense" data-id="${esc(e.id)}">
      <span class="cd-date">${d.getDate()} ${MONTHS_S[d.getMonth()]}</span>
      <span class="cd-note">${ico ? ico + ' ' : ''}${show(e.note || catOf(e.cat).name)}${!allFixed && isFixed(e) ? ` <span class="muted">${ic('repetir', 'Fijo')}</span>` : ''}${e.extra ? ` <span class="muted">${ic('lluvia', 'Imprevisto')}</span>` : ''}</span>
      <b class="num">${money(e.amount)}</b></button></li>`;
  }).join('')}</ul>`;
}

/** Desglose bajo cada grupo: Comida → "Súper 200 € · Comer fuera 300 €"; Ocio y Deporte → por tipo. */
function groupLine(gid, items) {
  let part;
  if (gid === 'comida') part = e => { const c = catOf(e.cat); return { id: c.id, icon: c.icon, name: c.short }; };
  else if (gid === 'deporte') part = e => subOf('ocio', e.sub) || subOf('ocio', 'gym');
  else if (gid === 'ocio') part = e => subOf('ocio', e.sub) || { id: '', icon: 'ticket', name: 'Sin tipo' };
  else return '';
  const rows = new Map();
  for (const e of items) { const k = part(e); const r = rows.get(k.id) || { s: k, v: 0 }; r.v += e.amount; rows.set(k.id, r); }
  const list = [...rows.values()].sort((a, b) => b.v - a.v);
  if (gid !== 'comida' && list.length === 1 && !list[0].s.id) return '';
  return `<div class="sub-line">${list.map(x => `<span>${iconOf(x.s)} ${show(x.s.name)} <b class="num">${moneyR(x.v)}</b></span>`).join('')}</div>`;
}

/* ---------- Calendario: qué días gastas más ---------- */
function calendarHTML(p, ex, t) {
  const perDay = {};
  for (const e of ex) if (!isFixed(e) && !e.extra) perDay[e.date] = (perDay[e.date] || 0) + e.amount;
  const max = Math.max(0, ...Object.values(perDay));
  const level = v => (v > 0 && max > 0 ? Math.max(1, Math.ceil(Math.sqrt(v / max) * 4)) : 0);
  const short = v => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(v)) + '€';
  const blanks = (fromISO(p.start).getDay() + 6) % 7; // lunes primero
  let cells = '<span class="cal-blank"></span>'.repeat(blanks);
  for (let i = 0; i < p.days; i++) {
    const d = addDays(p.start, i), dt = fromISO(d), v = perDay[d] || 0;
    const label = dt.getDate() + (dt.getDate() === 1 || i === 0 ? ` ${MONTHS_S[dt.getMonth()]}` : '');
    cells += `<button class="cal-d l${level(v)}${d === t ? ' today' : ''}${d > t ? ' future' : ''}${ui.day === d ? ' sel' : ''}" data-action="pickDay" data-d="${d}" aria-label="${niceDate(d)}: ${money(v)}">
      <span class="n">${label}</span>${v ? `<span class="v">${short(v)}</span>` : ''}</button>`;
  }
  return `<section class="card"><h3>Calendario <span class="muted small">(sin fijos ni imprevistos)</span></h3>
    <div class="cal-head">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}</div>
    <div class="cal">${cells}</div>
    <div class="cal-legend">Menos ${[1, 2, 3, 4].map(l => `<i class="l${l}"></i>`).join('')} Más</div>
    ${weekdayInsight(t)}
    <p class="muted small" style="margin:6px 0 0">Toca un día para ver qué gastaste.</p></section>`;
}
/** Qué día de la semana sueles gastar más (últimos 90 días, sin fijos). */
function weekdayInsight(t) {
  const from = addDays(t, -89);
  const ex = state.expenses.filter(e => !isFixed(e) && !e.extra && e.date >= from && e.date <= t);
  if (!ex.length) return '';
  const first = ex.reduce((m, e) => (e.date < m ? e.date : m), t);
  const span = diffDays(first, t) + 1;
  if (span < 14) return '';
  const tot = Array(7).fill(0), n = Array(7).fill(0);
  for (let i = 0; i < span; i++) n[fromISO(addDays(first, i)).getDay()]++;
  for (const e of ex) tot[fromISO(e.date).getDay()] += e.amount;
  const avg = tot.map((x, i) => (n[i] ? x / n[i] : 0));
  const top = avg.indexOf(Math.max(...avg));
  if (!avg[top]) return '';
  const rest = avg.filter((_, i) => i !== top && n[i]);
  const restAvg = rest.reduce((a, b) => a + b, 0) / (rest.length || 1);
  return `<p class="cal-insight">${ic('pin')} Tu día más caro suele ser el <b>${WEEKDAYS[top]}</b>: de media <b>${money(avg[top])}</b> (el resto de días, ${money(restAvg)}).</p>`;
}

/* =====================================================================
   Vista: AHORRO
   ===================================================================== */
const TIPS = [
  ['billete', '<b>Págate primero.</b> Programa en tu banco una transferencia automática a otra cuenta el mismo día que cobras. Lo que no ves, no lo gastas.'],
  ['arena', '<b>Regla de las 48 horas.</b> ¿Un capricho de más de 30 €? A la lista de espera (pestaña Metas). Si en 2 días sigues queriéndolo, adelante.'],
  ['muro', '<b>Pon fricción.</b> Borra las tarjetas guardadas en Amazon, Shein y apps de comida. Tener que sacar la tarjeta frena muchas compras impulsivas.'],
  ['silencio', '<b>Silencia las tentaciones.</b> Date de baja de newsletters de tiendas y quita notificaciones de apps de compras y delivery.'],
  ['frasco', '<b>Botes separados.</b> Una cuenta para fijos, otra para el día a día. Si la del día a día se vacía, sabes que toca frenar.'],
  ['lapiz', '<b>Lista antes del súper</b> y nunca con hambre. Compra online si en tienda te dispersas.'],
  ['crono', '<b>¿Cuántas horas de trabajo cuesta?</b> Al apuntar un gasto te lo enseño si pones tus ingresos.'],
  ['calendario', '<b>Revisión de 10 minutos</b> el primer domingo de cada mes: mira la pestaña Mes y elige UNA cosa que mejorar. Solo una.'],
];

/* Pestaña Ahorro = Metas (metas, lista de espera, logros) + Pistas (detector de ahorro) */
function viewAhorro() {
  const seg = `<div class="seg" role="tablist">${[['metas', 'Metas y antojos'], ['pistas', 'Pistas']].map(([v, l]) => `<button role="tab" aria-selected="${ui.sub === v}" class="${ui.sub === v ? 'on' : ''}" data-action="sub" data-v="${v}">${l}</button>`).join('')}</div>`;
  return seg + (ui.sub === 'pistas' ? viewPistas() : viewMetas());
}
function viewPistas() {
  const ins = computeInsights();
  let html = '';
  const total = ins.reduce((a, i) => a + (i.save || 0), 0);
  if (total > 0) {
    html += `<section class="hero"><div class="label">Ahorro posible detectado</div><div class="big-number">${moneyR(total)}<span class="per">/año</span></div><div class="sub">Sin dejar de vivir: solo con pequeños ajustes de abajo.</div></section>`;
  }
  if (!ins.length) {
    html += `<section class="card empty"><div class="empty-ic">${ic('buscar')}</div><p>${state.expenses.length < 5 ? 'Apunta tus gastos unos días y aquí aparecerán pistas de dónde puedes ahorrar.' : 'Ahora mismo no veo nada raro. ¡Bien hecho!'}</p></section>`;
  }
  const p = periodRange(0);
  html += ins.map(i => `<section class="card insight ${i.tone}">
    <div class="insight-head"><span class="lead">${iconOf(i)}</span><b>${i.title}</b></div>
    <p class="muted" style="margin-bottom:6px">${i.text}</p>
    ${i.saveText ? `<span class="save-tag">${ic('moneda')} ${i.saveText}</span>` : ''}
    <button class="x" data-action="dismiss" data-k="ins:${i.id}:${p.key}" aria-label="Ocultar esta pista este mes">${ICON_X}</button>
  </section>`).join('');
  html += `<section class="card"><h3>Ideas que funcionan con TDAH</h3><ul class="tips">${TIPS.map(([e, t]) => `<li><span class="lead">${ic(e)}</span><span>${t}</span></li>`).join('')}</ul></section>`;
  return html;
}

/* =====================================================================
   Vista: METAS (metas, lista de espera y logros)
   ===================================================================== */
function waitLeft(w) { return wishReadyAt(w) - Date.now(); }
function fmtLeft(ms) {
  const h = Math.ceil(ms / 3600e3);
  if (h >= 48) return `${Math.ceil(h / 24)} días`;
  if (h > 1) return `${h} h`;
  return `${Math.max(1, Math.ceil(ms / 60000))} min`;
}

function viewMetas() {
  let html = '';
  // La cifra de la pestaña: lo que ya tienes en tus metas (los antojos van aparte)
  if (state.goals.length) html += `<section class="hero"><div class="label">Ahorrado en tus metas</div><div class="big-number">${moneyShort(Math.round(state.goals.reduce((a, g) => a + g.saved, 0) * 100) / 100)}</div><div class="phrase">Tu ritmo también cuenta.</div></section>`;
  // Metas
  html += `<div class="section-title">Mis metas</div>`;
  if (!state.goals.length) {
    const b = budgetInfo();
    const emergency = b.hasBudget ? Math.round(b.budget * 3 / 100) * 100 : 0;
    html += `<section class="card empty"><div class="empty-ic">${ic('diana')}</div><p>Ahorrar "por ahorrar" cuesta. Ahorrar <b>para algo</b> motiva mucho más.</p>
      ${emergency ? `<p class="small">Idea para empezar: un <b>colchón de emergencia</b> de 3 meses de gastos ≈ ${moneyR(emergency)}.</p>` : ''}
      <button class="btn primary" data-action="newGoal">Crear mi primera meta</button></section>`;
  } else {
    html += state.goals.map(g => {
      const pct = Math.min(100, g.saved / g.target * 100);
      const done = g.saved >= g.target;
      return `<section class="card goal">
        <div class="goal-top"><span class="lead">${iconOf(g)}</span><div class="grow"><div class="goal-name">${show(g.name)}</div><div class="muted small num">${money(g.saved)} de ${money(g.target)}</div></div>
        <button class="goal-menu" data-action="goalMenu" data-id="${esc(g.id)}" aria-label="Opciones de la meta">${ic('puntos')}</button></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="bar-legend"><span>${done ? `${ic('ok')} ¡Conseguida!` : `${Math.round(pct)} % completado`}</span><span>${done ? '' : `faltan ${money(g.target - g.saved)}`}</span></div>
        ${done ? '' : `<div class="goal-btns">${[10, 25, 50].map(n => `<button class="btn good" data-action="goalAdd" data-id="${esc(g.id)}" data-n="${n}">+${n} €</button>`).join('')}<button class="btn ghost" data-action="goalOther" data-id="${esc(g.id)}">Otra</button></div>`}
      </section>`;
    }).join('');
    html += `<button class="btn ghost w100" data-action="newGoal" style="margin-bottom:8px">${ic('mas')} Nueva meta</button>
      <p class="muted small" style="text-align:center">Apunta aquí lo que pasas a tu cuenta de ahorro.</p>`;
  }

  // Día de cobro: si toca, la tarjeta; si no, cuándo será
  if (payWanted()) {
    const d = fromISO(nextPayday()), g = payGoal(), n = state.settings.saveGoal;
    html += payCardHTML() || `<p class="muted small pay-next">${ic('billete')} El ${d.getDate()} de ${MONTHS[d.getMonth()]}, al cobrar: ${n > 0 ? moneyShort(n) : 'algo'} para ${g ? show(g.name) : 'tu ahorro'}</p>`;
  }

  // Lista de espera
  const waiting = state.wishlist.filter(w => w.status === 'waiting').sort((a, b) => waitLeft(a) - waitLeft(b));
  html += `<div class="section-title">Antojos en espera</div>${wishOfferHTML()}<section class="card">
    <p class="muted small">¿Te ha dado un antojo? Déjalo aquí en vez de comprarlo. Cuando pase el tiempo, decides con la cabeza fría.</p>
    ${state.resistedTotal > 0 ? `<div class="resisted"><span class="e">${ic('escudo')}</span><span>Has evitado gastar ${money(state.resistedTotal)}</span></div>` : ''}
    ${waiting.map(w => {
      const left = waitLeft(w), ready = left <= 0;
      const pct = ready ? 100 : Math.min(100, (1 - left / (w.waitH * 3600e3)) * 100);
      return `<div class="wish ${ready ? 'ready' : ''}">
        <div class="wish-top"><span>${show(w.name)}</span><span class="num">${money(w.price)}</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="muted small">${ready ? '¿Todavía lo quieres? Decide ahora.' : `Podrás decidir en ${fmtLeft(left)}. ¿Te sigue apeteciendo tanto?`}</div>
        <div class="btn-row">
          ${ready ? `<button class="btn sm ghost" data-action="wishBuy" data-id="${esc(w.id)}">Sí, lo compro</button>` : ''}
          <button class="btn sm good" data-action="wishResist" data-id="${esc(w.id)}">Ya no lo quiero</button>
        </div></div>`;
    }).join('')}
    <button class="btn primary w100" data-action="newWish" style="margin-top:12px">${ic('mas')} Añadir antojo</button>
  </section>`;

  // Logros
  const got = BADGES.filter(b => state.badges[b.id]).length;
  html += `<div class="section-title">Logros · ${got}/${BADGES.length}</div><section class="card"><div class="badges">
    ${BADGES.map(b => `<div class="badge ${state.badges[b.id] ? '' : 'off'}" title="${esc(b.desc)}"><span class="e">${iconOf(b)}</span>${esc(b.name)}<small>${esc(b.desc)}</small></div>`).join('')}
  </div></section>`;
  return html;
}

/* =====================================================================
   Hoja: APUNTAR GASTO (2 toques: importe → categoría)
   ===================================================================== */
let add = null;
const amountToStr = n => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? String(r) : r.toFixed(2)).replace('.', ','); };
const addAmountNum = () => parseFloat((add?.amount || '0').replace(',', '.')) || 0;

function openAdd(pre = {}) {
  add = {
    amount: pre.amount > 0 ? amountToStr(pre.amount) : '',
    cat: pre.cat || null, note: pre.note || '', date: pre.date || todayISO(),
    editId: pre.editId || null, source: pre.source || 'manual', wishId: pre.wishId || null, sub: pre.sub || '',
    extra: !!pre.extra,
    fixed: !!pre.fixed, fixedTouched: false,
  };
  openSheet(addHTML(), 'add');
  updateAmt(); updateSuggest();
}

function addHTML() {
  const t = todayISO(), y = addDays(t, -1);
  const custom = add.date !== t && add.date !== y;
  return `
    ${sheetHead(add.editId ? 'Editar gasto' : 'Apuntar gasto')}
    ${add.editId ? '' : `<div class="add-tools"><button class="pill" data-action="aiOpen">${ic('mensaje')} Asistente</button><button class="pill" data-action="capture">${ic('camara')} Captura</button><button class="pill" data-action="pasteText">${ic('portapapeles')} Pegar</button></div>`}
    <div class="amt-wrap" id="amtWrap"><span class="amt" id="amt">0</span><span class="amt-cur">€</span><div class="after" id="after" aria-live="polite"></div><div class="hours" id="hours"></div></div>
    <input id="note" class="note-input" placeholder="¿Dónde o qué? (opcional)" value="${esc(add.note)}" autocomplete="off" enterkeyhint="done">
    <div class="date-chips">
      <button class="chip ${add.date === t ? 'on' : ''}" data-action="setDate" data-d="${t}">Hoy</button>
      <button class="chip ${add.date === y ? 'on' : ''}" data-action="setDate" data-d="${y}">Ayer</button>
      <label class="chip ${custom ? 'on' : ''}">${ic('calendario')} ${custom ? niceDate(add.date) : 'Otro día'}<input type="date" id="addDate" value="${esc(add.date)}" max="${t}"></label>
    </div>
    <div class="extra-row"><button class="chip extra-chip ${add.extra ? 'on' : ''}" data-action="toggleExtra" aria-pressed="${add.extra}">${ic('lluvia')} Imprevisto o gasto gordo</button>${add.source !== 'fijo' ? `<button class="chip extra-chip fixed-chip ${add.fixed ? 'on' : ''}" data-action="toggleFixed" aria-pressed="${add.fixed}">${ic('repetir')} Fijo cada mes</button>` : ''}</div>
    <div class="keypad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map(k => `<button class="key" data-action="key" data-k="${k}" aria-label="${k === 'del' ? 'Borrar' : k}">${k === 'del' ? ic('borrar') : k}</button>`).join('')}
    </div>
    <div class="cat-label">${add.editId ? 'Categoría' : 'Toca una categoría y listo'}</div>
    <div class="catgrid">
      ${CATS.map(c => `<button class="cat ${add.cat === c.id ? 'selected' : ''}" data-action="pickCat" data-cat="${c.id}"><span class="e">${iconOf(c)}</span>${c.short}</button>`).join('')}
    </div>
    ${add.editId ? `<div id="editSubs">${editSubsHTML()}</div>
    <button class="btn primary w100" data-action="saveEdit" style="margin-top:16px">Guardar cambios</button>
    <div class="btn-row" style="margin-top:10px"><button class="btn danger" data-action="deleteExpense">${ic('papelera')} Borrar gasto</button></div>` : ''}`;
}

/* Al editar: tocar una categoría solo la marca; se guarda con "Guardar cambios". */
function editSubsHTML() {
  if (add.cat !== 'ocio') return '';
  const cur = add.sub || '';
  return `<div class="cat-label" style="margin-top:12px">Tipo de ocio</div><div class="edit-subs">
    ${subsOf('ocio').map(s => `<button class="chip ${cur === s.id ? 'on' : ''}" data-action="editSub" data-sub="${esc(s.id)}">${iconOf(s)} ${show(s.name)}</button>`).join('')}
    <button class="chip ${!cur ? 'on' : ''}" data-action="editSub" data-sub="">${ic('ticket')} Solo ocio</button>
    <button class="chip" data-action="editNewSub">${ic('mas')} Otro tipo</button></div>`;
}
function editSelect(cat) {
  add.cat = cat;
  if (!add.fixedTouched && add.source !== 'fijo') {   // al cambiar de categoría, el "fijo" se recalcula si no lo has tocado
    const e = state.expenses.find(x => x.id === add.editId) || {};
    setFixedChip(isFixed({ ...e, cat, sub: cat === 'ocio' ? add.sub : '', note: $('#note')?.value ?? add.note, extra: add.extra }));
  }
  $$('.catgrid .cat').forEach(b => b.classList.toggle('selected', b.dataset.cat === cat));
  const box = $('#editSubs'); if (box) box.innerHTML = editSubsHTML();
}
function setFixedChip(v) {
  add.fixed = v;
  const b = $('.fixed-chip'); if (b) { b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); }
  updateAfter();
}
function saveEdit() {
  if (!add.cat) { toast('Elige una categoría'); return; }
  pickCat(add.cat, add.cat === 'ocio' ? (add.sub || '') : '');
}

function updateAmt() {
  const el = $('#amt'); if (!el || !add) return;
  el.textContent = add.amount || '0';
  $('#amtWrap').classList.toggle('empty', !add.amount);
  $('#hours').textContent = hoursText(addAmountNum());
  updateAfter();
  // Si el importe es grande, se sugiere (sin insistir) marcarlo como imprevisto
  $('.extra-chip')?.classList.toggle('nudge', !add.extra && addAmountNum() >= Math.max(100, periodBudget(periodRange(0)) * 0.08));
}
function updateAfter() { const el = $('#after'); if (el && add) el.textContent = afterText(addAmountNum()); }
/** Cómo quedaría tu día con este gasto: la misma cifra que verás luego en Hoy. Nada si no cambia o si el mes ya se ha estirado. */
function afterText(n) {
  if (!n || add.editId) return '';
  const now = budgetInfo(), b = budgetInfo({ amount: n, cat: 'otros', date: add.date, extra: add.extra, fixed: add.fixed, source: add.source });
  if (!now.hasBudget || now.remaining <= 0 || b.remaining === now.remaining) return '';
  if (b.remaining <= 0) return 'Se llevaría lo que queda de mes';
  if (b.todayLeft < 0) return `Desde mañana te quedarían ${moneyR(b.remaining / (b.daysLeft - 1))} al día`;
  return `Hoy te quedarían ${moneyR(b.todayLeft)}`;
}
function hoursText(n) {
  const s = state.settings;
  if (!s.income || !n) return '';
  const mins = Math.round(n / (s.income / (s.hoursMonth || 160)) * 60);
  if (mins < 1) return '';
  const txt = mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ' ' + (mins % 60) + ' min' : ''}` : `${mins} min`;
  return `≈ ${txt} de tu trabajo`;
}
function updateSuggest() {
  if (!add) return;
  const note = $('#note')?.value || '', sug = add.editId ? null : autoCat(note);
  $$('.catgrid .cat').forEach(b => b.classList.toggle('suggested', b.dataset.cat === sug && add.cat !== sug));
  // Al apuntar, el chip enseña lo que saldría solo según el concepto (mientras no lo toques)
  if (!add.editId && !add.fixedTouched && add.source !== 'fijo') setFixedChip(!add.extra && !!sug && isFixed({ cat: sug, note, sub: guessSub(note) || '' }));
}
function keyPress(k) {
  if (!add) return;
  let a = add.amount;
  if (k === 'del') a = a.slice(0, -1);
  else if (k === ',') { if (!a.includes(',')) a = (a || '0') + ','; }
  else {
    if (a.includes(',')) { if (a.split(',')[1].length >= 2) return; }
    else if (a.replace(/^0+/, '').length >= 6) return;
    a = a === '0' ? k : a + k;
  }
  add.amount = a;
  updateAmt();
}

/* Ocio: ¿qué tipo? (fiesta, buceo, surf…). Si ya lo sé por el comercio, no pregunto. */
function subPickHTML() {
  const cur = add.sub || '';
  return `${sheetHead('¿Qué tipo de ocio?', 'subBack')}
    <p class="muted small center">${money(addAmountNum())}${add.note ? ' · ' + show(add.note) : ''}. Me acordaré para la próxima vez que vayas a ese sitio.</p>
    <div class="catgrid subgrid">
      ${subsOf('ocio').map(s => `<button class="cat ${cur === s.id ? 'selected' : ''}" data-action="pickSub" data-sub="${esc(s.id)}"><span class="e">${iconOf(s)}</span>${show(s.name)}</button>`).join('')}
      <button class="cat ${add.editId && !cur ? 'selected' : ''}" data-action="pickSub" data-sub=""><span class="e">${ic('ticket')}</span>Solo ocio</button>
      <button class="cat ghost-cat" data-action="newSub"><span class="e">${ic('mas')}</span>Otro tipo</button>
    </div>`;
}
function newSub(after) {
  const name = (prompt('¿Qué tipo de ocio quieres añadir? (p. ej. Escalada, Conciertos, Viajes cortos)') || '').trim();
  if (!name) return null;
  const em = name.match(/^\p{Extended_Pictographic}️?/u);
  const clean = cap(name.replace(/^\p{Extended_Pictographic}️?\s*/u, '').slice(0, 20));
  if (!clean) return null;
  const exist = subsOf('ocio').find(s => norm(s.name) === norm(clean));
  if (exist) return exist.id;
  const s = { id: 'u' + uid(), emoji: em ? em[0] : '✨', name: clean };
  state.ocioSubs = [...(state.ocioSubs || []), s];
  save();
  if (after) after(s.id);
  return s.id;
}

function pickCat(cat, sub) {
  const amount = addAmountNum();
  if (!(amount > 0)) { shake('#amtWrap'); toast('Primero escribe el importe'); return; }
  const note = ($('#note')?.value ?? add.note ?? '').trim();
  add.note = note;
  if (cat === 'ocio' && sub === undefined) {
    const known = add.editId ? null : guessSub(note);
    if (known) sub = known;
    else {
      if (add.editId) add.sub = state.expenses.find(x => x.id === add.editId)?.sub || '';
      setSheet(subPickHTML()); return;
    }
  }
  sub = cat === 'ocio' ? (sub || '') : '';
  const { date, editId, source, wishId } = add;
  if (note) learn(note, cat, sub);
  if (editId) {
    const e = state.expenses.find(x => x.id === editId);
    const before = { ...e };
    Object.assign(e, { amount, cat, note, date });
    if (sub) e.sub = sub; else delete e.sub;
    if (add.extra) e.extra = true; else delete e.extra;
    // Fijo o variable: si lo has cambiado, se guarda en el gasto y se aprende para ese comercio
    const fk = merchantKey(note), fmBefore = fk ? state.fixedMap?.[fk] : undefined;
    const setFixed = add.fixedTouched && !add.extra, fixedNow = add.fixed;
    if (setFixed) {
      e.fixed = fixedNow;
      if (fk) { state.fixedMap = state.fixedMap || {}; state.fixedMap[fk] = fixedNow; }
    }
    save(); closeSheet(); render();
    toast(setFixed ? (fixedNow ? 'Guardado como fijo' : 'Guardado como variable') : 'Cambios guardados', { undo: () => {
      Object.assign(e, before); for (const k of ['sub', 'extra', 'fixed']) if (!(k in before)) delete e[k];
      if (fk) { if (fmBefore === undefined) delete state.fixedMap[fk]; else state.fixedMap[fk] = fmBefore; }
    } });
    return;
  }
  const firstToday = date === todayISO() && !loggedDays().has(date);
  const e = { id: uid(), amount, cat, note, date, ts: Date.now(), source };
  if (sub) e.sub = sub;
  if (add.extra) e.extra = true;
  // Fijo o variable marcado a mano al apuntarlo: se guarda y se aprende para ese comercio
  const fk = merchantKey(note), fmBefore = fk ? state.fixedMap?.[fk] : undefined;
  if (add.fixedTouched && !add.extra) {
    e.fixed = add.fixed;
    if (fk) { state.fixedMap = state.fixedMap || {}; state.fixedMap[fk] = add.fixed; }
  }
  state.expenses.push(e);
  const wish = wishId && state.wishlist.find(x => x.id === wishId);
  if (wish) { wish.status = 'bought'; wish.decided = Date.now(); }
  save(); closeSheet(); render();
  const c = catOf(cat), sb = subOf(cat, sub);
  toast(`${money(amount)} en ${sb ? sb.name : c.short}${e.extra ? ' · aparte' : isFixed(e) ? ' · fijo' : ''}${firstToday ? ` · racha ${streak()}` : ''}`, {
    icon: 'check',
    undo: () => {
      state.expenses = state.expenses.filter(x => x.id !== e.id); if (wish) wish.status = 'waiting';
      if (fk && 'fixed' in e) { if (fmBefore === undefined) delete state.fixedMap[fk]; else state.fixedMap[fk] = fmBefore; }
    },
  });
  checkBadges();
}

function deleteExpense() {
  const e = state.expenses.find(x => x.id === add.editId);
  if (!e) return;
  state.expenses = state.expenses.filter(x => x !== e);
  save(); closeSheet(); render();
  toast('Gasto borrado', { undo: () => state.expenses.push(e) });
}

/* =====================================================================
   Capturas (OCR en el propio móvil), texto pegado e importación del banco
   ===================================================================== */
const AMT_RE = /([-−–+]\s?)?(?:€\s?)?(\d{1,3}(?:[.\s]\d{3})+|\d+)[,.](\d{2})(?!\d)(?!\s?%)(\s?(?:€|eur))?/gi;
const DATE_STRIP = [/\b\d{4}-\d{2}-\d{2}\b/g, /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, /\b\d{1,2}\/\d{1,2}\b/g, /\b\d{1,2}:\d{2}(:\d{2})?\b/g];

/* ---------- Listas de movimientos de la app del banco (Sabadell y parecidas) ----------
   Cada movimiento ocupa varias líneas:
     Compra Tarj. La -10,00 €
     Azotea Del Padel-
     Las Palmas De
     5402..2010
   Hay que juntarlas para no quedarse solo con "La". */
const MOV_RE = /(compra|pago|abono|bizum|transferencia|recibo|adeudo|cargo|reintegro|retirada|devoluci[oó]n|traspaso|comisi[oó]n|liquidaci[oó]n|domiciliaci[oó]n|reembolso)/i;
const CARD_RE = /\d{4}\s?\.{2,}\s?\d{3}\w/;
const WEEKDAY_N = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTHS_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Hoy", "Ayer", "Viernes 13", "13 nov"… → fecha ISO (nunca futura). */
function stmtDate(line, month) {
  const n = norm(line).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const t = todayISO();
  if (/^(hoy)\b/.test(n)) return t;
  if (/^(ayer)\b/.test(n)) return addDays(t, -1);
  if (/^(anteayer)\b/.test(n)) return addDays(t, -2);
  const m = n.match(/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+(\d{1,2})\b/);
  if (m) {
    const wd = WEEKDAY_N.indexOf(m[1]), day = +m[2];
    let fallback = null;
    for (let i = 0; i < 400; i++) {
      const iso = addDays(t, -i), d = fromISO(iso);
      if (d.getDate() !== day || (month != null && d.getMonth() !== month)) continue;
      if (d.getDay() === wd) return iso;
      fallback = fallback || iso;
    }
    return fallback;
  }
  if (/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|\d{1,2})\b/.test(n) && n.length < 30) {
    const iso = parseDateLoose(line);
    if (iso) return iso > t ? t : iso;
  }
  return null;
}

/** Limpia el concepto de un movimiento del banco: "Fifo Diving Shop-Las Palmas De 5402..2010" → "Fifo Diving Shop". */
function stmtNote(raw) {
  let t = String(raw).replace(CARD_RE, ' ').replace(/[<>«»=|~_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const biz = t.match(/\bbizum\s+(?:a\s+|de\s+)?(.+)/i);
  if (biz && /^(pago|env)/i.test(t)) return 'Bizum a ' + cleanNote(biz[1]);
  t = t.replace(/^(compra|pago)\s+(con\s+)?(tarj(eta)?\.?|tj\.?)?/i, '').trim();
  // La app pone "Comercio-Ciudad": nos quedamos con el comercio
  const cut = t.match(/^(.*?\p{L}{2}.*?)\s*-\s*(?=\p{L})/u);
  if (cut && /\p{L}{3,}/u.test(cut[1])) t = cut[1];
  return cleanNote(t.replace(/-\s*$/, ''));
}

/** Si el texto parece una lista de movimientos, la lee movimiento a movimiento. Si no, null. */
function parseStatement(lines) {
  lines = lines
    .map(l => l.replace(/(\d[,.]\d{2})0(\s?€)/g, '$1$2').replace(/fraccionar pago/gi, ' ').replace(/\s+/g, ' ').trim())
    .filter(l => l && !/^(transferencias|domiciliaciones|gestiones|\s)+$/i.test(norm(l).replace(/[^a-z ]/g, ' ').trim() || 'x'));
  const hasAmt = l => new RegExp(AMT_RE.source, 'gi').test(l);
  if (lines.filter(l => MOV_RE.test(l) && hasAmt(l)).length < 2) return null;

  const out = [];
  let cur = null, date = null, month = null;
  const close = () => { if (cur && cur.amount != null) out.push(cur); cur = null; };
  for (const line of lines) {
    const n = norm(line).replace(/[^a-z0-9 ]/g, ' ').trim();
    const mh = n.match(/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/);
    if (mh && n.split(' ').length <= 3) { month = MONTHS_L.indexOf(mh[1]); continue; }
    const d = stmtDate(line, month);
    if (d && !hasAmt(line)) { close(); date = d; continue; }

    const ms = [...line.matchAll(new RegExp(AMT_RE.source, 'gi'))];
    const ki = line.search(MOV_RE);
    if (ki >= 0 && (ms.length || !cur || cur.amount != null)) {
      // Empieza un movimiento nuevo (lo de antes de la palabra clave suele ser el icono mal leído)
      close();
      const m = ms.find(x => x[1] || x[4]) || ms[0];
      const body = line.slice(ki).replace(new RegExp(AMT_RE.source, 'gi'), ' ');
      cur = { text: body, date, lines: 0, done: /bizum/i.test(body), amount: null, sign: '' };
      if (m) { cur.amount = parseFloat(m[2].replace(/[.\s]/g, '') + '.' + m[3]); cur.sign = (m[1] || '').trim(); }
      continue;
    }
    if (!cur) continue;                       // cabecera (saldo, buscador…)
    if (ms.length) {
      if (cur.amount == null) { const m = ms.find(x => x[1] || x[4]) || ms[0]; cur.amount = parseFloat(m[2].replace(/[.\s]/g, '') + '.' + m[3]); cur.sign = (m[1] || '').trim(); }
      // si ya tenía importe, esto es el saldo: se ignora el número
    }
    if (cur.done) continue;
    const card = CARD_RE.test(line);
    let txt = line.replace(new RegExp(AMT_RE.source, 'gi'), ' ').split(CARD_RE)[0];
    // Quita basura del principio (iconos leídos como "NE)", "CoR", "RE", "7"…)
    txt = txt.replace(/^\s*(?:[^\p{L}\s]+|\p{L}*[^\p{L}\s-]+\p{L}*|\p{Lu}{1,3}|\p{Lu}\p{Ll}*\p{Lu}\p{L}*)\s+(?=\p{L})/u, '');
    if (/\p{L}{3,}/u.test(txt)) cur.text += ' ' + txt;
    cur.lines++;
    if (card || cur.lines >= 3) cur.done = true;
  }
  close();
  return out.map(x => {
    const income = x.sign === '+' || /^(abono|ingreso|devoluci|reembolso|transferencia recibida|bizum recibido)/i.test(norm(x.text));
    return { amount: income ? x.amount : -x.amount, income, note: stmtNote(x.text), date: x.date };
  });
}

/** Convierte texto (de una captura, notificación o email) en posibles gastos. */
function textToItems(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l.length > 1);
  const stmt = parseStatement(lines);
  if (stmt && stmt.length) return finalizeItems(stmt);
  const entries = [];
  let lastDate = null, lastText = '', firstDate = null;
  for (const line of lines) {
    const d = parseDateLoose(line);
    if (d) { lastDate = d; firstDate = firstDate || d; }
    let clean = line;
    DATE_STRIP.forEach(re => { clean = clean.replace(re, ' '); });
    clean = clean.replace(new RegExp(MONTH_DATE_RE.source, 'gi'), ' ');
    const ms = [...clean.matchAll(AMT_RE)];
    const textPart = s => s.replace(/[^\p{L}\d&'’ .-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!ms.length) {
      const txt = textPart(clean);
      if (/\p{L}{3,}/u.test(txt)) lastText = txt;
      continue;
    }
    const m = ms.find(x => x[1] || x[4]) || ms[ms.length - 1];
    const val = parseFloat(m[2].replace(/[.\s]/g, '') + '.' + m[3]);
    let txt = textPart(clean.replace(AMT_RE, ' '));
    const n = norm(line);
    // El OCR a veces se come el "−": sin signo = gasto. Ingreso solo con "+" o palabras claras.
    const income = (m[1] || '').trim() === '+' || /nomina|ingreso|abono(?! (de )?transporte)|transferencia recibida|bizum recibido|devolucion|reembolso/.test(norm(line + ' ' + lastText));
    const isTotal = /\btotal\b/.test(n) && !/sub ?total|base|iva/.test(n);
    const isNoise = /saldo|disponible|\biva\b|base imp|cambio|entregado|limite/.test(n);
    if (!/\p{L}{3,}/u.test(txt)) txt = lastText;
    entries.push({ amount: income ? val : -val, income, note: txt, date: lastDate, isTotal, isNoise });
    lastText = '';
  }

  // ¿Es un ticket? → un único gasto con el TOTAL
  const totals = entries.filter(e => e.isTotal);
  if (totals.length) {
    const tot = totals.reduce((a, e) => (Math.abs(e.amount) > Math.abs(a.amount) ? e : a));
    const merchant = lines.find(l => /\p{L}{3,}/u.test(l) && !/ticket|factura|simplificada|nif|cif|c\.i\.f|tel[eé]f|www|fecha|hora/i.test(l)) || '';
    return finalizeItems([{ amount: -Math.abs(tot.amount), note: cleanNote(merchant), date: firstDate }]);
  }
  let raw = entries.filter(e => !e.isNoise).map(e => ({ amount: e.amount, income: e.income, note: cleanNote(e.note), date: e.date }));

  // Último recurso: "12 € Mercadona", "Mercadona 12€"
  if (!raw.length) {
    const m = String(text).match(/(-)?(\d+(?:[.,]\d{1,2})?)\s?(?:€|eur)|€\s?(\d+(?:[.,]\d{1,2})?)/i);
    if (m) {
      const amount = parseAmount(m[2] || m[3]);
      const note = cleanNote(String(text).replace(m[0], ' ').replace(/[^\p{L}\d&'’ .-]/gu, ' '));
      raw = [{ amount: -Math.abs(amount), note, date: firstDate }];
    } else {
      const only = String(text).trim().match(/^(\d+(?:[.,]\d{1,2})?)\s+(.+)$|^(.+?)\s+(\d+(?:[.,]\d{1,2})?)$/);
      if (only) raw = [{ amount: -Math.abs(parseAmount(only[1] || only[4])), note: cleanNote(only[2] || only[3]), date: null }];
    }
  }
  return finalizeItems(raw);
}

/** Separa ingresos, marca posibles duplicados y propone categoría. */
function finalizeItems(raw) {
  raw = raw.filter(x => isFinite(x.amount) && x.amount !== 0);
  const hasNeg = raw.some(x => x.amount < 0);
  const existing = new Set(state.expenses.map(e => e.date + '|' + e.amount.toFixed(2)));
  let incomes = 0;
  const items = [], incomeKeys = [];
  for (const x of raw) {
    if (x.income || (hasNeg && x.amount > 0)) { incomes++; incomeKeys.push(`${x.date || ''}|${Math.abs(x.amount).toFixed(2)}`); continue; }
    const amount = Math.abs(x.amount), date = x.date || todayISO();
    const dup = existing.has(date + '|' + amount.toFixed(2));
    const cat = autoCat(x.note) || 'otros';
    items.push({ amount, note: x.note || '', date, cat, sub: cat === 'ocio' ? guessSub(x.note) : '', dup, checked: !dup });
  }
  return { items, incomes, incomeKeys };
}

function loadingSheet(msg) {
  openSheet(`${sheetHead('')}<div class="ob"><div class="ob-ic">${ic('buscar')}</div><h2>${msg}</h2>
    <p class="muted" id="loadMsg">Se hace en tu propio dispositivo: la imagen no se sube a ningún sitio.</p>
    <div class="progress"><i id="loadBar"></i></div></div>`, 'loading');
}

const OCR_MAX = 10;
/** En las capturas de pantalla (fondo blanco o negro) se sube el contraste:
    así el lector ve también los textos grises, como las fechas "Ayer" o "Domingo 22".
    Las fotos (tickets…) se quedan como están. */
async function ocrInput(file) {
  try {
    const bmp = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    bmp.close && bmp.close();
    const im = ctx.getImageData(0, 0, c.width, c.height), d = im.data;
    let light = 0, dark = 0, tot = 0;
    for (let i = 0; i < d.length; i += 64) {
      const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (v >= 240) light++; else if (v <= 25) dark++;
      tot++;
    }
    const inv = dark / tot > 0.5;           // modo oscuro: letras claras sobre negro
    if (!inv && light / tot < 0.5) return file;
    for (let i = 0; i < d.length; i += 4) {
      let v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (inv) v = 255 - v;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (v - 60) * 255 / 175));   // gris 60→negro, 235→blanco
    }
    ctx.putImageData(im, 0, 0);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/png'));
  } catch { return file; }
}

/** Misma fecha + importe + comercio. Basta la 1.ª palabra del comercio, porque una foto
    puede cortar "Vueling Airlines" en "Vueling" (menos en Bizum, donde importa a quién). */
function dupKey(it) {
  const mk = merchantKey(it.note), w0 = mk.split(' ')[0];
  return `${it.date}|${it.amount.toFixed(2)}|${/^(bizum|transferencia|traspaso|recibo|adeudo|pago)$/.test(w0) ? mk : w0}`;
}

/** Lee una o varias capturas en el propio móvil y junta los gastos (sin repetir los que salen en dos fotos). */
async function runOCR(files) {
  files = [].concat(files).slice(0, OCR_MAX);
  const n = files.length;
  loadingSheet(n > 1 ? `Leyendo ${n} capturas…` : 'Leyendo la captura…');
  let cur = 0;
  const msg = t => { const lm = $('#loadMsg'); if (lm) lm.textContent = t; };
  try {
    await loadScript(TESSERACT_URL);
    const worker = await Tesseract.createWorker('spa', 1, {
      workerPath: libURL(TESSERACT_DIR + '/worker.min.js'), corePath: libURL(TESSERACT_DIR), langPath: libURL(TESSERACT_DIR), workerBlobURL: false,
      logger: m => {
        const bar = $('#loadBar');
        if (!bar) return;
        if (m.status === 'recognizing text') bar.style.width = Math.round((cur + m.progress) / n * 100) + '%';
        else if (/loading|initializ/.test(m.status)) { bar.style.width = '8%'; msg('La primera vez descarga el "diccionario" (unos segundos)…'); }
      },
    });
    const seen = new Map();   // clave → gastos ya apuntados con esa clave
    const items = [], incomeSeen = new Set();
    for (cur = 0; cur < n; cur++) {
      if (n > 1) msg(`Captura ${cur + 1} de ${n}. Se hace en tu móvil: no se sube a ningún sitio.`);
      const { data } = await worker.recognize(await ocrInput(files[cur]));
      if (sheetKind !== 'loading') { await worker.terminate(); return; } // lo ha cancelado
      const res = textToItems(data.text);
      (res.incomeKeys || []).forEach(k => incomeSeen.add(k));
      const here = new Map();   // clave → cuántas veces sale en esta foto
      for (const it of res.items) {
        const k = dupKey(it);
        const i = (here.get(k) || 0) + 1;
        here.set(k, i);
        const prev = seen.get(k) || [];
        if (i <= prev.length) {                  // ya salió en otra foto: es la misma captura solapada
          const old = prev[i - 1];
          if (it.note.length > old.note.length) old.note = it.note;   // nos quedamos con el nombre más completo
        } else { items.push(it); prev.push(it); seen.set(k, prev); }
      }
    }
    await worker.terminate();
    if (sheetKind !== 'loading') return;
    items.sort((a, b) => b.date.localeCompare(a.date));
    handleParsed({ items, incomes: incomeSeen.size }, 'ocr');
  } catch (err) {
    if (sheetKind !== 'loading') return;
    setSheet(`${sheetHead('')}<div class="ob"><div class="ob-ic">${ic('info')}</div><h2>No he podido leerla${n > 1 ? 's' : ''}</h2>
      <p class="muted">La primera vez hace falta conexión para descargar el lector. También puedes escribir el importe a mano.</p>
      <button class="btn primary w100" data-action="openAddBlank">Apuntar a mano</button></div>`);
  }
}

function handleParsed({ items, incomes }, source) {
  if (!items.length) {
    closeSheet();
    openAdd({ source });
    toast(incomes ? 'Solo he visto ingresos, no gastos' : 'No he encontrado importes. Escríbelo tú');
    return;
  }
  if (items.length === 1 && source !== 'csv') {
    const it = items[0];
    closeSheet();
    openAdd({ amount: it.amount, note: it.note, date: it.date, source });
    if (it.cat && it.cat !== 'otros') $$('.catgrid .cat').forEach(b => b.classList.toggle('suggested', b.dataset.cat === it.cat));
    toast('Revisa el importe y toca la categoría');
    return;
  }
  openReview(items, source, incomes);
}

/* ---------- Revisión de varios movimientos ---------- */
let review = null;
function openReview(items, source, incomes = 0) {
  review = { items: items.slice(0, 600), source, incomes };
  openSheet(reviewHTML(), 'review');
}
function reviewHTML() {
  const n = review.items.filter(i => i.checked).length;
  const dups = review.items.filter(i => i.dup).length;
  return `${sheetHead(`${review.items.length} ${review.items.length === 1 ? 'gasto encontrado' : 'gastos encontrados'}`)}
    ${review.source === 'ia' ? `<button class="btn link" data-action="aiOpen">${ic('izq')} Volver a la conversación</button>` : ''}
    <p class="muted small">Revisa y corrige lo que haga falta. Solo se guardan los marcados.
    ${review.incomes ? `He ignorado ${review.incomes} ${review.incomes === 1 ? 'ingreso' : 'ingresos'}.` : ''} ${dups ? `<b>${dups} parecen repetidos</b> (ya estaban apuntados) y los he desmarcado.` : ''}</p>
    <div class="btn-row" style="margin-bottom:10px"><button class="btn sm ghost" data-action="rvAll" data-v="1">Marcar todos</button><button class="btn sm ghost" data-action="rvAll" data-v="0">Ninguno</button></div>
    ${review.items.map((it, i) => `<div class="rv ${it.checked ? '' : 'off'}" data-i="${i}">
      <div class="rv-top"><input type="checkbox" data-rv="checked" ${it.checked ? 'checked' : ''} aria-label="Guardar este gasto">
        <input class="rv-note" data-rv="note" value="${esc(it.note)}" placeholder="Concepto">
        <input class="rv-amt" data-rv="amount" inputmode="decimal" value="${amountToStr(it.amount)}" aria-label="Importe"></div>
      <div class="rv-bottom"><select data-rv="cat" aria-label="Categoría">${CATS.map(c => `<option value="${c.id}" ${c.id === it.cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
        <input type="date" data-rv="date" value="${esc(it.date)}" aria-label="Fecha"></div>
      ${it.cat === 'ocio' ? `<select class="rv-sub" data-rv="sub" aria-label="Tipo de ocio"><option value="">Ocio (sin especificar)</option>${subsOf('ocio').map(s => `<option value="${esc(s.id)}" ${s.id === it.sub ? 'selected' : ''}>${show(s.name)}</option>`).join('')}<option value="__new">Otro tipo…</option></select>` : ''}
      ${it.dup ? `<div class="dup">${ic('info')} Puede que ya esté apuntado</div>` : ''}
    </div>`).join('')}
    <div class="sticky-save"><button class="btn primary w100" data-action="rvSave" ${n ? '' : 'disabled'}>Guardar ${n} ${n === 1 ? 'gasto' : 'gastos'}</button></div>`;
}
function reviewSave() {
  const chosen = review.items.filter(i => i.checked && i.amount > 0);
  const ids = [];
  for (const it of chosen) {
    const e = { id: uid(), amount: it.amount, cat: it.cat, note: it.note, date: it.date || todayISO(), ts: Date.now(), source: review.source };
    if (it.cat === 'ocio' && it.sub) e.sub = it.sub;
    state.expenses.push(e); ids.push(e.id);
    if (it.note) learn(it.note, it.cat, it.cat === 'ocio' ? it.sub : '');
  }
  if (review.source === 'ia') ai = null;   // conversación terminada
  save(); closeSheet(); render();
  toast(`${chosen.length} ${chosen.length === 1 ? 'gasto guardado' : 'gastos guardados'}`, { undo: () => { state.expenses = state.expenses.filter(e => !ids.includes(e.id)); } });
  checkBadges();
}

/* ---------- Pegar texto ---------- */
async function pasteText() {
  let text = '';
  try { if (navigator.clipboard?.readText) text = await navigator.clipboard.readText(); } catch (e) { /* sin permiso */ }
  if (text && text.trim()) {
    const res = textToItems(text);
    if (res.items.length) { handleParsed(res, 'paste'); return; }
  }
  openSheet(`${sheetHead('Pegar texto')}
    <p class="muted small">Pega una notificación del banco, un email de compra o una lista de movimientos. Yo saco los importes.</p>
    <label class="field"><textarea id="pasteArea" placeholder="Ej.: Compra en MERCADONA por 23,45 €">${esc(text)}</textarea></label>
    <button class="btn primary w100" data-action="pasteGo">Buscar gastos</button>`, 'paste');
}

/* ---------- Importar movimientos del banco (CSV / Excel) ---------- */
async function readTextSmart(file) {
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const head = text.split(/\r?\n/).slice(0, 20).join('\n');
  const delim = [';', ',', '\t'].map(d => [d, head.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c));
}
function cellDate(c) {
  if (c instanceof Date && !isNaN(c)) return toISO(new Date(c.getTime() + 12 * 3600e3));
  if (typeof c === 'number' && c > 30000 && c < 80000) {
    const d = new Date(Math.round((c - 25569) * 86400e3));
    return validISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  return parseDateStrict(c);
}
const cellNum = c => (typeof c === 'number' ? c : parseAmount(String(c ?? '')));

function rowsToItems(rows) {
  const N = c => norm(String(c ?? '')).trim();
  let hi = -1, cols = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map(N);
    const find = re => h.findIndex(x => re.test(x));
    let date = find(/fecha.*oper|f\.? ?oper/);
    if (date < 0) date = find(/fecha|^date|^f\.? ?valor/);
    const amount = h.findIndex(x => /importe|amount|cantidad|^monto/.test(x) && !/saldo|balance/.test(x));
    const debit = find(/^cargo|^debe|debit|^gasto/), credit = find(/^abono|^haber|credit|^ingreso/);
    const desc = find(/concepto|descrip|detalle|movimiento|comercio|description|payee|beneficiario|establecimiento/);
    if (date >= 0 && (amount >= 0 || debit >= 0)) { hi = i; cols = { date, amount, debit, credit, desc }; break; }
  }
  if (!cols) cols = guessCols(rows);
  if (!cols) return null;
  const raw = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const date = cellDate(r[cols.date]);
    if (!date) continue;
    let amt;
    if (cols.amount >= 0) amt = cellNum(r[cols.amount]);
    else {
      const d = cellNum(r[cols.debit]), c = cols.credit >= 0 ? cellNum(r[cols.credit]) : NaN;
      amt = isFinite(d) && d !== 0 ? -Math.abs(d) : (isFinite(c) ? Math.abs(c) : NaN);
    }
    if (!isFinite(amt) || amt === 0) continue;
    const note = cols.desc >= 0 ? String(r[cols.desc] ?? '')
      : r.filter((c, j) => j !== cols.date && j !== cols.amount && typeof c === 'string' && !/^[-\d.,\s€]+$/.test(c)).sort((a, b) => b.length - a.length)[0] || '';
    raw.push({ date, amount: amt, note: cleanNote(note) });
  }
  return finalizeItems(raw);
}
function guessCols(rows) {
  const sample = rows.slice(0, 60), width = Math.max(...sample.map(r => r.length));
  let best = { date: -1, amount: -1, desc: -1 }, ds = 0, as = 0, ls = 0;
  for (let j = 0; j < width; j++) {
    const vals = sample.map(r => r[j]).filter(v => v !== '' && v != null);
    if (!vals.length) continue;
    const dScore = vals.filter(v => cellDate(v)).length / vals.length;
    const aScore = vals.filter(v => typeof v === 'number' || /^[-+]?[\d.,]+\s?€?$/.test(String(v).trim()) && /[.,]\d{2}\s?€?$/.test(String(v).trim())).length / vals.length;
    const len = vals.reduce((a, v) => a + String(v).length, 0) / vals.length;
    if (dScore > 0.6 && dScore > ds) { ds = dScore; best.date = j; }
    else if (aScore > 0.6 && aScore > as && best.amount < 0) { as = aScore; best.amount = j; }
    else if (len > ls && dScore < 0.3 && aScore < 0.3) { ls = len; best.desc = j; }
  }
  return best.date >= 0 && best.amount >= 0 ? { ...best, debit: -1, credit: -1 } : null;
}

async function importBank(file) {
  loadingSheet('Leyendo tus movimientos…');
  try {
    let rows;
    if (/\.xlsx?$/i.test(file.name)) {
      await loadScript(XLSX_URL);
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' })
        .map(r => r.map(c => (typeof c === 'string' ? c.trim() : c)))
        .filter(r => r.some(c => c !== ''));
    } else {
      rows = parseCSV(await readTextSmart(file));
    }
    const res = rowsToItems(rows);
    if (!res || !res.items.length) throw new Error('vacío');
    openReview(res.items, 'csv', res.incomes);
  } catch (err) {
    setSheet(`${sheetHead('')}<div class="ob"><div class="ob-ic">${ic('duda')}</div><h2>No entiendo este archivo</h2>
      <p class="muted">Necesito un CSV o Excel con columnas de <b>fecha</b>, <b>concepto</b> e <b>importe</b>. Descárgalo desde la web de tu banco (Movimientos → Exportar).</p></div>`);
  }
}

/* =====================================================================
   Ajustes, gastos fijos y copias de seguridad
   ===================================================================== */
function settingsHTML() {
  const s = state.settings;
  const opts = id => CATS.map(c => `<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${c.name}</option>`).join('');
  return `${sheetHead('Ajustes')}
    <div class="section-title">Apariencia</div>
    <div class="looks" role="radiogroup" aria-label="Apariencia">${LOOKS.map(([v, l, i]) => `<button class="look ${lookNow() === v ? 'on' : ''}" data-action="theme" data-v="${v}" role="radio" aria-checked="${lookNow() === v}">${ic(i)}<span>${l}</span>${lookNow() === v ? `<i>${ic('check')}</i>` : ''}</button>`).join('')}</div>
    <button class="toggle-row" data-action="calmToggle" role="switch" aria-checked="${!!s.calm}"><span class="grow"><b>Modo calma</b><br><span class="muted small">Sin animaciones ni confeti. Todo más quieto.</span></span><span class="switch ${s.calm ? 'on' : ''}"></span></button>

    <div class="section-title">Tu mes</div>
    <div class="grid2">
      <label class="field"><span>Ingresos al mes</span><input data-setting="income" inputmode="decimal" placeholder="1500" value="${esc(s.income || '')}"></label>
      <label class="field"><span>Quiero ahorrar</span><input data-setting="saveGoal" inputmode="decimal" placeholder="150" value="${esc(s.saveGoal || '')}"></label>
      <label class="field"><span>Día de cobro</span><input data-setting="startDay" inputmode="numeric" placeholder="1" value="${esc(s.startDay || 1)}"></label>
      <label class="field"><span>Horas de trabajo/mes</span><input data-setting="hoursMonth" inputmode="numeric" placeholder="160" value="${esc(s.hoursMonth || 160)}"></label>
    </div>
    <p class="muted small">Presupuesto para gastar = ingresos − ahorro. Los gastos fijos salen de ahí.</p>

    <div class="section-title">Gastos fijos (se apuntan solos)</div>
    <ul class="list-plain">${state.recurring.map(r => `<li><span class="lead">${iconOf(catOf(r.cat))}</span><span class="grow"><b>${show(r.name)}</b><br><span class="muted small">Día ${esc(r.day)} · ${money(r.amount)}</span></span><button class="del" data-action="delRecurring" data-id="${esc(r.id)}" aria-label="Quitar">${ICON_X}</button></li>`).join('') || '<li class="muted small">Aún no tienes ninguno. Alquiler, móvil, gimnasio, Netflix…</li>'}</ul>
    <div class="grid2">
      <label class="field"><span>Nombre</span><input id="rName" placeholder="Alquiler"></label>
      <label class="field"><span>Importe</span><input id="rAmount" inputmode="decimal" placeholder="650"></label>
      <label class="field"><span>Día del mes</span><input id="rDay" inputmode="numeric" placeholder="1"></label>
      <label class="field"><span>Categoría</span><select id="rCat">${opts('casa')}</select></label>
    </div>
    <button class="btn ghost w100" data-action="addRecurring">${ic('mas')} Añadir gasto fijo</button>
    <p class="muted small">Se empieza a apuntar a partir de hoy (no duplica lo de este mes si ya ha pasado su día).</p>

    <div class="section-title">Importar del banco</div>
    <p class="muted small">Descarga tus movimientos en CSV o Excel desde la web de tu banco y súbelos aquí. Detecto repetidos para que no se dupliquen.</p>
    <button class="btn ghost w100" data-action="importBank">${ic('banco')} Importar movimientos (CSV / Excel)</button>

    <div class="section-title">Asistente con IA</div>
    ${aiCfg.key
      ? `<p class="muted small">Activo en este dispositivo. Gastado hasta ahora: <b>${aiSpentText()}</b> (cálculo aproximado; el real lo ves en <a href="${AI_CONSOLE}/settings/billing" target="_blank" rel="noopener">platform.claude.com</a>).</p>
        <div class="btn-row"><button class="btn ghost" data-action="aiOpen">${ic('mensaje')} Abrir asistente</button><button class="btn ghost" data-action="aiForget">Quitar llave</button></div>`
      : `<p class="muted small">Mándale capturas del banco y explícale de palabra qué es cada cosa; te pregunta lo que no sepa. Cuesta céntimos al mes.</p>
        <button class="btn ghost w100" data-action="aiOpen">${ic('mensaje')} Activar asistente</button>`}

    ${syncSettingsBlock()}

    ${pushSettingsBlock()}

    <div class="section-title">Copias de seguridad</div>
    <p class="muted small">${sync.cfg ? 'Tus datos están en tus dispositivos sincronizados. Aun así, una copia de vez en cuando no sobra.' : 'Tus datos solo están en este dispositivo. Guarda una copia en iCloud Drive / Archivos de vez en cuando.'}${s.lastBackup ? ` Última: ${niceDate(s.lastBackup).toLowerCase()}.` : ''}</p>
    <div class="btn-row">
      <button class="btn primary" data-action="exportBackup">${ic('guardar')} Guardar copia</button>
      <button class="btn ghost" data-action="importBackup">${ic('subir')} Restaurar</button>
    </div>
    <button class="btn link" data-action="exportCSV">Exportar gastos a Excel (CSV)</button>

    <div class="section-title">Zona delicada</div>
    <button class="btn danger w100" data-action="wipe">Borrar todos mis datos</button>
    <p class="muted small" style="text-align:center;margin-top:16px">${ic('candado')} ${sync.cfg ? 'Tus datos viajan cifrados entre tus dispositivos' : 'Tus datos no salen de este dispositivo'}</p>`;
}

function addRecurring() {
  const name = $('#rName').value.trim(), amount = parseAmount($('#rAmount').value), day = parseInt($('#rDay').value, 10) || 1, cat = $('#rCat').value;
  if (!name || !(amount > 0)) { toast('Pon nombre e importe'); return; }
  state.recurring.push({ id: uid(), name, amount: Math.abs(amount), cat, day: Math.min(31, Math.max(1, day)), created: todayISO() });
  applyRecurring(); save(); setSheet(settingsHTML()); render();
  toast(`${name} se apuntará solo cada mes`);
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function shareOrDownload(blob, name, type) {
  const file = new File([blob], name, { type });
  if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  download(blob, name);
  return true;
}
async function exportBackup() {
  const ok = await shareOrDownload(new Blob([JSON.stringify(state)], { type: 'application/json' }), `hucha-copia-${todayISO()}.json`, 'application/json');
  if (!ok) return;
  state.settings.lastBackup = todayISO();
  save(); render();
  if (sheetKind === 'settings') setSheet(settingsHTML());
  toast('Copia guardada', { icon: 'check' });
  checkBadges();
}
async function importBackupFile(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.expenses)) throw new Error('formato');
    const d = DEFAULT(), clean = cleanState(data);
    if (!confirm(`Esta copia tiene ${clean.expenses.length} gastos. Se sustituirán tus datos actuales. ¿Seguro?`)) return;
    const before = state;
    state = { ...d, ...clean, settings: { ...d.settings, ...(clean.settings || {}), onboarded: true } };
    // Antes de guardar, comprobar que la app puede enseñarla; si no, se queda todo como estaba
    try { viewHoy(); viewMes(); viewAhorro(); settingsHTML(); } catch (e) { state = before; throw e; }
    save(); applyTheme(); closeSheet(); render();
    toast('Copia restaurada', { icon: 'check' });
  } catch (e) { toast('Ese archivo no es una copia de Hucha'); }
}
function exportCSV() {
  const rows = [['Fecha', 'Categoría', 'Concepto', 'Importe', 'Origen', 'Imprevisto', 'Fijo']].concat(
    [...state.expenses].sort((a, b) => a.date.localeCompare(b.date)).map(e => [e.date, catOf(e.cat).name, e.note || '', e.amount.toFixed(2).replace('.', ','), { manual: 'A mano', ocr: 'Captura', paste: 'Texto pegado', csv: 'Banco', fijo: 'Gasto fijo', wish: 'Lista de espera' }[e.source] || e.source, e.extra ? 'Sí' : '', isFixed(e) ? 'Sí' : '']));
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  shareOrDownload(new Blob([csv], { type: 'text/csv' }), `hucha-gastos-${todayISO()}.csv`, 'text/csv');
}
/* Apariencia (guía de diseño): un solo acento por modo. Se guarda en settings.theme (auto | light | dark), solo en este dispositivo.
   Los antiguos colores a elegir (settings.accent) ya no se usan; el dato se deja donde está. */
const LOOKS = [['auto', 'Automático', 'auto'], ['light', 'Luz', 'sol'], ['dark', 'Noche', 'luna']];
const LOOK_BG = { light: '#F6F6F4', dark: '#111111' };   // --bg de cada modo, para la barra de estado del móvil
const lookNow = () => (LOOKS.some(l => l[0] === state.settings.theme) ? state.settings.theme : 'auto');
function applyTheme() {
  const h = document.documentElement, t = lookNow();
  if (t === 'auto') h.removeAttribute('data-theme'); else h.setAttribute('data-theme', t);
  $$('meta[name="theme-color"]').forEach(m => { m.content = LOOK_BG[t !== 'auto' ? t : /dark/.test(m.getAttribute('media')) ? 'dark' : 'light']; });
  h.classList.toggle('calm', !!state.settings.calm);
}

/* =====================================================================
   Metas y lista de espera (hojas)
   ===================================================================== */
let goalDraft = null;
function goalSheetHTML() {
  const g = goalDraft;
  return `${sheetHead(g.id ? 'Editar meta' : 'Nueva meta')}
    <div class="emoji-pick">${GOAL_EMOJIS.map(e => `<button data-action="goalEmoji" data-v="${e}" class="${g.emoji === e ? 'on' : ''}" aria-label="Icono: ${EMOJI_ICON[[...e][0]]}" aria-pressed="${g.emoji === e}">${iconOf({ emoji: e })}</button>`).join('')}</div>
    <label class="field"><span>¿Para qué ahorras?</span><input id="gName" value="${esc(g.name)}" placeholder="Colchón de emergencia"></label>
    <label class="field"><span>¿Cuánto necesitas?</span><input id="gTarget" inputmode="decimal" value="${g.target ? amountToStr(g.target) : ''}" placeholder="1000"></label>
    ${g.id ? `<label class="field"><span>Llevas ahorrado</span><input id="gSaved" inputmode="decimal" value="${amountToStr(g.saved)}"></label>` : ''}
    <button class="btn primary w100" data-action="goalSave">${g.id ? 'Guardar' : 'Crear meta'}</button>
    ${g.id ? '<button class="btn link" data-action="goalDelete" style="color:var(--warn)">Borrar meta</button>' : ''}`;
}
function goalAdd(g, n) {
  const before = g.saved;
  const oldPct = g.saved / g.target;
  g.saved = Math.round((g.saved + n) * 100) / 100;
  const newPct = g.saved / g.target;
  save(); render();
  const crossed = [0.25, 0.5, 0.75, 1].find(m => oldPct < m && newPct >= m);
  if (crossed) {
    confetti();
    toast(crossed === 1 ? `¡Meta "${g.name}" conseguida!` : `¡${Math.round(crossed * 100)} % de "${g.name}"! Sigue así`, { undo: () => { g.saved = before; } });
  } else toast(`+${money(n)} a ${g.name}`, { undo: () => { g.saved = before; } });
  checkBadges();
}
function askNumber(title, onOk) {
  askNumber.cb = onOk;
  openSheet(`${sheetHead(title)}<div class="big-input"><input id="askNum" inputmode="decimal" placeholder="0"><span>€</span></div>
    <button class="btn primary w100" data-action="askOk">Añadir</button>`, 'ask');
  setTimeout(() => $('#askNum')?.focus(), 50);
}
let wishWait = 48;
function wishSheetHTML() {
  return `${sheetHead('Nuevo antojo')}
    <p class="muted small">Apúntalo aquí en lugar de comprarlo ahora. ${avisosOn() ? 'Cuando pase el tiempo te llega un aviso, por la tarde-noche, y decides con calma.' : 'Cuando pase el tiempo te lo pregunto en Hoy, y decides con calma.'}</p>
    <label class="field"><span>¿Qué quieres comprar?</span><input id="wName" placeholder="Zapatillas nuevas"></label>
    <label class="field"><span>¿Cuánto cuesta?</span><input id="wPrice" inputmode="decimal" placeholder="80"></label>
    <div class="field"><span>¿Cuánto esperamos?</span><div class="btn-row">${[[24, '24 h'], [48, '48 h'], [168, '1 semana'], [720, '30 días']].map(([h, l]) => `<button class="btn sm ${wishWait === h ? 'primary' : 'ghost'}" data-action="wishWait" data-v="${h}">${l}</button>`).join('')}</div></div>
    <button class="btn primary w100" data-action="wishSave">Dejar en espera</button>`;
}

/* =====================================================================
   Bienvenida (3 preguntas)
   ===================================================================== */
let ob = null;
function obHTML() {
  const s = state.settings;
  const steps = [
    () => `<div class="ob"><div class="ob-ic">${ic('hucha')}</div><h2>¡Hola! Soy tu Hucha</h2>
      <p>Apuntar un gasto te llevará <b>2 toques</b>. Yo hago las cuentas, busco dónde puedes ahorrar y celebro tus avances.</p>
      <p class="muted small">${ic('candado')} Todo se guarda en tu dispositivo. Si quieres usarla también en otro, puedes sincronizarla cifrada.</p>
      <button class="btn primary w100" data-action="obNext">Empezar (30 segundos)</button>
      <button class="btn link" data-action="syncJoin">¿Ya usas Hucha en otro dispositivo? Vincular</button></div>`,
    () => `<div class="ob"><div class="ob-step">1 de 3</div><h2>¿Cuánto cobras al mes?</h2>
      <p class="muted">Más o menos. Sirve para calcular cuánto puedes gastar cada día.</p>
      <div class="big-input"><input id="obIncome" inputmode="decimal" placeholder="1500" value="${esc(s.income || '')}"><span>€</span></div>
      <button class="btn primary w100" data-action="obNext">Siguiente</button>
      <button class="btn link" data-action="obSkip">Prefiero no decirlo ahora</button></div>`,
    () => {
      const inc = s.income || 0, v = s.saveGoal || 0;
      return `<div class="ob"><div class="ob-step">2 de 3</div><h2>¿Cuánto quieres ahorrar al mes?</h2>
        <p class="muted">Lo apartamos primero, como si fuera un gasto fijo. Puedes cambiarlo cuando quieras.</p>
        <div class="big-input"><input id="obSave" inputmode="decimal" placeholder="0" value="${esc(v || '')}" aria-label="Ahorro al mes"><span>€</span></div>
        ${inc ? `<input type="range" id="obSlider" class="slider" min="0" max="${saveSliderMax(inc)}" step="5" value="${Math.min(v, saveSliderMax(inc))}" aria-label="Ahorro al mes">
          <p class="save-info" id="obSaveInfo">${saveInfo(v, inc)}</p>
          <div class="chips" id="obChips">${savePresets(inc).map(([l, x]) => `<button class="chip ${x === v ? 'on' : ''}" data-action="obSave" data-v="${x}">${l}<small>${moneyR(x)}</small></button>`).join('')}</div>
          <p class="muted small">Escribe la cantidad que quieras o mueve la barra. Los botones son solo atajos.</p>`
        : '<p class="muted small">Escribe la cantidad que quieras. Puede ser 0.</p>'}
        <button class="btn primary w100" data-action="obNext">Siguiente</button></div>`;
    },
    () => `<div class="ob"><div class="ob-step">3 de 3</div><h2>¿Qué día cobras?</h2>
      <p class="muted">Tu "mes" empezará ese día. Desliza la ruleta.</p>
      ${dayWheelHTML(s.startDay || 1, 'ob')}
      <p class="muted small" id="wheelInfo">${esc(payDayInfo(s.startDay || 1))}</p>
      <button class="btn primary w100" data-action="obFinish">¡Listo!</button></div>`,
  ];
  return steps[ob.step]();
}
/* ---------- Ahorro: barra + cantidad libre ---------- */
const saveSliderMax = inc => Math.max(50, Math.round(inc * 0.5 / 10) * 10);
const savePresets = inc => [['Nada', 0], ['5 %', .05], ['10 %', .1], ['20 %', .2]].map(([l, f]) => [l, Math.round(inc * f / 10) * 10]);
function saveInfo(v, inc) {
  if (!inc) return '';
  if (v >= inc) return 'Es todo lo que cobras: no te quedaría nada para vivir.';
  return `<b>${Math.round(v / inc * 100)} %</b> de lo que cobras · te quedan <b>${moneyR(inc - v)}</b> al mes para tus gastos`;
}
function obSaveChanged(v, from) {
  v = Math.max(0, Math.round((v || 0) * 100) / 100);
  const inc = state.settings.income || 0;
  const input = $('#obSave'), slider = $('#obSlider'), info = $('#obSaveInfo');
  if (input && from !== 'input') input.value = v || (from === 'chip' ? '0' : '');
  if (slider && from !== 'slider') slider.value = Math.min(v, Number(slider.max));
  if (info) info.innerHTML = saveInfo(v, inc);
  $$('#obChips .chip').forEach(c => c.classList.toggle('on', Number(c.dataset.v) === v));
}

/* ---------- Ruleta de días (1–31) ---------- */
function dayWheelHTML(v, kind) {
  return `<div class="wheel">
    <div class="wheel-band" aria-hidden="true"><span>día</span></div>
    <div class="wheel-list" data-wheel="${kind}" data-value="${esc(v)}" tabindex="0" role="listbox" aria-label="Día de cobro">
      <div class="wheel-pad"></div>
      ${Array.from({ length: 31 }, (_, i) => `<div class="wheel-item" role="option" data-day="${i + 1}">${i + 1}</div>`).join('')}
      <div class="wheel-pad"></div>
    </div></div>`;
}
function payDayInfo(d) {
  if (d === 1) return 'Tu mes irá del día 1 al último día de cada mes.';
  return `Tu mes irá del día ${d} al ${d - 1} del mes siguiente.${d > 28 ? ` Si un mes no tiene día ${d}, empieza el último día de ese mes.` : ''}`;
}
function initWheels() {
  $$('[data-wheel]').forEach(list => {
    if (list.dataset.ready) return;
    list.dataset.ready = '1';
    const items = $$('.wheel-item', list);
    const h = () => items[0].offsetHeight || 44;
    const mark = d => {
      items.forEach(it => { const on = Number(it.dataset.day) === d; it.classList.toggle('on', on); it.setAttribute('aria-selected', on); });
    };
    const start = Number(list.dataset.value) || 1;
    list.scrollTop = (start - 1) * h();
    mark(start);
    let raf = 0;
    list.addEventListener('scroll', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const d = Math.min(31, Math.max(1, Math.round(list.scrollTop / h()) + 1));
        if (d === Number(list.dataset.value)) return;
        list.dataset.value = d; mark(d);
        if (list.dataset.wheel === 'ob') { state.settings.startDay = d; const i = $('#wheelInfo'); if (i) i.textContent = payDayInfo(d); }
      });
    });
    list.addEventListener('click', e => {
      const it = e.target.closest('.wheel-item');
      if (it) list.scrollTo({ top: (Number(it.dataset.day) - 1) * h(), behavior: 'smooth' });
    });
    list.addEventListener('keydown', e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      list.scrollBy({ top: e.key === 'ArrowUp' ? -h() : h(), behavior: 'smooth' });
    });
  });
}

function obReadInputs() {
  const inc = $('#obIncome'), sv = $('#obSave');
  if (inc) { const v = parseAmount(inc.value); state.settings.income = v > 0 ? v : 0; }
  if (sv) { const v = parseAmount(sv.value); state.settings.saveGoal = v > 0 ? v : 0; }
}

/* =====================================================================
   Sincronización entre dispositivos (gratis, sin servidor)
   Los datos se guardan en un Gist SECRETO de tu cuenta de GitHub, CIFRADOS
   con AES-256 en tu dispositivo. GitHub solo ve texto ilegible; la clave
   va dentro del "código de vinculación" y nunca sale de tus dispositivos.
   ===================================================================== */
const SYNC_KEY = 'hucha.sync';          // {t: token, g: gistId, k: clave}  (solo en este dispositivo)
const SYNC_BASE_KEY = 'hucha.syncBase'; // última versión común: sirve para saber qué se ha borrado
const GIST_FILE = 'hucha.json';
const GH_API = 'https://api.github.com';
const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Hucha';
const LOCAL_ONLY = ['theme', 'accent', 'calm'];           // ajustes que cada dispositivo decide por su cuenta

const sync = { cfg: readJSON(SYNC_KEY), busy: false, again: false, timer: null, last: 0, error: '' };

function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } }
function writeJSON(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- Cifrado ---------- */
function bytesToB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const b64ToBytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
const cryptoKey = (k, use) => crypto.subtle.importKey('raw', b64ToBytes(k), 'AES-GCM', false, [use]);
async function encryptState(obj, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const buf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(k, 'encrypt'), new TextEncoder().encode(JSON.stringify(obj)));
  return JSON.stringify({ app: 'hucha', v: 1, iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(buf)) });
}
async function decryptState(text, k) {
  const p = JSON.parse(text);
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(p.iv) }, await cryptoKey(k, 'decrypt'), b64ToBytes(p.data));
  return JSON.parse(new TextDecoder().decode(buf));
}

/* ---------- GitHub ---------- */
function syncErr(code) { const e = new Error(code); e.code = code; return e; }
async function gh(path, token, opts = {}) {
  let res;
  try {
    res = await fetch(GH_API + path, {
      ...opts, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch (e) { throw syncErr('offline'); }
  if (res.status === 401) throw syncErr('auth');
  if (res.status === 403 || res.status === 404) throw syncErr(path.startsWith('/gists/') ? 'notfound' : 'scope');
  if (!res.ok) throw syncErr('server');
  return res.json();
}
async function readRemote(cfg) {
  const g = await gh(`/gists/${cfg.g}`, cfg.t);
  sync.files = g.files || {};   // lo usan los avisos (ficheros avisos-*.json)
  const f = g.files && g.files[GIST_FILE];
  if (!f) return null;
  let text = f.content;
  if (f.truncated) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
  if (!text || !text.trim().startsWith('{')) return null;
  let data;
  try { data = await decryptState(text, cfg.k); } catch (e) { throw syncErr('key'); }
  return isObj(data) ? cleanState(data) : null;
}
async function writeRemote(cfg, data) {
  await gh(`/gists/${cfg.g}`, cfg.t, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content: await encryptState(data, cfg.k) } } }) });
}

/* ---------- Mezcla de tres vías: une los cambios de los dos dispositivos ----------
   base = lo último que ambos tenían en común. Si algo cambió solo en un lado,
   gana ese lado; si se borró en un lado (y el otro no lo tocó), se borra. */
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
const same = (a, b) => stable(a) === stable(b);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const hasIds = a => Array.isArray(a) && a.every(x => isObj(x) && x.id != null);

function merge3(base, local, remote) {
  if (same(local, remote)) return local;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  // Los dos lados han cambiado
  if (hasIds(local) && hasIds(remote)) {
    const B = new Map((hasIds(base) ? base : []).map(x => [x.id, x]));
    const L = new Map(local.map(x => [x.id, x])), R = new Map(remote.map(x => [x.id, x]));
    const ids = [...new Set([...remote.map(x => x.id), ...local.map(x => x.id)])];
    return ids.map(id => merge3(B.get(id), L.get(id), R.get(id))).filter(x => x !== undefined);
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    const B = Array.isArray(base) ? base : [];
    return [...new Set([...remote, ...local])].filter(x => (local.includes(x) && remote.includes(x)) || !B.includes(x));
  }
  if (isObj(local) && isObj(remote)) {
    const B = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const v = merge3(B[k], local[k], remote[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return local; // mismo dato cambiado en los dos sitios: gana este dispositivo
}
function mergeStates(base, local, remote) {
  const d = DEFAULT();
  const out = merge3(base || d, local, { ...d, ...remote, settings: { ...d.settings, ...(remote.settings || {}) } });
  // El total "evitado" es un contador: se suman los incrementos de cada lado
  const b = (base || d).resistedTotal || 0;
  out.resistedTotal = Math.round(((local.resistedTotal || 0) + (remote.resistedTotal || 0) - b) * 100) / 100;
  for (const k of LOCAL_ONLY) { if (local.settings[k] === undefined) delete out.settings[k]; else out.settings[k] = local.settings[k]; }
  out.settings.onboarded = !!(local.settings.onboarded || (remote.settings || {}).onboarded);
  // Un gasto fijo pudo apuntarse a la vez en los dos dispositivos: quitar el repetido
  const seen = new Set();
  out.expenses = (out.expenses || []).filter(e => {
    if (!e.recurringId) return true;
    const k = e.recurringId + '|' + e.date;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  return { ...d, ...out, settings: { ...d.settings, ...out.settings } };
}

/* ---------- Ciclo de sincronización ---------- */
function syncSoon(ms = 2500) {
  if (!sync.cfg) return;
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => syncNow(), ms);
}
const SYNC_MSG = {
  offline: 'Sin conexión. Se sincronizará sola cuando vuelva internet.',
  auth: 'Tu llave de GitHub ha caducado o la has borrado. Desvincula y vuelve a vincular con una llave nueva.',
  scope: 'Esa llave no tiene permiso de "gist". Crea otra marcando la casilla "gist".',
  notfound: 'No encuentro tus datos en GitHub (¿se borró el Gist?). Desvincula y vuelve a activar.',
  key: 'El código de vinculación no coincide con los datos guardados. Vuelve a copiarlo del otro dispositivo.',
  server: 'GitHub no responde ahora mismo. Lo intentaré luego.',
  nocrypto: 'Para sincronizar, abre Hucha desde su dirección https:// (no desde un archivo).',
};
async function syncNow() {
  if (!sync.cfg) return false;
  if (sync.busy) { sync.again = true; return false; }
  clearTimeout(sync.timer);
  sync.busy = true; sync.error = ''; refreshSyncUI();
  let ok = false;
  try {
    if (!window.crypto?.subtle) throw syncErr('nocrypto');
    const cfg = sync.cfg;
    const snap = clone(state);
    const remote = await readRemote(cfg);
    const merged = remote ? mergeStates(readJSON(SYNC_BASE_KEY), snap, remote) : snap;
    if (!remote || !same(merged, remote)) await writeRemote(cfg, merged);
    if (sync.cfg !== cfg) return false; // se desvinculó mientras tanto
    writeJSON(SYNC_BASE_KEY, merged);
    // Aplicar lo que llega sin pisar lo que hayas tocado mientras tanto
    const cur = clone(state);
    const next = same(cur, snap) ? merged : mergeStates(snap, cur, merged);
    if (!same(next, cur)) {
      state = next; persist(); applyTheme();
      render();
    }
    if (!same(next, merged)) sync.again = true;
    sync.last = Date.now(); ok = true;
    await pingRemote(cfg).catch(() => {});
  } catch (e) {
    sync.error = e.code || 'server';
    if (sync.error === 'offline' || sync.error === 'server') syncSoon(60000);
  } finally {
    sync.busy = false; refreshSyncUI();
    if (sync.again) { sync.again = false; syncSoon(500); }
  }
  return ok;
}
function refreshSyncUI() {
  if (sheetKind === 'settings') setSheet(settingsHTML());
  const st = $('#syncState'); if (st) st.innerHTML = syncStateText();
}
function syncStateText() {
  if (sync.busy) return `${ic('repetir')} Sincronizando…`;
  if (sync.error) return `${ic('info')} ${esc(SYNC_MSG[sync.error] || SYNC_MSG.server)}`;
  if (sync.last) return `${ic('ok')} Sincronizado ${Date.now() - sync.last < 60000 ? 'ahora mismo' : 'a las ' + new Date(sync.last).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  return `${ic('ok')} Activada`;
}

/* ---------- Activar / vincular / desvincular ---------- */
const syncCode = cfg => 'HUCHA-' + btoa(JSON.stringify(cfg)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function parseSyncCode(s) {
  try {
    const b = String(s).replace(/\s+/g, '').replace(/^HUCHA-/i, '').replace(/-/g, '+').replace(/_/g, '/');
    const c = JSON.parse(atob(b));
    return c && c.t && c.g && c.k ? { t: c.t, g: c.g, k: c.k } : null;
  } catch (e) { return null; }
}
function syncSettingsBlock() {
  if (!sync.cfg) return `
    <div class="section-title">Sincronizar móvil y ordenador</div>
    <p class="muted small">Gratis, usando tu cuenta de GitHub. Los datos viajan <b>cifrados</b>: ni GitHub puede leerlos.</p>
    <div class="btn-row">
      <button class="btn primary" data-action="syncSetup">${ic('nube')} Activar (primera vez)</button>
      <button class="btn ghost" data-action="syncJoin">${ic('enlace')} Tengo un código</button>
    </div>`;
  return `
    <div class="section-title">Sincronizar móvil y ordenador</div>
    <p class="small" id="syncState">${syncStateText()}</p>
    <div class="btn-row">
      <button class="btn ghost" data-action="syncNowBtn">${ic('repetir')} Sincronizar ahora</button>
      <button class="btn ghost" data-action="syncCopy">${ic('portapapeles')} Copiar código</button>
    </div>
    <p class="muted small">Para añadir otro dispositivo: copia el código, pásatelo (AirDrop, Notas, o copiar en el Mac y pegar en el iPhone) y en el otro dispositivo toca <b>Ajustes → Tengo un código</b>. Guárdalo como una contraseña: quien lo tenga puede ver tus gastos.</p>
    <button class="btn link" data-action="syncUnlink">Desvincular este dispositivo</button>`;
}
function syncSetupHTML(found) {
  return `${sheetHead('Activar sincronización')}
    <ol class="steps">
      <li>Entra en GitHub (o crea una cuenta gratis) y abre <a href="${TOKEN_URL}" target="_blank" rel="noopener"><b>este enlace</b></a>.</li>
      <li>Ya viene marcada la casilla <b>gist</b>. En <b>Expiration</b> elige <b>No expiration</b>.</li>
      <li>Baja del todo, toca <b>Generate token</b> y copia la llave (empieza por <code>ghp_</code>).</li>
      <li>Pégala aquí:</li>
    </ol>
    <label class="field"><span>Llave de GitHub</span><input id="syncToken" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ghp_…"></label>
    ${found ? `<p class="small">${ic('info')} Ya tienes una Hucha sincronizada en esta cuenta. Si es tuya, usa mejor <b>Tengo un código</b> con el código del otro dispositivo, o perderías la conexión entre ellos.</p>
      <div class="btn-row"><button class="btn primary" data-action="syncJoin">${ic('enlace')} Tengo un código</button><button class="btn ghost" data-action="syncCreateAnyway">Crear otra nueva</button></div>`
    : '<button class="btn primary w100" data-action="syncCreate">Activar</button>'}
    <p class="muted small">La llave solo da permiso para guardar "gists" (notas), nada más de tu cuenta. Se queda guardada en este dispositivo.</p>`;
}
function syncJoinHTML() {
  return `${sheetHead('Vincular con otro dispositivo')}
    <p class="muted">En el dispositivo donde ya usas Hucha: <b>Ajustes → Sincronizar → Copiar código</b>. Pégalo aquí:</p>
    <label class="field"><span>Código de vinculación</span><textarea id="syncCodeIn" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="HUCHA-…"></textarea></label>
    <button class="btn primary w100" data-action="syncJoinGo">Vincular</button>
    <p class="muted small">Si este dispositivo ya tenía gastos, se juntan con los del otro (no se pierde nada).</p>`;
}
async function syncCreate(force) {
  const input = $('#syncToken'), btn = $('[data-action="syncCreate"],[data-action="syncCreateAnyway"]');
  const token = (input?.value || syncCreate.token || '').trim();
  if (!token) { toast('Pega primero la llave de GitHub'); return; }
  if (!window.crypto?.subtle) { toast(SYNC_MSG.nocrypto); return; }
  syncCreate.token = token;
  if (btn) { btn.disabled = true; btn.textContent = 'Conectando…'; }
  try {
    if (!force) {
      const list = await gh('/gists?per_page=100', token);
      if (list.some(g => g.files && g.files[GIST_FILE])) { setSheet(syncSetupHTML(true)); $('#syncToken').value = token; return; }
    }
    const k = bytesToB64(crypto.getRandomValues(new Uint8Array(32)));
    const g = await gh('/gists', token, { method: 'POST', body: JSON.stringify({ description: 'Hucha · datos cifrados (no borrar)', public: false, files: { [GIST_FILE]: { content: await encryptState(state, k) } } }) });
    sync.cfg = { t: token, g: g.id, k };
    writeJSON(SYNC_KEY, sync.cfg); writeJSON(SYNC_BASE_KEY, clone(state));
    syncCreate.token = '';
    sync.last = Date.now(); sync.error = '';
    openSheet(settingsHTML(), 'settings');
    toast('Sincronización activada. Ahora copia el código para el otro dispositivo');
  } catch (e) {
    toast(e.code === 'auth' ? 'Esa llave no es válida. Cópiala otra vez' : SYNC_MSG[e.code] || SYNC_MSG.server);
    if (btn) { btn.disabled = false; btn.textContent = force ? 'Crear otra nueva' : 'Activar'; }
  }
}
async function syncJoinGo() {
  const cfg = parseSyncCode($('#syncCodeIn').value);
  if (!cfg) { toast('Ese código no parece de Hucha. Cópialo entero'); return; }
  if (!window.crypto?.subtle) { toast(SYNC_MSG.nocrypto); return; }
  const btn = $('[data-action="syncJoinGo"]'); btn.disabled = true; btn.textContent = 'Vinculando…';
  try {
    await readRemote(cfg); // comprueba llave, Gist y clave antes de guardar nada
    sync.cfg = cfg; writeJSON(SYNC_KEY, cfg);
    writeJSON(SYNC_BASE_KEY, null); // primera vez: se juntan los datos de los dos lados
    const ok = await syncNow();
    if (!ok) throw syncErr(sync.error || 'server');
    if (!state.settings.startedOn && state.settings.onboarded) state.settings.startedOn = todayISO();
    applyRecurring(); save();
    closeSheet(); render(); confetti();
    if (!state.settings.onboarded) { ob = { step: 0 }; openSheet(obHTML(), 'onboard'); }
    toast(`¡Vinculado! ${state.expenses.length} gastos sincronizados`);
  } catch (e) {
    if (e.code !== 'offline' && e.code !== 'server') { sync.cfg = null; writeJSON(SYNC_KEY, null); }
    toast(SYNC_MSG[e.code] || SYNC_MSG.server);
    btn.disabled = false; btn.textContent = 'Vincular';
  }
}
function closeSyncSheet() {
  if (!state.settings.onboarded) { ob = { step: 0 }; openSheet(obHTML(), 'onboard'); }
  else openSheet(settingsHTML(), 'settings');
}

/* =====================================================================
   Avisos (notificaciones) si llevas días sin apuntar
   Hucha no puede despertarse sola. Cada dispositivo deja en el Gist un
   fichero mínimo SIN cifrar «avisos-<id>.json» con solo el último día en que
   apuntaste algo, tu próximo día de cobro y los días en que un antojo ya ha
   esperado (solo las fechas) y, si activó los avisos, su «dirección» de
   notificaciones. Un proceso diario de GitHub (.github/workflows/avisos.yml en
   el repo de la web) lo lee y avisa a los PUSH_DAYS días, el día de cobro y al
   cumplirse la espera de un antojo. Ni importes ni comercios ni nombres: el de
   la meta y el del antojo se quedan en el móvil y los pone sw.js al llegar el aviso.
   ===================================================================== */
const VAPID_PUBLIC = 'BDfP15wg7sSJj8rS-sPi1Wzx1K2-uInuOfFy5280Wg2foFP4xhfrcKEaV-g4qF5ABRU79cLn3jTY5SheBvAWjs4';
const PUSH_DAYS = [3, 7];               // días sin apuntar en los que avisa (luego, silencio)
const DEV_KEY = 'hucha.dev';            // id de este dispositivo (solo local)
const PUSH_KEY = 'hucha.push';          // suscripción de este dispositivo (solo local)
const PING_KEY = 'hucha.pingSent';      // lo último que se subió, para no repetir
const PING_PREFIX = 'avisos-';
const LOCAL_CACHE = 'hucha-local';      // nota para sw.js (no puede leer localStorage)
const AVISO_UTC = [19, 7];              // hora del proceso diario: la misma que el cron de avisos.yml
/** Día en que toca avisar de un antojo: el del primer proceso diario tras cumplirse la espera (con las 6 h que resta enviar.mjs). */
function wishDay(w) {
  const r = wishReadyAt(w), d = new Date(r);
  let run = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), ...AVISO_UTC);
  if (run < r) run += 864e5;
  return toISO(new Date(run - 6 * 3600e3));
}
/** Antojos en espera por día de aviso: { 'AAAA-MM-DD': [nombres] }, de hoy en adelante. */
function wishDays() {
  const out = {}, t = todayISO();
  for (const w of state.wishlist) {
    if (w.status !== 'waiting') continue;
    const d = wishDay(w);
    if (isDay(d) && d >= t) (out[d] = out[d] || []).push(w.name);
  }
  return out;
}
/** ¿Hay algún dispositivo tuyo que vaya a recibir avisos? */
const avisosOn = () => !!sync.cfg && (!!readJSON(PUSH_KEY) || othersWantPings());
/** Deja en el propio móvil los nombres (meta y antojos), para que los avisos los digan. */
async function noteForSW() {
  const g = payGoal();
  try { await (await caches.open(LOCAL_CACHE)).put('./aviso-local.json', new Response(JSON.stringify({ meta: g ? `${g.emoji} ${g.name}` : '', antojos: wishDays() }))); } catch (e) { /* sin caché: el aviso sale sin nombre */ }
}

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function deviceId() {
  let d = null;
  try { d = localStorage.getItem(DEV_KEY); if (!d) { d = uid(); localStorage.setItem(DEV_KEY, d); } } catch (e) { d = d || 'x'; }
  return d;
}
/** Último día en que apuntaste algo (gasto a mano, captura, IA o «hoy no he gastado»). */
function lastActiveDay() {
  const t = todayISO();
  let last = '';
  for (const d of state.noSpend) if (d <= t && d > last) last = d;
  for (const e of state.expenses) {
    if (!HABIT_SOURCES.includes(e.source)) continue;
    let d = e.ts ? toISO(new Date(e.ts)) : e.date;
    if (e.date > d && e.date <= t) d = e.date;
    if (d <= t && d > last) last = d;
  }
  return last || null;
}
/** ¿Algún OTRO dispositivo tiene los avisos encendidos? Entonces este también informa de cuándo apuntas. */
function othersWantPings() {
  const mine = PING_PREFIX + deviceId() + '.json';
  return Object.entries(sync.files || {}).some(([n, f]) => {
    if (!n.startsWith(PING_PREFIX) || n === mine) return false;
    try { return !!JSON.parse(f.content).sub; } catch (e) { return false; }
  });
}
async function pingRemote(cfg) {
  const name = PING_PREFIX + deviceId() + '.json';
  const sub = readJSON(PUSH_KEY);
  const exists = !!(sync.files && sync.files[name]);
  let content = null, antojos = Object.keys(wishDays()).sort().slice(0, 20);
  if (sub) await noteForSW();
  if (sub || othersWantPings()) {
    content = JSON.stringify({ v: 1, last: lastActiveDay(), ...(payWanted() ? { cobro: nextPayday() } : {}), ...(antojos.length ? { antojos } : {}), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid', sub });
  }
  const sent = localStorage.getItem(PING_KEY);
  if (content === null ? !exists : (exists && sent === content)) return;
  await gh(`/gists/${cfg.g}`, cfg.t, { method: 'PATCH', body: JSON.stringify({ files: { [name]: content === null ? null : { content: JSON.stringify({ ...JSON.parse(content), t: Date.now() }) } } }) });   // t: cuál es la nota más reciente, si hay varios dispositivos
  try { if (content === null) localStorage.removeItem(PING_KEY); else localStorage.setItem(PING_KEY, content); } catch (e) { /* sin espacio */ }
  if (sync.files) { if (content === null) delete sync.files[name]; else sync.files[name] = { content }; }
}

function pushSettingsBlock() {
  const on = !!readJSON(PUSH_KEY);
  const days = PUSH_DAYS[0];
  let body;
  if (!pushSupported()) {
    body = isIOS() && !isStandalone()
      ? '<p class="muted small">Para recibir avisos, abre Hucha desde su icono en la pantalla de inicio (no desde Safari).</p>'
      : '<p class="muted small">Este navegador no permite avisos.</p>';
  } else if (!sync.cfg) {
    body = `<p class="muted small">Los avisos necesitan la sincronización activada (justo arriba): es lo que permite avisarte aunque no abras la app.</p>`;
  } else if (!on && Notification.permission === 'denied') {
    body = '<p class="muted small">Tienes los avisos bloqueados. Actívalos en <b>Ajustes del iPhone → Notificaciones → Hucha</b> y vuelve aquí.</p>';
  } else {
    body = `<button class="toggle-row" data-action="pushToggle" role="switch" aria-checked="${on}"><span class="grow"><b>Avísame si se me olvida</b><br><span class="muted small">Si llevas ${days} días sin apuntar, un aviso. Si sigues sin apuntar, otro a los ${PUSH_DAYS[1]} días. Y luego, silencio. También el día que cobras y cuando un antojo ya ha esperado.</span></span><span class="switch ${on ? 'on' : ''}"></span></button>`;
  }
  return `<div class="section-title">Avisos</div>${body}`;
}
function urlB64ToBytes(s) {
  const b = (s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b), c => c.charCodeAt(0));
}
async function pushToggle() {
  const btn = $('[data-action="pushToggle"]');
  if (btn) btn.disabled = true;
  try {
    if (readJSON(PUSH_KEY)) {
      const reg = await navigator.serviceWorker.ready;
      const s = await reg.pushManager.getSubscription();
      if (s) await s.unsubscribe().catch(() => {});
      writeJSON(PUSH_KEY, null);
      await pingRemote(sync.cfg).catch(() => {});
      toast('Avisos apagados', { icon: 'silencio' });
    } else {
      const perm = await Notification.requestPermission();   // primero: iOS exige que venga directo del toque
      if (perm !== 'granted') { toast('Sin permiso no puedo avisarte. Puedes darlo en Ajustes del iPhone'); return; }
      const reg = await navigator.serviceWorker.ready;
      const s = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(VAPID_PUBLIC) });
      const j = s.toJSON();
      writeJSON(PUSH_KEY, { endpoint: j.endpoint, keys: j.keys });
      try { await pingRemote(sync.cfg); toast(`Listo. Si un día se te olvida, te aviso a los ${PUSH_DAYS[0]} días`, { icon: 'campana' }); }
      catch (e) { toast('Activado. Se guardará en cuanto haya conexión'); syncSoon(5000); }
    }
  } catch (e) {
    toast('No he podido activar los avisos en este dispositivo');
  } finally {
    if (sheetKind === 'settings') setSheet(settingsHTML());
  }
}

/* =====================================================================
   Asistente con IA (Claude Haiku): capturas + explicación → gastos.
   La llave se guarda SOLO en este dispositivo y solo se envía a Anthropic.
   ===================================================================== */
const AI_STORE = 'hucha.ai';                 // { key, usd } (no se sincroniza)
const AI_MODEL = 'claude-haiku-5-5';
const AI_SDK_URL = libURL('anthropic-sdk-1.3.0.min.js');
const AI_CONSOLE = 'https://platform.claude.com';
const AI_PRICE = { in: 0.10, out: 0.50 };    // $ por millón de tokens (Haiku 5.5, peticiones ≤ 100K)
const AI_MAX_IMGS = 6;
const aiCfg = readJSON(AI_STORE) || {};
let ai = null;                               // conversación abierta
let aiSdkPromise = null;

const AI_CAT_HINTS = {
  super: 'Mercadona, Spar, Suma, Lidl, fruterías, panaderías',
  casa: 'alquiler, luz, agua, internet, móvil, cosas para la casa',
  transporte: 'gasolina, guagua/bus, taxi, parking, Uber',
  salud: 'farmacia, médico, dentista, óptica, fisio, peluquería, barbería, estética',
  comer: 'restaurantes, bares, cenas fuera',
  delivery: 'Glovo, Just Eat, Uber Eats',
  cafe: 'cafeterías, snacks, heladerías',
  ocio: 'cine, conciertos, planes, fiesta, deporte (pádel, surf, buceo), juegos, libros',
  compras: 'ropa, Amazon, bazares, tecnología, regalos',
  subs: 'suscripciones mensuales, gimnasio, cursos online pagados a plazos',
  viajes: 'vuelos, hoteles, Airbnb',
  otros: 'lo que no encaje (copias, trámites, comisiones…)',
};
const AI_SYSTEM = `Eres el asistente de Hucha, una app de control de gastos pensada para personas con TDAH. El usuario te manda capturas (app del banco, tickets, notificaciones) y/o te explica sus gastos con palabras, a menudo dictadas (puede haber errores de dictado).

Tu trabajo: sacar la lista de GASTOS para apuntarlos.
- Solo gastos (dinero que sale). Deja fuera ingresos, abonos, transferencias recibidas, nóminas y devoluciones, y dilo en el mensaje en pocas palabras.
- importe: positivo, en euros (62.03).
- fecha: AAAA-MM-DD. Las apps del banco ponen "Hoy", "Lunes 16" o "Viernes 13" sin año: deduce el mes y el año con la fecha de hoy y las cabeceras (p. ej. "Noviembre"). Nunca pongas fechas futuras.
- Si las capturas se solapan, no repitas un movimiento (misma fecha, importe y comercio = uno solo).
- concepto: corto y claro. Quita "Compra Tarj.", números de tarjeta (5402..2010) y la ciudad. Ej.: "Mercadona", "Peluquería Figueroa y Guerra", "Bizum a Josep (cena)".
- categoria: una de la lista. Lo que diga el usuario manda sobre lo que tú supongas. Si el usuario ya clasificó un comercio antes (te lo paso en su primer mensaje), usa esa categoría.
- subcategoria: solo para ocio, el id del tipo de ocio (te paso la lista en el primer mensaje); si no está claro o no es ocio, "".
- Evita "otros": úsalo solo si de verdad no encaja nada y, si el comercio no te suena, pregunta.
- Pregunta SOLO lo que no puedas deducir y cambie la categoría o el importe: típico en Bizums enviados, pagos financiados o a plazos (Sequra, Aplazame, Klarna…), comercios que no reconoces o importes ilegibles. Máximo 3 preguntas a la vez, cada una con 2–4 opciones muy cortas (nombres de categoría, "No es un gasto"…). Mientras, incluye ese gasto con tu mejor suposición.
- Si el usuario dice que algo no es un gasto, quítalo de la lista.
- Devuelve SIEMPRE la lista completa y actualizada de toda la conversación, no solo lo nuevo.
- mensaje: 1–2 frases en español de España, tono cercano, sin sermones ni markdown.

Categorías (id: nombre — ejemplos):
${CATS.map(c => `${c.id}: ${c.name} — ${AI_CAT_HINTS[c.id] || ''}`).join('\n')}`;

const AI_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['mensaje', 'gastos', 'preguntas'],
  properties: {
    mensaje: { type: 'string' },
    gastos: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['fecha', 'importe', 'concepto', 'categoria', 'subcategoria'],
      properties: { fecha: { type: 'string' }, importe: { type: 'number' }, concepto: { type: 'string' }, categoria: { type: 'string', enum: CATS.map(c => c.id) }, subcategoria: { type: 'string' } },
    } },
    preguntas: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['pregunta', 'opciones'],
      properties: { pregunta: { type: 'string' }, opciones: { type: 'array', items: { type: 'string' } } },
    } },
  },
};

function aiSdk() {
  if (!aiSdkPromise) aiSdkPromise = import(AI_SDK_URL).then(m => m.default).catch(e => { aiSdkPromise = null; throw e; });
  return aiSdkPromise;
}
async function aiClient(key = aiCfg.key) {
  const Anthropic = await aiSdk();
  return { Anthropic, client: new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2 }) };
}
function aiErrorText(err, Anthropic) {
  if (!Anthropic) return 'No he podido cargar el asistente. ¿Tienes conexión?';
  if (err instanceof Anthropic.AuthenticationError) return 'La llave no es válida. Revisa que la has copiado entera.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'Esa llave no tiene permiso. Crea una nueva en platform.claude.com.';
  if (err instanceof Anthropic.RateLimitError) return 'Demasiadas peticiones seguidas. Espera un minuto y vuelve a probar.';
  if (err instanceof Anthropic.BadRequestError) return 'Anthropic ha rechazado la petición. Si es una cuenta nueva, revisa que tengas saldo (Billing).';
  if (err instanceof Anthropic.APIConnectionError) return 'Sin conexión. Prueba otra vez cuando tengas internet.';
  if (err instanceof Anthropic.APIError) return 'Anthropic no responde ahora mismo. Prueba en un rato.';
  return 'Algo ha fallado. Prueba otra vez.';
}
function aiAddUsage(u) {
  if (!u) return;
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  aiCfg.usd = (aiCfg.usd || 0) + (inTok * AI_PRICE.in + (u.output_tokens || 0) * AI_PRICE.out) / 1e6;
  writeJSON(AI_STORE, aiCfg);
}
const aiSpentText = () => {
  const usd = aiCfg.usd || 0;
  return usd < 0.01 ? 'menos de 1 céntimo' : `≈ ${usd.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
};

/** Reduce la captura (lado largo ≤ 1568 px, JPEG) para que pese y cueste menos. */
async function shrinkImage(file, max = 1568) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.85);
    return { dataUrl, b64: dataUrl.split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}

function aiOpen() {
  if (!aiCfg.key) { openSheet(aiSetupHTML(), 'ai'); return; }
  if (!ai) ai = { msgs: [], log: [], pending: [], gastos: [], preguntas: [], answers: {}, draft: '', busy: false, error: '' };
  openSheet(aiHTML(), 'ai');
  aiScroll();
}
function aiRender() { if (sheetKind === 'ai' && ai) { setSheet(aiHTML()); aiScroll(); } }
function aiScroll() { const s = $('.sheet'); if (s) s.scrollTop = s.scrollHeight; }

function aiSetupHTML() {
  return `${sheetHead('Activar el asistente')}
    <p class="muted small">Le mandas capturas, le explicas qué es cada cosa y él te pregunta lo que no sepa. Usa Claude Haiku, de Anthropic: pagas tú directamente lo que gastes (céntimos al mes), sin suscripción.</p>
    <ol class="steps">
      <li>Entra en <a href="${AI_CONSOLE}" target="_blank" rel="noopener"><b>platform.claude.com</b></a> y crea una cuenta. Es distinta de la suscripción de Claude.</li>
      <li>En <a href="${AI_CONSOLE}/settings/billing" target="_blank" rel="noopener"><b>Billing</b></a>, añade tu tarjeta y compra un poco de saldo (con 5 $ tienes para muchísimo).</li>
      <li>En <a href="${AI_CONSOLE}/settings/keys" target="_blank" rel="noopener"><b>API keys</b></a>, toca <b>Create key</b>, llámala "Hucha" y copia la llave (empieza por <code>sk-ant-</code>).</li>
      <li>Pégala aquí:</li>
    </ol>
    <label class="field"><span>Llave de Anthropic</span><input id="aiKeyIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label>
    <button class="btn primary w100" data-action="aiSaveKey">Activar</button>
    <p class="muted small">${ic('candado')} La llave se guarda solo en este dispositivo (no se sincroniza) y solo se envía a Anthropic. Las capturas y lo que escribas también se envían a Anthropic para leerlas.</p>`;
}
async function aiSaveKey() {
  const key = ($('#aiKeyIn')?.value || '').trim();
  if (!/^sk-ant-/.test(key)) { toast('La llave empieza por sk-ant-'); return; }
  const btn = $('[data-action="aiSaveKey"]');
  btn.disabled = true; btn.textContent = 'Comprobando…';
  let Anthropic = null;
  try {
    const c = await aiClient(key);
    Anthropic = c.Anthropic;
    await c.client.models.retrieve(AI_MODEL);   // no gasta saldo: solo comprueba que la llave funciona
    aiCfg.key = key; writeJSON(AI_STORE, aiCfg);
    toast('Asistente activado', { icon: 'check' });
    aiOpen();
  } catch (err) {
    toast(aiErrorText(err, Anthropic));
    btn.disabled = false; btn.textContent = 'Activar';
  }
}

function aiHTML() {
  const a = ai;
  const bubbles = a.log.map(m => `<div class="ai-msg ${m.me ? 'me' : 'bot'}">${m.imgs?.length ? `<div class="ai-mini">${m.imgs.map(u => `<img src="${u}" alt="">`).join('')}</div>` : ''}${m.text ? `<div>${show(m.text).replace(/\n/g, '<br>')}</div>` : ''}</div>`).join('');
  const qs = !a.busy ? a.preguntas.map((q, i) => `<div class="ai-q"><p>${show(q.pregunta)}</p><div class="ai-opts">${q.opciones.map((o, j) => `<button class="chip ${a.answers[i] === o ? 'on' : ''}" data-action="aiOpt" data-q="${i}" data-o="${j}">${show(o)}</button>`).join('')}</div></div>`).join('') : '';
  const n = a.gastos.length;
  return `${sheetHead('Asistente')}
    <div class="ai-log" id="aiLog">
      ${a.log.length ? '' : `<div class="ai-msg bot">Mándame capturas del banco o de un ticket y, si quieres, explícame qué es cada cosa. Si algo no lo tengo claro, te pregunto.</div>`}
      ${bubbles}${qs}
      ${a.busy ? '<div class="ai-msg bot typing">Mirando…</div>' : ''}
      ${a.error ? `<div class="ai-msg bot err">${ic('info')} ${esc(a.error)}</div>` : ''}
    </div>
    ${n && !a.busy ? `<div class="ai-found"><span><b>${n} ${n === 1 ? 'gasto listo' : 'gastos listos'}</b><br><span class="muted small">${money(a.gastos.reduce((s, g) => s + g.importe, 0))} en total</span></span><button class="btn primary" data-action="aiReview">Revisar y guardar</button></div>` : ''}
    <div class="ai-compose">
      ${a.pending.length ? `<div class="ai-thumbs">${a.pending.map((p, i) => `<span><img src="${p.dataUrl}" alt="Captura ${i + 1}"><button data-action="aiDropImg" data-i="${i}" aria-label="Quitar captura">${ICON_X}</button></span>`).join('')}</div>` : ''}
      <textarea id="aiText" rows="2" placeholder="${a.preguntas.length ? 'Respóndele o explícale algo más…' : 'Escribe o dicta con el micrófono del teclado…'}">${esc(a.draft)}</textarea>
      <div class="btn-row">
        <button class="btn ghost" data-action="aiPick" ${a.busy ? 'disabled' : ''}>${ic('clip')} Capturas</button>
        <button class="btn primary" data-action="aiSend" ${a.busy ? 'disabled' : ''}>Enviar</button>
      </div>
      <p class="muted small ai-foot">Gastado con el asistente: ${aiSpentText()}${a.log.length ? ' · <button class="btn link" data-action="aiReset">Empezar de nuevo</button>' : ''}</p>
    </div>`;
}

async function aiAddFiles(files) {
  if (!ai) return;
  const room = AI_MAX_IMGS - ai.pending.length;
  if (files.length > room) toast(`Como mucho ${AI_MAX_IMGS} capturas a la vez`);
  for (const f of files.slice(0, Math.max(0, room))) {
    try { ai.pending.push(await shrinkImage(f)); } catch (e) { toast('No he podido abrir una imagen'); }
  }
  aiRender();
}

function aiTodayText() {
  const t = todayISO(), d = fromISO(t);
  const subs = subsOf('ocio').map(s => `${s.id} (${s.name})`).join(', ');
  // Lo que el usuario ya enseñó (últimos 60 comercios), para que la IA no tenga que adivinar
  const learned = Object.entries(state.merchantMap || {}).slice(-60)
    .map(([k, c]) => `${k} → ${c}${c === 'ocio' && state.merchantSub?.[k] ? '/' + state.merchantSub[k] : ''}`).join('; ');
  return `Hoy es ${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()} (${t}).
Tipos de ocio (subcategoria): ${subs}.${learned ? `\nComercios que ya he clasificado yo (primeras palabras → categoría/tipo): ${learned}.` : ''}`;
}

async function aiSend() {
  const a = ai;
  if (!a || a.busy) return;
  a.draft = $('#aiText')?.value ?? a.draft;
  const answered = a.preguntas.map((q, i) => (a.answers[i] ? `- ${q.pregunta} → ${a.answers[i]}` : '')).filter(Boolean);
  if (!a.pending.length && !a.draft.trim() && !answered.length) { toast('Añade una captura o escribe algo'); return; }

  let text = a.msgs.length ? '' : aiTodayText() + '\n';
  if (answered.length) text += 'Respuestas:\n' + answered.join('\n') + '\n';
  if (a.draft.trim()) text += a.draft.trim();
  if (!a.draft.trim() && !answered.length) text += 'Saca los gastos de estas capturas.';
  const content = [
    ...a.pending.map(p => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.b64 } })),
    { type: 'text', text: text.trim() },
  ];
  const shown = { me: true, imgs: a.pending.map(p => p.dataUrl), text: [answered.map(l => l.replace(/^- .*? → /, '')).join(', '), a.draft.trim()].filter(Boolean).join('\n') };
  const sent = { pending: a.pending, draft: a.draft, answers: a.answers };
  a.log.push(shown);
  a.pending = []; a.draft = ''; a.answers = {}; a.busy = true; a.error = '';
  aiRender();

  let Anthropic = null;
  try {
    const c = await aiClient();
    Anthropic = c.Anthropic;
    const msgs = [...a.msgs, { role: 'user', content }];
    const res = await c.client.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      system: AI_SYSTEM,
      messages: msgs,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: AI_SCHEMA } },
    });
    aiAddUsage(res.usage);
    if (res.stop_reason === 'refusal') throw Object.assign(new Error('refusal'), { hucha: 'Esto no lo puedo procesar. Prueba con otra captura o escríbemelo.' });
    if (res.stop_reason === 'max_tokens') throw Object.assign(new Error('max_tokens'), { hucha: 'Eran demasiadas cosas de golpe. Prueba con menos capturas.' });
    const block = res.content.find(b => b.type === 'text');
    const out = JSON.parse(block?.text || '');
    a.msgs = [...msgs, { role: 'assistant', content: res.content }];
    a.gastos = (out.gastos || []).filter(g => isFinite(g.importe) && Math.abs(g.importe) > 0).map(g => ({ ...g, importe: Math.round(Math.abs(g.importe) * 100) / 100 }));
    a.preguntas = (out.preguntas || []).filter(q => q.pregunta && q.opciones?.length).slice(0, 3);
    a.log.push({ me: false, text: out.mensaje || (a.gastos.length ? 'Listo.' : 'No he encontrado gastos.') });
  } catch (err) {
    a.log.pop();
    Object.assign(a, sent);
    a.error = err.hucha || (err instanceof SyntaxError ? 'No he entendido la respuesta. Prueba otra vez.' : aiErrorText(err, Anthropic));
    if (Anthropic && err instanceof Anthropic.AuthenticationError) { delete aiCfg.key; writeJSON(AI_STORE, aiCfg); }
  }
  a.busy = false;
  if (ai === a) aiRender();
}

function aiOpt(el) {
  const a = ai, q = Number(el.dataset.q), o = a.preguntas[q]?.opciones[Number(el.dataset.o)];
  if (o == null || a.busy) return;
  a.draft = $('#aiText')?.value ?? a.draft;
  if (a.answers[q] === o) delete a.answers[q]; else a.answers[q] = o;
  // Respondidas todas y sin nada escrito → se envía sola (un toque menos)
  if (a.preguntas.every((_, i) => a.answers[i]) && !a.draft.trim() && !a.pending.length) aiSend();
  else aiRender();
}

function aiReview() {
  const t = todayISO();
  const existing = new Set(state.expenses.map(e => e.date + '|' + e.amount.toFixed(2)));
  const items = ai.gastos.map(g => {
    const iso = parseDateStrict(g.fecha);
    const date = iso && iso <= t ? iso : t;
    const dup = existing.has(date + '|' + g.importe.toFixed(2));
    // Lo que el usuario enseñó manda sobre lo que diga la IA
    const note = g.concepto || '';
    const cat = learnedCat(note) || (CAT[g.categoria] ? g.categoria : null) || autoCat(note) || 'otros';
    const k = learnedKey(note), taught = k && state.merchantMap[k] === 'ocio' ? state.merchantSub?.[k] : '';
    const sub = cat !== 'ocio' ? '' : (taught || (subOf('ocio', g.subcategoria) ? g.subcategoria : '') || guessSub(note));
    return { amount: g.importe, note, date, cat, sub, dup, checked: !dup };
  });
  openReview(items, 'ia');
}

/* =====================================================================
   Eventos (delegados)
   ===================================================================== */
const actions = {
  openAdd: () => openAdd(),
  openAddBlank: () => { closeSheet(); openAdd(); },
  overlay: () => { if (sheetKind === 'sync') closeSyncSheet(); else if (sheetKind !== 'onboard') closeSheet(); },
  closeSheet: () => (sheetKind === 'sync' ? closeSyncSheet() : closeSheet()),
  // Sincronización
  syncSetup: () => openSheet(syncSetupHTML(false), 'sync'),
  syncCreate: () => syncCreate(false),
  syncCreateAnyway: () => syncCreate(true),
  syncJoin: () => openSheet(syncJoinHTML(), 'sync'),
  syncJoinGo: () => syncJoinGo(),
  syncNowBtn: () => syncNow(),
  pushToggle: () => pushToggle(),
  syncCopy: async () => {
    const code = syncCode(sync.cfg);
    try { await navigator.clipboard.writeText(code); toast('Código copiado. Pégalo en el otro dispositivo'); }
    catch (e) { prompt('Copia este código:', code); }
  },
  syncUnlink: () => {
    if (!confirm('¿Desvincular este dispositivo? Tus datos se quedan aquí y en la nube, pero dejarán de sincronizarse.')) return;
    sync.cfg = null; sync.last = 0; sync.error = ''; clearTimeout(sync.timer);
    writeJSON(SYNC_KEY, null); writeJSON(SYNC_BASE_KEY, null);
    setSheet(settingsHTML()); toast('Desvinculado');
  },
  key: el => keyPress(el.dataset.k),
  pickCat: el => (add?.editId ? editSelect(el.dataset.cat) : pickCat(el.dataset.cat)),
  saveEdit: () => saveEdit(),
  editSub: el => { add.sub = el.dataset.sub; editSelect('ocio'); },
  editNewSub: () => { const id = newSub(); if (id) { add.sub = id; editSelect('ocio'); } },
  pickSub: el => pickCat('ocio', el.dataset.sub),
  subBack: () => { setSheet(addHTML()); updateAmt(); updateSuggest(); },
  newSub: () => { const id = newSub(); if (id) pickCat('ocio', id); },
  toggleExtra: el => { add.extra = !add.extra; el.classList.toggle('on', add.extra); el.classList.remove('nudge'); el.setAttribute('aria-pressed', add.extra); if (add.extra && add.fixed) { setFixedChip(false); add.fixedTouched = true; } updateAfter(); },
  toggleFixed: () => { setFixedChip(!add.fixed); add.fixedTouched = true; if (add.fixed && add.extra) { add.extra = false; const b = $('.extra-chip:not(.fixed-chip)'); if (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', false); } } updateAfter(); },
  setDate: el => { add.date = el.dataset.d; add.note = $('#note').value; setSheet(addHTML()); updateAmt(); updateSuggest(); },
  editExpense: el => {
    const e = state.expenses.find(x => x.id === el.dataset.id);
    if (e) openAdd({ amount: e.amount, cat: catOf(e.cat).id, note: e.note, date: e.date, editId: e.id, source: e.source, sub: e.sub, extra: e.extra, fixed: isFixed(e) });
  },
  deleteExpense: () => deleteExpense(),
  capture: () => $('#fileImg').click(),
  pasteText: () => pasteText(),
  pasteGo: () => { const r = textToItems($('#pasteArea').value); handleParsed(r, 'paste'); },
  rvAll: el => { review.items.forEach(i => { i.checked = el.dataset.v === '1'; }); setSheet(reviewHTML()); },
  rvSave: () => reviewSave(),
  sub: el => { ui.sub = el.dataset.v; render(); window.scrollTo({ top: 0 }); },
  // Revisión semanal
  weekOpen: () => weekOpen(),
  weekNext: () => { wkr.step++; setSheet(weekHTML()); },
  weekBack: () => { wkr.step--; setSheet(weekHTML()); },
  weekPick: el => { wkr.pick = el.dataset.i === 'none' ? 'none' : Number(el.dataset.i); setSheet(weekHTML()); },
  weekDone: () => weekDone(),
  // Asistente con IA
  aiOpen: () => aiOpen(),
  aiSaveKey: () => aiSaveKey(),
  aiSend: () => aiSend(),
  aiOpt: el => aiOpt(el),
  aiPick: () => { if (ai) ai.draft = $('#aiText')?.value ?? ai.draft; $('#fileAi').click(); },
  aiDropImg: el => { ai.draft = $('#aiText')?.value ?? ai.draft; ai.pending.splice(Number(el.dataset.i), 1); aiRender(); },
  aiReview: () => aiReview(),
  aiReset: () => { ai = null; aiOpen(); },
  aiForget: () => {
    if (!confirm('¿Quitar la llave del asistente de este dispositivo? Para volver a usarlo tendrás que pegarla otra vez.')) return;
    delete aiCfg.key; writeJSON(AI_STORE, aiCfg); ai = null;
    setSheet(settingsHTML()); toast('Llave quitada');
  },
  noSpendToday: () => {
    const t = todayISO();
    if (!state.noSpend.includes(t)) state.noSpend.push(t);
    save(); render(); confetti();
    toast('¡Día sin gastos! Eso también cuenta para la racha', { icon: 'hoja', undo: () => { state.noSpend = state.noSpend.filter(d => d !== t); } });
    checkBadges();
  },
  dismiss: el => { state.dismissed[el.dataset.k] = true; save(); render(); },
  month: el => { ui.monthOffset = Math.min(0, ui.monthOffset + Number(el.dataset.d)); ui.cat = null; ui.day = null; ui.fv = null; render(); },
  fvOpen: el => { ui.fv = ui.fv === el.dataset.k ? null : el.dataset.k; render(); },
  pickDay: el => {
    ui.day = ui.day === el.dataset.d ? null : el.dataset.d;
    render();
    if (ui.day) $('#movs')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  },
  filterCat: el => { ui.cat = ui.cat === el.dataset.cat ? null : el.dataset.cat; render(); },
  openSettings: () => openSheet(settingsHTML(), 'settings'),
  addRecurring: () => addRecurring(),
  delRecurring: el => {
    const r = state.recurring.find(x => x.id === el.dataset.id);
    state.recurring = state.recurring.filter(x => x !== r);
    save(); setSheet(settingsHTML()); render();
    toast(`${r.name} ya no se apuntará solo`, { undo: () => { state.recurring.push(r); if (sheetKind === 'settings') setSheet(settingsHTML()); } });
  },
  importBank: () => $('#fileBank').click(),
  exportBackup: () => exportBackup(),
  importBackup: () => $('#fileJson').click(),
  exportCSV: () => exportCSV(),
  theme: el => { state.settings.theme = el.dataset.v; save(); applyTheme(); setSheet(settingsHTML()); },
  calmToggle: () => { state.settings.calm = !state.settings.calm; save(); applyTheme(); setSheet(settingsHTML()); },
  wipe: () => {
    if (!confirm('¿Borrar TODOS tus datos de este dispositivo? No se puede deshacer (salvo que tengas una copia).')) return;
    if (!confirm('¿Seguro del todo?')) return;
    sync.cfg = null; clearTimeout(sync.timer); writeJSON(SYNC_KEY, null); writeJSON(SYNC_BASE_KEY, null); // la copia en la nube no se toca
    delete aiCfg.key; delete aiCfg.usd; writeJSON(AI_STORE, null); ai = null;
    if (window.caches) caches.delete(LOCAL_CACHE).catch(() => {});
    state = DEFAULT(); save(); closeSheet(); applyTheme(); render();
    ob = { step: 0 }; openSheet(obHTML(), 'onboard');
  },
  // Metas
  newGoal: () => { goalDraft = { name: '', emoji: '🛟', target: 0, saved: 0 }; openSheet(goalSheetHTML(), 'goal'); },
  goalMenu: el => { const g = state.goals.find(x => x.id === el.dataset.id); goalDraft = { ...g }; openSheet(goalSheetHTML(), 'goal'); },
  goalEmoji: el => { goalDraft.name = $('#gName').value; goalDraft.target = parseAmount($('#gTarget').value) || 0; if ($('#gSaved')) goalDraft.saved = parseAmount($('#gSaved').value) || 0; goalDraft.emoji = el.dataset.v; setSheet(goalSheetHTML()); },
  goalSave: () => {
    const name = $('#gName').value.trim(), target = parseAmount($('#gTarget').value);
    if (!name || !(target > 0)) { toast('Pon un nombre y una cantidad'); return; }
    if (goalDraft.id) {
      const g = state.goals.find(x => x.id === goalDraft.id);
      Object.assign(g, { name, target, emoji: goalDraft.emoji, saved: Math.max(0, parseAmount($('#gSaved').value) || 0) });
    } else state.goals.push({ id: uid(), name, target, emoji: goalDraft.emoji, saved: 0, created: todayISO() });
    save(); closeSheet(); render(); checkBadges();
  },
  goalDelete: () => {
    const g = state.goals.find(x => x.id === goalDraft.id);
    state.goals = state.goals.filter(x => x !== g);
    save(); closeSheet(); render();
    toast('Meta borrada', { undo: () => state.goals.push(g) });
  },
  goalAdd: el => goalAdd(state.goals.find(x => x.id === el.dataset.id), Number(el.dataset.n)),
  goalOther: el => {
    const g = state.goals.find(x => x.id === el.dataset.id);
    askNumber(show(`Añadir a ${g.name}`), n => goalAdd(g, n));
  },
  askOk: () => { const n = parseAmount($('#askNum').value); if (!(n > 0)) { toast('Escribe una cantidad'); return; } closeSheet(); askNumber.cb(n); },
  // Día de cobro
  payPick: el => { ui.payGoal = el.dataset.id; render(); },
  payDone: () => payDone(state.settings.saveGoal),
  payOther: () => askNumber('¿Cuánto has pasado?', n => payDone(n)),
  paySkip: () => {
    const key = payPending();
    if (!key) return;
    state.paydays[key] = { skip: true };
    save(); render();
    toast('Vale, este mes no', { undo: () => { delete state.paydays[key]; } });
  },
  // Lista de espera
  newWish: () => { wishWait = 48; openSheet(wishSheetHTML(), 'wish'); },
  wishWait: el => { const n = $('#wName').value, p = $('#wPrice').value; wishWait = Number(el.dataset.v); setSheet(wishSheetHTML()); $('#wName').value = n; $('#wPrice').value = p; },
  wishSave: () => {
    const name = $('#wName').value.trim(), price = parseAmount($('#wPrice').value);
    if (!name || !(price > 0)) { toast('Pon qué es y cuánto cuesta'); return; }
    state.wishlist.push({ id: uid(), name, price, created: Date.now(), waitH: wishWait, status: 'waiting' });
    save(); closeSheet(); render();
    toast('En espera. Tu yo del futuro decidirá', { icon: 'arena' });
  },
  wishResist: el => {
    const w = state.wishlist.find(x => x.id === el.dataset.id);
    if (!w || w.status !== 'waiting') return;
    const { id, price } = w, total = v => { state.resistedTotal = Math.max(0, Math.round((state.resistedTotal + v) * 100) / 100); };
    w.status = 'resisted'; w.decided = Date.now();
    if (openGoals().length) w.offer = true;   // tarjeta para pasar el dinero a una meta
    total(price);
    save(); render(); confetti();
    toast(w.offer ? '¡Antojo superado!' : `${money(price)} que siguen siendo tuyos`, { icon: 'escudo', undo: () => {
      const x = state.wishlist.find(y => y.id === id);
      if (x) { x.status = 'waiting'; delete x.decided; delete x.offer; total(-price); }
    } });
    checkBadges();
  },
  wishMove: el => { const w = state.wishlist.find(x => x.id === el.dataset.id); if (w) wishMove(w.id, w.price); },
  wishMoveOther: el => { const { id } = el.dataset; askNumber('¿Cuánto has pasado?', n => wishMove(id, n)); },
  wishKeep: el => {
    const { id } = el.dataset, w = state.wishlist.find(x => x.id === id);
    if (!w) return;
    delete w.offer;
    save(); render();
    toast('Vale. Siguen siendo tuyos igual', { undo: () => { const x = state.wishlist.find(y => y.id === id); if (x) x.offer = true; } });
  },
  wishBuy: el => {
    // Se marca como comprado al guardar el gasto (si cierras la hoja, sigue en la lista)
    const w = state.wishlist.find(x => x.id === el.dataset.id);
    openAdd({ amount: w.price, note: w.name, source: 'wish', wishId: w.id });
    toast('Elige la categoría y queda apuntado');
  },
  // Bienvenida
  obNext: () => { obReadInputs(); ob.step++; setSheet(obHTML()); },
  obSkip: () => { ob.step = 3; setSheet(obHTML()); },
  obSave: el => obSaveChanged(Number(el.dataset.v), 'chip'),
  obFinish: () => {
    state.settings.onboarded = true;
    state.settings.startedOn = state.settings.startedOn || todayISO();
    save(); closeSheet(); render(); confetti();
    toast('¡Listo! Toca + para apuntar tu primer gasto');
  },
};

document.addEventListener('click', e => {
  if (e.target.id === 'addDate' && e.target.showPicker) { try { e.target.showPicker(); } catch (err) { /* iOS lo abre solo */ } }
  const tab = e.target.closest('[data-tab]');
  if (tab) { ui.tab = tab.dataset.tab; if (tab.dataset.sub) ui.sub = tab.dataset.sub; ui.cat = null; ui.day = null; render(); window.scrollTo({ top: 0 }); return; }
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
});

document.addEventListener('input', e => {
  if (e.target.id === 'note') updateSuggest();
  if (e.target.id === 'obSave') obSaveChanged(parseAmount(e.target.value), 'input');
  if (e.target.id === 'obSlider') obSaveChanged(Number(e.target.value), 'slider');
  if (e.target.id === 'aiText' && ai) ai.draft = e.target.value;
  const rv = e.target.closest('[data-rv]');
  if (rv && review) {
    const it = review.items[Number(rv.closest('.rv').dataset.i)];
    const k = rv.dataset.rv;
    if (k === 'note') it.note = rv.value;
    if (k === 'amount') it.amount = Math.abs(parseAmount(rv.value)) || 0;
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'addDate' && add && t.value) { add.date = t.value; add.note = $('#note').value; setSheet(addHTML()); updateAmt(); updateSuggest(); }
  if (t.dataset.setting) {
    const k = t.dataset.setting;
    let v = parseAmount(t.value);
    if (!(v >= 0)) v = 0;
    if (k === 'startDay') v = Math.min(31, Math.max(1, Math.round(v) || 1));
    if (k === 'hoursMonth') v = Math.round(v) || 160;
    state.settings[k] = v;
    save(); applyRecurring(); render();
  }
  const rv = t.closest?.('[data-rv]');
  if (rv && review) {
    const box = rv.closest('.rv'), it = review.items[Number(box.dataset.i)];
    const k = rv.dataset.rv;
    if (k === 'checked') { it.checked = rv.checked; box.classList.toggle('off', !rv.checked); const n = review.items.filter(i => i.checked).length; const btn = $('[data-action="rvSave"]'); btn.disabled = !n; btn.textContent = `Guardar ${n} ${n === 1 ? 'gasto' : 'gastos'}`; }
    if (k === 'cat') {
      it.cat = rv.value;
      it.sub = it.cat === 'ocio' ? guessSub(it.note) : '';
      setSheet(reviewHTML());
    }
    if (k === 'sub') {
      if (rv.value === '__new') { it.sub = newSub() || it.sub || ''; setSheet(reviewHTML()); }
      else it.sub = rv.value;
    }
    if (k === 'date') it.date = rv.value || todayISO();
  }
});

$('#fileImg').addEventListener('change', e => {
  const fs = [...e.target.files]; e.target.value = '';
  if (fs.length > OCR_MAX) toast(`Leo las ${OCR_MAX} primeras; el resto, en otra tanda`);
  if (fs.length) runOCR(fs);
});
$('#fileBank').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBank(f); });
$('#fileJson').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackupFile(f); });
$('#fileAi').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) aiAddFiles(fs); });

// Teclado físico (Mac): números, coma, borrar, Enter en la nota, Escape
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheetKind && sheetKind !== 'onboard') { closeSheet(); return; }
  if (sheetKind === 'add' && add) {
    if (e.target.id === 'note') { if (e.key === 'Enter') e.target.blur(); return; }
    if (e.target.matches('input, textarea, select')) return;
    if (/^\d$/.test(e.key)) keyPress(e.key);
    else if (e.key === ',' || e.key === '.') keyPress(',');
    else if (e.key === 'Backspace') keyPress('del');
    return;
  }
  if (!sheetKind && (e.key === 'n' || e.key === '+') && !e.target.matches('input, textarea')) { e.preventDefault(); openAdd(); }
  if (sheetKind === 'ask' && e.key === 'Enter') actions.askOk();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { applyRecurring(); if (!sheetKind) render(); syncSoon(300); }
  else if (sync.timer) syncNow();
});
window.addEventListener('online', () => syncSoon(300));
setInterval(() => { if (document.visibilityState === 'visible' && !sync.busy && Date.now() - sync.last > 55000) syncSoon(0); }, 60000);
setInterval(() => { if (!sheetKind && ui.tab === 'ahorro' && ui.sub === 'metas') render(); }, 60000);

/* Atajo por URL: …/#add?importe=12,50&concepto=Mercadona (útil desde Atajos o el Mac) */
function handleHash() {
  if (!location.hash.startsWith('#add')) return;
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const amount = Math.abs(parseAmount(q.get('importe') || q.get('i') || ''));
  openAdd({ amount: amount > 0 ? amount : 0, note: q.get('concepto') || q.get('c') || '' });
  history.replaceState(null, '', location.pathname + location.search);
}

/* ---------- Arranque ---------- */
function init() {
  applyTheme();
  if (state.settings.onboarded && !state.settings.startedOn) {
    state.settings.startedOn = state.expenses.reduce((m, e) => (e.date < m ? e.date : m), todayISO());
    save();
  }
  applyRecurring();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  render();
  if (!state.settings.onboarded) { ob = { step: 0 }; openSheet(obHTML(), 'onboard'); }
  else handleHash();
  checkBadges();
  syncSoon(300);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
