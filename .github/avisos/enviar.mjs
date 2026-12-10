// Avisos de Hucha. Lo ejecuta .github/workflows/avisos.yml una vez al día.
// Lee del Gist los ficheros «avisos-<dispositivo>.json» que deja la app
// ({ last: 'AAAA-MM-DD', tz, sub }) y, si llevas 3 o 7 días sin apuntar,
// manda la notificación a cada dispositivo con los avisos encendidos.
// Los logs del repo son públicos: aquí no se imprime nada personal.
import webpush from 'web-push';

const VAPID_PUBLIC = 'BDfP15wg7sSJj8rS-sPi1Wzx1K2-uInuOfFy5280Wg2foFP4xhfrcKEaV-g4qF5ABRU79cLn3jTY5SheBvAWjs4';
const SITE = 'https://antoni-nono.github.io/hucha/';
const MENSAJES = {
  3: 'Llevas 3 días sin apuntar. Con una captura del banco basta 📸',
  7: 'Hace una semana que no apuntas. Sin agobios: empieza por hoy con una captura 📸',
};
const PRUEBA_MSG = '🔔 Así te llegarán los avisos. ¡Todo listo!';

const { GIST_ID, VAPID_PRIVATE, GITHUB_TOKEN, PRUEBA, AHORA } = process.env;
if (!GIST_ID || !VAPID_PRIVATE) { console.log('Faltan los secretos GIST_ID o VAPID_PRIVATE.'); process.exit(1); }

async function leerGist() {
  const intentos = GITHUB_TOKEN ? [{ Authorization: `Bearer ${GITHUB_TOKEN}` }, {}] : [{}];
  for (const extra of intentos) {
    const r = await fetch(`https://api.github.com/gists/${GIST_ID}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'hucha-avisos', ...extra } });
    if (r.ok) return r.json();
  }
  throw new Error('No he podido leer el Gist');
}

// Fecha de hoy (AAAA-MM-DD) en la zona horaria del usuario
const hoyEn = tz => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(AHORA ? new Date(AHORA) : new Date());
const dia = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

const gist = await leerGist();
const pings = Object.entries(gist.files || {})
  .filter(([n]) => n.startsWith('avisos-') && n.endsWith('.json'))
  .map(([, f]) => { try { return JSON.parse(f.content); } catch { return null; } })
  .filter(Boolean);
const subs = pings.map(p => p.sub).filter(s => s && s.endpoint && s.keys);
if (!subs.length) { console.log('Nadie tiene los avisos encendidos.'); process.exit(0); }

let mensaje = null;
if (PRUEBA === 'true') mensaje = PRUEBA_MSG;
else {
  const last = pings.map(p => p.last).filter(Boolean).sort().pop();
  const tz = (pings.find(p => p.sub) || {}).tz || 'Europe/Madrid';
  if (last) mensaje = MENSAJES[Math.round((dia(hoyEn(tz)) - dia(last)) / 86400000)] || null;
}
if (!mensaje) { console.log('Hoy no toca avisar.'); process.exit(0); }

webpush.setVapidDetails(SITE, VAPID_PUBLIC, VAPID_PRIVATE);
let ok = 0;
for (const sub of subs) {
  try {
    await webpush.sendNotification(sub, JSON.stringify({ title: 'Hucha', body: mensaje }), { TTL: 6 * 3600, urgency: 'normal' });
    ok++;
  } catch (e) {
    console.log(e.statusCode === 404 || e.statusCode === 410 ? 'Un dispositivo ya no acepta avisos (se apagaron o se borró la app).' : `Fallo al enviar (código ${e.statusCode || '?'}).`);
  }
}
console.log(`Aviso enviado a ${ok} de ${subs.length} dispositivo(s).`);
if (!ok) process.exit(1);
