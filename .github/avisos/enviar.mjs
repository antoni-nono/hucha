// Avisos de Hucha. Lo ejecuta .github/workflows/avisos.yml una vez al día.
// Lee del Gist los ficheros «avisos-<dispositivo>.json» que deja la app
// ({ last: 'AAAA-MM-DD', cobro: 'AAAA-MM-DD', antojos: ['AAAA-MM-DD'], tz, sub, t }) y, si es día de cobro,
// si un antojo ya ha esperado o si llevas 3 o 7 días sin apuntar, manda la notificación a cada dispositivo con los avisos encendidos.
// Los logs del repo son públicos: aquí no se imprime nada personal.
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import webpush from 'web-push';

const VAPID_PUBLIC = 'BDfP15wg7sSJj8rS-sPi1Wzx1K2-uInuOfFy5280Wg2foFP4xhfrcKEaV-g4qF5ABRU79cLn3jTY5SheBvAWjs4';
const SITE = 'https://antoni-nono.github.io/hucha/';
const MENSAJES = {
  3: 'Llevas 3 días sin apuntar. Con una captura del banco basta 📸',
  7: 'Hace una semana que no apuntas. Sin agobios: empieza por hoy con una captura 📸',
};
const COBRO_MSG = 'Hoy es día de cobro 💶 ¿Pasas ya tu ahorro, antes de gastar?';   // sw.js le pone el nombre de la meta
const ANTOJO_MSG = '⏳ Ya puedes decidir sobre tu antojo. ¿Todavía lo quieres?';   // sw.js le pone el nombre
const PRUEBA_MSG = '🔔 Así te llegarán los avisos. ¡Todo listo!';

const { GIST_ID, VAPID_PRIVATE, GITHUB_TOKEN, PRUEBA, AHORA, ESPERA_MS } = process.env;
if (!GIST_ID || !VAPID_PRIVATE) { console.log('Faltan los secretos GIST_ID o VAPID_PRIVATE.'); process.exit(1); }

// El Gist se lee por tres vías. La API sin llave tiene un cupo por hora que se comparte
// con otros procesos de GitHub y a veces está agotado; «git clone» no gasta ese cupo.
async function porApi(extra) {
  const r = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'hucha-avisos', ...extra },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`código ${r.status}`);
  return (await r.json()).files || {};
}
async function porGit() {
  const dir = await mkdtemp(join(tmpdir(), 'hucha-'));
  try {
    await promisify(execFile)('git', ['clone', '--quiet', '--depth', '1', `https://gist.github.com/${GIST_ID}.git`, dir],
      { timeout: 30000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
    const files = {};
    for (const n of await readdir(dir)) {
      if (n.startsWith('avisos-') && n.endsWith('.json')) files[n] = { content: await readFile(join(dir, n), 'utf8') };
    }
    return files;
  } catch { throw new Error('no se pudo clonar'); }   // el error de git lleva la dirección del Gist
  finally { await rm(dir, { recursive: true, force: true }); }
}
async function leerGist() {
  const vias = [
    ...(GITHUB_TOKEN ? [['API con llave', () => porApi({ Authorization: `Bearer ${GITHUB_TOKEN}` })]] : []),
    ['API sin llave', () => porApi({})],
    ['git', porGit],
  ];
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, Number(ESPERA_MS || 20000)));
    for (const [nombre, leer] of vias) {
      try { return await leer(); }
      catch (e) { console.log(`Lectura por ${nombre}: ${/^(código \d+|no se pudo clonar)$/.test(e.message) ? e.message : 'sin respuesta'}.`); }
    }
  }
  throw new Error('No he podido leer el Gist');
}

// Fecha de hoy (AAAA-MM-DD) en la zona horaria del usuario. Se restan 6 horas porque GitHub
// a veces lanza el proceso pasada la medianoche y ese día se quedaría sin mirar.
const hoyEn = tz => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format((AHORA ? Date.parse(AHORA) : Date.now()) - 6 * 3600e3);
const dia = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

const files = await leerGist();
const pings = Object.entries(files)
  .filter(([n]) => n.startsWith('avisos-') && n.endsWith('.json'))
  .map(([, f]) => { try { return JSON.parse(f.content); } catch { return null; } })
  .filter(Boolean);
const subs = pings.map(p => p.sub).filter(s => s && s.endpoint && s.keys);
if (!subs.length) { console.log('Nadie tiene los avisos encendidos.'); process.exit(0); }

const avisos = [];
if (PRUEBA === 'true') avisos.push({ body: PRUEBA_MSG });
else {
  const last = pings.map(p => p.last).filter(Boolean).sort().pop();
  const tz = (pings.find(p => p.sub) || {}).tz || 'Europe/Madrid';
  // Próximo cobro por apartar. Un dispositivo sin abrir puede ir atrasado: manda la fecha más nueva.
  const cobro = pings.map(p => p.cobro).filter(Boolean).sort().pop();
  const hoy = hoyEn(tz);
  if (cobro === hoy) avisos.push({ body: COBRO_MSG, tipo: 'cobro' });
  // Antojos: manda la nota más reciente (t), para no avisar de uno que ya decidiste en otro dispositivo.
  const nueva = pings.filter(p => p.t).sort((a, b) => b.t - a.t)[0];
  if (nueva && Array.isArray(nueva.antojos) && nueva.antojos.includes(hoy)) avisos.push({ body: ANTOJO_MSG, tipo: 'antojo', dia: hoy });
  const olvido = last && MENSAJES[Math.round((dia(hoy) - dia(last)) / 86400000)];
  if (!avisos.length && olvido) avisos.push({ body: olvido });
}
if (!avisos.length) { console.log('Hoy no toca avisar.'); process.exit(0); }

webpush.setVapidDetails(SITE, VAPID_PUBLIC, VAPID_PRIVATE);
let ok = 0;
for (const sub of subs) {
  try {
    for (const a of avisos) await webpush.sendNotification(sub, JSON.stringify({ title: 'Hucha', ...a }), { TTL: 6 * 3600, urgency: 'normal' });
    ok++;
  } catch (e) {
    console.log(e.statusCode === 404 || e.statusCode === 410 ? 'Un dispositivo ya no acepta avisos (se apagaron o se borró la app).' : `Fallo al enviar (código ${e.statusCode || '?'}).`);
  }
}
console.log(`Aviso enviado a ${ok} de ${subs.length} dispositivo(s).`);
if (!ok) process.exit(1);
