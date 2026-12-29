// Mitteilungen am Handy: einschalten, ausschalten, beim Öffnen prüfen, ob die Anmeldung beim Push-Dienst noch gilt.
import { befehl, Stoerung } from './kern.js';
import { KERN } from './config.js';

const M = 'lp-app-push'; // merkt sich am Gerät, für wen und mit welcher Adresse eingeschaltet wurde
const merke = w => { try { w ? localStorage.setItem(M, JSON.stringify(w)) : localStorage.removeItem(M); } catch { /* kein Speicher */ } };
const gemerkt = () => { try { return JSON.parse(localStorage.getItem(M)); } catch { return null; } };
const installiert = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const android = () => /Android/.test(navigator.userAgent);
const kann = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fehler = t => { throw new Stoerung('fehler', t); };

const bereit = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, f) => { setTimeout(() => f(new Stoerung('fehler', 'Die App ist noch nicht ganz geladen. Bitte schließ sie, öffne sie neu und versuch es nochmals.')), 8000); })]);
const anmeldung = async () => (kann() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null : null);

/** Meldet das Handy beim Push-Dienst an und danach beim Kern. Erst wenn der Kern bestätigt, gilt es. */
async function verbinde(ich, frisch) {
  const reg = await bereit(); let s;
  try { const r = await fetch(`${KERN}/functions/v1/versand?forceFunctionRegion=eu-central-1`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); s = (await r.json()).schluessel; }
  catch { throw new Stoerung('netz', 'Keine Verbindung. Bitte prüfe dein Internet und versuch es nochmals.'); }
  if (!s) fehler('Mitteilungen sind am Server noch nicht eingerichtet.');
  const opt = { userVisibleOnly: true, applicationServerKey: bytes(s) }; let abo;
  if (frisch) await (await reg.pushManager.getSubscription())?.unsubscribe();
  try { abo = await reg.pushManager.subscribe(opt); }
  catch { // Alte Anmeldung mit anderem Schlüssel: lösen und neu
    try { await (await reg.pushManager.getSubscription())?.unsubscribe(); abo = await reg.pushManager.subscribe(opt); }
    catch { fehler('Der Push-Dienst deines Handys hat nicht geantwortet. Bitte versuch es später nochmals.'); }
  }
  const r = await befehl('push_einschalten', { adresse: abo.endpoint, p256dh: b64(abo.getKey('p256dh')), auth: b64(abo.getKey('auth')) });
  if (r?.ergebnis !== 'ok') { await abo.unsubscribe().catch(() => {}); fehler(r?.grund === 'push_nicht_freigegeben' ? 'Mitteilungen sind für dich noch nicht freigegeben.' : 'Dieses Gerät wird leider nicht unterstützt.'); }
  merke({ mail: ich.mail, adresse: abo.endpoint });
  return abo.endpoint;
}
/** Löst dieses Handy, egal für wen es eingeschaltet war. Gelingt auch ohne Netz: Dann meldet es der Push-Dienst später selbst. */
export async function loesen() {
  const g = gemerkt(); let abo = null; try { abo = await anmeldung(); } catch { /* nicht erreichbar */ }
  for (const adresse of new Set([g?.adresse, abo?.endpoint].filter(Boolean))) try { await befehl('push_ausschalten', { adresse }); } catch { /* unten wird in jedem Fall gelöst */ }
  try { await abo?.unsubscribe(); } catch { /* war schon weg */ }
  merke(null);
}
/** Vergleicht Handy und Kern und repariert, was sich ohne Rückfrage reparieren lässt. */
async function pruefe(ich) {
  const abo = await anmeldung().catch(() => null), g = gemerkt(), mein = g?.mail === ich.mail, frage = a => befehl('push_stand', { adresse: a ?? null });
  const adresse = mein ? g.adresse : abo?.endpoint, st = await frage(adresse);
  if (!kann() || (!mein && !abo && !g)) return st;
  if (!st.dieses) { await loesen(); return frage(null); }                                   // anderes Handy eingeschaltet, woanders ausgeschaltet oder jemand anderer war hier angemeldet
  if (Notification.permission === 'denied' || (!abo && Notification.permission !== 'granted')) { await loesen(); return frage(null); } // Erlaubnis wurde entzogen
  if (!mein) merke({ mail: ich.mail, adresse });
  if (st.an && abo?.endpoint === adresse) return st;
  try { return await frage(await verbinde(ich, st.gestoert)); } catch (e) { if (e.art === 'netz') throw e; return st; }
}

export function mitteilungen({ S, bub, keys, btn, h1, err, zeile, toast, tue, aendere, fehlerZeigen, zeig }) {
  let zuletzt = 0, laeuft = null;
  const holen = v => { // nicht bei jedem Nachsehen, das wären unnötig viele Aufrufe
    if (S.push && v !== 'mitteilungen' && Date.now() - zuletzt < 5 * 60000) return null;
    return laeuft ??= pruefe(S.ich).then(st => { S.push = st; zuletzt = Date.now(); }).finally(() => { laeuft = null; });
  };
  const amHandy = () => iphone() || android(), hier = () => S.push?.an && S.push.dieses;
  const erlauben = () => (iphone() ? 'Öffne die iPhone-Einstellungen, dann „Mitteilungen“ und „LP Börse“, und erlaube sie dort.' : 'Halte das Symbol der App gedrückt, tippe auf „App-Info“ und dann auf „Benachrichtigungen“, und erlaube sie dort.');
  // Das iPhone sagt der App nicht, wenn Mitteilungen in den Einstellungen gesperrt werden. Der Kern merkt es daran, dass keine Bestätigung kommt.
  const fehlt = () => S.push?.freigegeben && S.push.an && S.push.ausgeblieben;
  const start = () => (fehlt() ? bub(`<h2>Mitteilungen</h2><div class="note w">⚠️ Die letzte Mitteilung ist auf deinem Handy nicht angekommen.</div>${zeile('geh', 'mitteilungen', '🔔', 'Mitteilungen prüfen', 'Damit du keine Anfrage verpasst')}`) : S.push?.freigegeben && amHandy() && !S.push.an ? bub(`<h2>Mitteilungen</h2>${zeile('geh', 'mitteilungen', '🔔', S.push.gestoert ? 'Mitteilungen sind aus' : 'Mitteilungen einschalten', S.push.gestoert ? 'Bitte schalte sie neu ein' : 'Damit du Anfragen sofort siehst')}`) : '');
  const menue = () => (S.push?.freigegeben ? zeile('geh', 'mitteilungen', '🔔', 'Mitteilungen', fehlt() ? '⚠️ bitte prüfen' : S.push.an ? 'eingeschaltet' : 'ausgeschaltet') : '');

  const testStand = () => { const t = S.push.test; if (!t) return ''; const alt = Date.now() - new Date(t.am) > 60000;
    return `<p class="note${t.angekommen ? ' v' : t.fehler || alt ? ' w' : ''}">Letzte Testnachricht: ${t.geoeffnet ? '✅ angekommen und geöffnet' : t.angekommen ? '✅ angekommen' : t.fehler ? '⚠️ nicht zugestellt' : t.gesendet ? (alt ? '⚠️ verschickt, aber noch keine Rückmeldung vom Handy' : '🕐 verschickt, warte auf das Handy') : '🕐 unterwegs'}.</p>`; };
  const W = { mitteilungen: () => {
    if (!S.push) return bub(`${h1('Mitteilungen')}<p class="mut">Einen Moment …</p>`);
    if (!S.push.freigegeben) return bub(`${h1('Mitteilungen')}<p>Mitteilungen werden gerade getestet und später für alle freigeschaltet.</p>`);
    const kopf = `${h1('Mitteilungen')}<p>Du siehst Anfragen sofort, auch wenn die App zu ist. Am Sperrbildschirm stehen nur Anlass und Datum, keine Namen und keine Telefonnummern.</p>`;
    const test = S.push.an ? btn('Testnachricht an mich', 'pushTest') : '', aus = S.push.an || S.push.gestoert ? btn('Mitteilungen ausschalten', 'pushAus') : '';
    if (fehlt()) return bub(`${kopf}<div class="note w">⚠️ Die letzte Mitteilung ist auf deinem Handy nicht angekommen.</div><p>War das Handy aus oder ohne Netz, ist das normal. Sonst prüfe bitte, ob Mitteilungen erlaubt sind: ${hier() ? erlauben() : 'in den Einstellungen des Handys, auf dem du sie eingeschaltet hast.'}</p><p>Schick dir danach eine Testnachricht. Kommt sie an, verschwindet dieser Hinweis.</p>${testStand()}${err()}`) + keys(test, !hier() && amHandy() && installiert() && kann() && Notification.permission !== 'denied' ? btn('🔔 Auf diesem Handy einschalten', 'pushAn') : '', aus);
    if (hier()) return bub(`${kopf}<div class="note v">✅ Auf diesem Handy eingeschaltet.</div>${testStand()}${err()}`) + keys(test, aus);
    const stand = S.push.an ? '<div class="note">Eingeschaltet auf einem anderen Handy. Es gilt immer nur das zuletzt eingeschaltete.</div>' + testStand() : S.push.gestoert ? '<div class="note w">⚠️ Dein Handy hat sich abgemeldet. Bitte schalte die Mitteilungen dort neu ein.</div>' : '';
    if (!amHandy()) return bub(`${kopf}${stand}<p>Einschalten kannst du sie nur am Handy.</p>${err()}`) + keys(test, aus);
    if (!installiert()) return bub(`${kopf}${stand}<h2>Zuerst die App installieren</h2><p>${iphone() ? 'Tippe auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“.' : 'Öffne das Menü ⋮ von Chrome und tippe auf „App installieren“ oder „Zum Startbildschirm hinzufügen“.'} Starte die App danach von dort und schalte die Mitteilungen dort ein.</p>${err()}`) + keys(test, aus);
    if (!kann()) return bub(`${kopf}${stand}<div class="note w">Dein Handy kann das noch nicht. ${iphone() ? 'Nötig ist iOS 16.4 oder neuer.' : 'Bitte aktualisiere Android und Chrome.'}</div>`) + keys(aus);
    if (Notification.permission === 'denied') return bub(`${kopf}${stand}<div class="note w">⚠️ Mitteilungen sind am Handy gesperrt.</div><p>${erlauben()} Öffne danach die App neu.</p>`) + keys(aus);
    return bub(`${kopf}${stand}<p>Dein Handy fragt gleich, ob du Mitteilungen erlaubst.</p>${err()}`) + keys(btn(S.push.an ? '🔔 Auf diesem Handy einschalten' : '🔔 Einschalten', 'pushAn', '', 'p'), aus);
  } };
  const neu = async () => { S.push = await pruefe(S.ich); zuletzt = Date.now(); };
  const A = {
    async pushAn() {
      if (await tue(async () => { // Die Frage des Handys muss direkt auf das Antippen folgen, davor darf nichts dauern.
        if (await Notification.requestPermission() !== 'granted') { if (Notification.permission === 'denied') return; fehler('Ohne Erlaubnis geht es nicht. Bitte tippe auf „Erlauben“, wenn das Handy fragt.'); }
        await verbinde(S.ich, S.push.gestoert); await neu();
      }) && hier()) toast('Mitteilungen sind eingeschaltet.');
    },
    async pushAus() { if (await tue(async () => { if (hier()) await loesen(); await aendere('push_ausschalten', {}); await neu(); })) toast('Mitteilungen sind ausgeschaltet.'); },
    async pushTest() {
      if (!await tue(async () => { await aendere('push_test', {}); await neu(); })) return fehlerZeigen();
      for (const s of [2, 3, 5, 10]) { await new Promise(f => { setTimeout(f, s * 1000); }); if (!S.ich || S.push?.test?.angekommen) return; try { await neu(); } catch { return; } zeig(); }
    }
  };
  return { W, A, holen, start, menue, RUBRIK: { mitteilungen: 'menue' } };
}
