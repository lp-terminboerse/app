// Oberfläche. Zeigt, was der Kern antwortet; entschieden wird nur dort.
import { befehl, codeAnfordern, codePruefen, abmelden, grundText, meineAdresse } from './kern.js';
import { TESTBETRIEB } from './config.js';
import { kalender } from './kalender.js';
import { termine } from './termine.js';
import { mitteilungen, loesen } from './push.js';
import { FASSUNG, DATENSCHUTZ } from './datenschutz.js';

const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const KLASSEN = ['A', 'B', 'BE', 'C', 'CE', 'D', 'DE', 'F'];
const STATUS = { aktiv: ['v', '✅ aktiv'], wartend: ['w', '🕐 wartet auf Freischaltung'], inaktiv: ['', '⛔ inaktiv'], abgelehnt: ['s', '❌ abgelehnt'] };
const NEU = () => ({ sicher: false, schritt: 0, name: '', telefon: '', klassen: ['A', 'B'], grund: '' });

// ich: undefined = noch nicht geladen, null = angemeldet, aber noch keine Person
const LEER = () => ({ ich: undefined, personen: [], reg: NEU(), form: {}, netz: false, kal: {}, entwurf: {}, va: {}, tag: null, offen: null, vorschlaege: [], sicherung: null, push: null, gelesen: null, anfragen: [], termine: [], meine: [], nachrichten: [], amt: {}, abg: null });
const S = { ...LEER(), lage: 'laden', err: '', arbeitet: false, warte: null, neueVersion: false };

/* ---------- Bausteine ---------- */
const btn = (t, a, x = '', c = '') => `<button type="button" class="btn ${c}" data-a="${a}" data-x="${esc(x)}">${t}</button>`;
const bub = h => `<div class="bub">${h}</div>`;
const keys = (...b) => `<div class="keys">${b.join('')}</div>`;
const h1 = t => `<h1 tabindex="-1">${t}</h1>`;
const err = () => `<div role="alert" class="err">${esc(S.err)}</div>`;
const zeile = (a, x, i, t, u) => `<button type="button" class="zeile" data-a="${a}" data-x="${esc(x)}"><span aria-hidden="true">${i}</span><span><b>${t}</b><span class="sm mut">${u}</span></span><span aria-hidden="true">›</span></button>`;
const feld = (n, t, wert, zusatz) => `<div><label for="${n}">${t}</label><input id="${n}" name="${n}" value="${esc(wert)}" ${zusatz}></div>`;
const klWahl = (g, a) => `<div class="two">${KLASSEN.map(k => `<button type="button" class="btn" data-a="${a}" data-x="${k}" aria-pressed="${g.includes(k)}">${g.includes(k) ? '✅ ' : ''}Klasse ${k}</button>`).join('')}</div>`;
const klDreh = (g, k) => KLASSEN.filter(q => (q === k) !== g.includes(q));
const admin = () => S.ich?.status === 'aktiv' && (S.ich.rollen || []).includes('administrator');

let tt; function toast(t) { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => { $('#toast').textContent = ''; }, 4000); }
let dlgJa = null, dlgNein = null;
function frage(titel, text, ja, nein, f, rot, fNein) {
  dlgJa = f; dlgNein = fNein; $('#dlg').innerHTML = `<div><h2 id="dh">${titel}</h2>${text}${btn(ja, 'dja', '', rot ? 'rot' : 'p')}${btn(nein, 'dnein')}</div>`;
  if (!$('#dlg').open) $('#dlg').showModal();
}

/* ---------- Merken, dass ein Code unterwegs ist ---------- */
// Am Handy wird die App oft geschlossen, während man in der Mail nachsieht. Danach soll gleich die Codeeingabe da sein.
const M = 'lp-app-code';
const merke = w => { try { w ? localStorage.setItem(M, JSON.stringify(w)) : localStorage.removeItem(M); } catch { /* kein Speicher */ } };
const gemerkt = () => { try { const w = JSON.parse(localStorage.getItem(M)); return w && Date.now() - w.zeit < 10 * 60000 ? w : null; } catch { return null; } };

/* ---------- iPhone: zuerst zum Home-Bildschirm ---------- */
// Am iPhone hat die App am Home-Bildschirm einen eigenen Speicher. Eine Anmeldung im Browser gilt dort nicht.
const iphoneImBrowser = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && navigator.standalone !== true && !matchMedia('(display-mode: standalone)').matches;
let hinweisWeg = false;
const homeHinweis = () => (iphoneImBrowser() && !hinweisWeg ? bub(`<h2>📱 Zuerst zum Home-Bildschirm hinzufügen</h2><p>Tippe auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“. Starte die App von dort und melde dich erst dann an. So musst du es nur einmal tun.</p><button type="button" class="lnk" data-a="hinweisWeg">Trotzdem hier anmelden</button>`) : '');

const TEILE = { S, bub, keys, btn, h1, err, esc, zeile, toast, frage, zeig: x => zeig(x), geh: x => geh(x), tue: f => tue(f), aendere: (n, w) => aendere(n, w), laden: x => laden(x), fehlerZeigen: () => fehlerZeigen() };
const K = kalender(TEILE), T = termine(TEILE), P = mitteilungen(TEILE);

/* ---------- Ansichten ---------- */
const RUBRIK = { ...K.RUBRIK, ...T.RUBRIK, ...P.RUBRIK, start: 'start', menue: 'menue', datenschutz: 'menue', einst: 'menue', name: 'menue', telefon: 'menue', klassen: 'menue', austritt: 'menue', verw: 'menue', person: 'menue' };
const NAV = [['start', '📋', 'Start'], ['kalender', '📅', 'Kalender'], ['abgeben', '➡️', 'Abgeben'], ['menue', '☰', 'Menü']];

const VOR = { // vor der Freischaltung
  laden: () => bub('<p>Einen Moment …</p>'),
  keinNetz: () => bub(`${h1('Keine Verbindung')}<p>Die Börse ist gerade nicht erreichbar. Deine Anmeldung bleibt gespeichert.</p>`) + keys(btn('Nochmals versuchen', 'neuLaden', '', 'p')),
  mail: () => homeHinweis() + bub(`${h1('Willkommen bei der LP Terminbörse')}<p>Gib deine Mailadresse ein. Du bekommst einen sechsstelligen Code, ein Passwort brauchst du nicht.</p>
    <form data-f="mail" novalidate>${feld('mail', 'Mailadresse', S.form.mail || '', 'type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="200"')}${err()}<button class="btn p">Code schicken</button></form>
    <p class="sm mut">Damit der Code verschickt werden kann, wird deine Mailadresse gespeichert. Schließt du die Anmeldung nicht ab, wird sie nach 24 Stunden automatisch gelöscht.</p>`)
    + (gemerkt() ? keys(btn('Ich habe schon einen Code', 'zumCode')) : '') + keys(btn('🔒 Datenschutz lesen', 'dsVor')),
  datenschutzVor: () => bub(h1('Datenschutz') + DATENSCHUTZ) + keys(btn('Zurück', 'mailNeu', '', 'p')),
  code: () => bub(`${h1('Code aus der Mail eingeben')}<p>Der Code ist unterwegs an <b>${esc(S.form.mail)}</b> und gilt 10 Minuten. Schau auch im Spam-Ordner nach.</p>
    <form data-f="code" novalidate>${feld('code', 'Sechsstelliger Code', S.form.code || '', 'class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12"')}${err()}<button class="btn p">Anmelden</button></form>`)
    + keys(btn('Neuen Code schicken', 'codeNeu'), btn('Andere Mailadresse', 'mailNeu')),
  // Wer sich bei der Adresse vertippt oder eine andere nimmt, soll nicht versehentlich ein zweites Konto anlegen.
  reg: () => !S.reg.sicher ? bub(`${h1('Zu dieser Adresse gibt es noch kein Konto')}<p>Angemeldet hast du dich mit <b>${esc(meineAdresse())}</b>.</p><p>Bist du schon dabei? Dann nimm die Adresse, mit der du dich das erste Mal angemeldet hast. Sie muss genau gleich sein, auch ein Zusatz wie „+name“ zählt.</p>`) + keys(btn('Andere Adresse verwenden', 'regAndere', '', 'p'), btn('Ich bin neu hier', 'regNeu')) : [
    () => bub(h1('Datenschutz') + DATENSCHUTZ + '<p><b>Stimmst du zu?</b> Ohne Zustimmung ist keine Teilnahme möglich.</p>') + keys(btn('✅ Ich stimme zu', 'regWeiter', '', 'p'), btn('Nein, danke', 'regNein')),
    () => bub(`${h1('Deine Angaben')}<p class="sm mut">Kollegen sehen sie erst, wenn ihr einen Termin vereinbart habt.</p><form data-f="angaben" novalidate>${feld('name', 'Vor- und Nachname', S.reg.name, 'autocomplete="name" maxlength="100"')}${feld('telefon', 'Telefonnummer', S.reg.telefon, 'type="tel" autocomplete="tel" maxlength="40"')}${err()}<button class="btn p">Weiter</button></form>`) + keys(btn('Zurück', 'regZurueck')),
    () => bub(`${h1('Welche Klassen prüfst du?')}<p>A und B sind schon gewählt. Mindestens eine ist Pflicht.</p>${klWahl(S.reg.klassen, 'regKl')}${err()}`) + keys(btn('Weiter', 'regWeiter', '', 'p'), btn('Zurück', 'regZurueck')),
    () => bub(`${h1('Was gilt für leere Tage?')}<p>Also für Tage, an denen du nichts einträgst. Umstellen kannst du das später jederzeit.</p>${err()}`) + keys(btn('⬜ Frei: Ich übernehme gern', 'regFertig', 'frei'), btn('⛔ Gesperrt: Ich gebe eher ab', 'regFertig', 'gesperrt'), btn('Zurück', 'regZurueck'))
  ][S.reg.schritt](),
  zustimmung: () => bub(`${h1('Der Datenschutztext hat sich geändert')}<p>Bitte lies ihn und stimme neu zu. Vorher geht es nicht weiter.</p>${DATENSCHUTZ}${err()}`) + keys(btn('✅ Ich stimme zu', 'zustimmen', '', 'p'), btn('Abmelden', 'abmelden'), btn('Austreten und Daten löschen', 'austritt', '', 'rot')),
  nichtAktiv: () => bub({
    wartend: `${h1('Fast fertig')}<div class="note w">🕐 Ein Administrator schaltet dich frei. Schau später wieder herein, diese Seite aktualisiert sich von selbst.</div>`,
    inaktiv: `${h1('Dein Zugang ist deaktiviert')}<p>Du bekommst derzeit keine Anfragen. Bitte wende dich an einen Administrator.</p>`,
    abgelehnt: `${h1('Dein Zugang wurde abgelehnt')}<p>Bitte wende dich an einen Administrator. Mit „Austreten“ kannst du deine Daten löschen.</p>`
  }[S.ich.status] + `<dl><div><dt>Name</dt><dd>${esc(S.ich.name)}</dd></div><div><dt>Mail</dt><dd>${esc(S.ich.mail)}</dd></div></dl>`) + keys(btn('Abmelden', 'abmelden'), btn('Austreten und Daten löschen', 'austritt', '', 'rot'))
};

const W = { // Ansichten für Freigeschaltete
  ...K.W, ...T.W, ...P.W,
  start: () => {
    const w = S.personen.filter(p => p.status === 'wartend');
    return bub(`${h1('Hallo ' + esc(S.ich.name.split(' ')[0]))}<p>Das steht bei dir gerade an.</p>`)
      + (S.vorschlaege.length ? bub(`<h2>Bitte prüfen</h2>${K.vorschlagZeilen()}`) : '') + P.start() + T.start()
      + (admin() && w.length ? bub(`<h2>Warten auf Freischaltung</h2>${w.map(personZeile).join('')}`) : '') + sicherungHinweis();
  },
  menue: () => bub(zeile('geh', 'nachrichten', '💬', 'Nachrichten', 'Was sich bei deinen Terminen getan hat') + P.menue() + zeile('geh', 'einst', '⚙️', 'Einstellungen', 'Name, Telefon, Klassen, leere Tage') + zeile('geh', 'datenschutz', '🔒', 'Datenschutz', 'Was gespeichert wird und wer es sieht')
    + (admin() ? zeile('geh', 'verw', '🛠', 'Verwaltung', 'Nur für Administratoren sichtbar') : '')) + keys(btn('Abmelden', 'abmelden'), btn('Austreten und Daten löschen', 'austritt', '', 'rot')),
  datenschutz: () => bub(h1('Datenschutz') + DATENSCHUTZ),
  einst: () => bub(`${h1('Einstellungen')}<dl><div><dt>Name</dt><dd>${esc(S.ich.name)}</dd></div><div><dt>Telefon</dt><dd>${esc(S.ich.telefon)}</dd></div><div><dt>Mail</dt><dd>${esc(S.ich.mail)}</dd></div><div><dt>Klassen</dt><dd>${(S.ich.klassen || []).join(', ')}</dd></div><div><dt>Leere Tage im Kalender</dt><dd>${esc(S.ich.grundeinstellung)}</dd></div></dl>
    <p class="sm mut">Die Mailadresse lässt sich derzeit nicht ändern.</p>`) + keys(btn('Name ändern', 'aendern', 'name'), btn('Telefon ändern', 'aendern', 'telefon'), btn('Klassen ändern', 'aendern', 'klassen'), btn(S.ich.grundeinstellung === 'gesperrt' ? '⬜ Leere Tage auf frei stellen' : '⛔ Leere Tage sperren', 'grund')),
  name: () => bub(`${h1('Name ändern')}<form data-f="name" novalidate>${feld('name', 'Vor- und Nachname', S.form.name, 'autocomplete="name" maxlength="100"')}${err()}<button class="btn p">Speichern</button></form>`),
  telefon: () => bub(`${h1('Telefon ändern')}<form data-f="telefon" novalidate>${feld('telefon', 'Telefonnummer', S.form.telefon, 'type="tel" autocomplete="tel" maxlength="40"')}${err()}<button class="btn p">Speichern</button></form>`),
  klassen: () => bub(`${h1('Welche Klassen prüfst du?')}<p>Mindestens eine ist Pflicht.</p>${klWahl(S.form.klassen || [], 'klDreh')}${err()}`) + keys(btn('Speichern', 'klSpeichern', '', 'p')),
  verw: () => { const o = Object.keys(STATUS), r = ['wartend', 'aktiv', 'inaktiv', 'abgelehnt']; return bub(`${h1('Verwaltung')}<p>${o.map(s => `${STATUS[s][1].replace(/^\S+ /, '')}: <b>${S.personen.filter(p => p.status === s).length}</b>`).join('<br>')}</p>`)
    + bub(`<h2>Prüfer</h2>${[...S.personen].sort((a, b) => r.indexOf(a.status) - r.indexOf(b.status)).map(personZeile).join('')}`); },
  person: x => {
    const p = S.personen.find(q => q.person === +x); if (!p) return bub(`${h1('Nicht gefunden')}<p>Diese Person gibt es nicht mehr.</p>`);
    const [k, t] = STATUS[p.status], b = { wartend: [btn('✅ Freischalten', 'status', p.person + ',aktiv', 'p'), btn('❌ Ablehnen', 'status', p.person + ',abgelehnt', 'rot')], aktiv: [btn('⛔ Deaktivieren', 'status', p.person + ',inaktiv', 'rot')] }[p.status] || [btn('✅ Aktivieren', 'status', p.person + ',aktiv', 'p')];
    return bub(`${h1(esc(p.name))}<span class="tag ${k}">${t}</span><dl><div><dt>Telefon</dt><dd>${esc(p.telefon)}</dd></div><div><dt>Mail</dt><dd>${esc(p.mail)}</dd></div><div><dt>Klassen</dt><dd>${(p.klassen || []).join(', ')}</dd></div>${(p.rollen || []).includes('administrator') ? '<div><dt>Rolle</dt><dd>Administrator</dd></div>' : ''}</dl>`) + keys(...b);
  }
};
const sicherungHinweis = () => {
  const s = admin() && S.sicherung; if (!s || s.stand === 'ok') return '';
  return bub(`<h2>Sicherung</h2><div class="note w">${s.stand === 'nicht_eingerichtet' ? '⚠️ Die Sicherung ist noch nicht eingerichtet.' : `⚠️ ${s.zuletzt ? `Die letzte Sicherung war am ${esc(new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s.zuletzt)))}.` : 'Es gibt noch keine Sicherung.'} Bitte im Google-Konto nachsehen, ob das Skript läuft.`}</div><p class="sm mut">Nur für Administratoren sichtbar.</p>`);
};
const personZeile = p => zeile('geh', 'person/' + p.person, STATUS[p.status][1].split(' ')[0], esc(p.name), STATUS[p.status][1].replace(/^\S+ /, ''));

/* ---------- Anzeigen ---------- */
const ort = () => { const [v, x] = location.hash.slice(1).split('/'); return W[v] && (!['verw', 'person'].includes(v) || admin()) ? [v, x] : ['start']; };
let zuletzt = '';
function zeig(neuerOrt) {
  const drin = S.lage === 'drin', [v, x] = drin ? ort() : [S.lage];
  const inhalt = drin ? W[v](x) : VOR[S.lage]();
  const html = `<header class="kopf">${TESTBETRIEB ? '<div class="band">Testbetrieb, nur erfundene Personen und Termine</div>' : ''}${S.netz ? '<div class="netz" role="alert">Keine Verbindung. Was du siehst, ist vielleicht nicht mehr aktuell.</div>' : ''}
    <div>${drin && RUBRIK[v] !== v ? '<button type="button" data-a="zurueck">‹ Zurück</button>' : ''}<span class="av" aria-hidden="true">LP</span><div class="titel"><b>LP Terminbörse</b><span>${esc(new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()))}</span></div></div></header>
    <main>${S.neueVersion ? bub('<b>Es gibt eine neue Version.</b>' + btn('Jetzt laden', 'seiteNeu', '', 'p')) : ''}${inhalt}</main>
    ${drin ? K.leiste(v, x) || `<nav class="nav" aria-label="Hauptmenü">${NAV.map(n => `<button type="button" data-a="geh" data-x="${n[0]}" ${RUBRIK[v] === n[0] ? 'aria-current="page"' : ''}><span aria-hidden="true">${n[1]}</span>${n[2]}</button>`).join('')}</nav>` : ''}`;
  if (html === zuletzt) return;
  // Beim Neuzeichnen bleiben Eingaben und Cursor erhalten.
  const f = document.activeElement?.id, werte = neuerOrt ? {} : Object.fromEntries([...document.querySelectorAll('#app input:not([type=file]), #app textarea')].map(i => [i.id, i.value]));
  $('#app').innerHTML = html; zuletzt = html;
  for (const [id, w] of Object.entries(werte)) { const i = document.getElementById(id); if (i) i.value = w; }
  if (neuerOrt) { window.scrollTo(0, 0); $('#app h1')?.focus({ preventScroll: true }); } else if (f) document.getElementById(f)?.focus({ preventScroll: true });
}
const lage = l => { S.lage = l; S.err = ''; zeig(true); };
const geh = v => { S.err = ''; if (location.hash === '#' + v) zeig(true); else location.hash = v; };

/* ---------- Laden ---------- */
let laedt = null, ziel = null; // ziel: Ansicht aus einer angetippten Mitteilung, geöffnet wird sie nach dem Laden
/** Holt den Stand vom Kern. still: im Hintergrund, ohne die Ansicht zu wechseln, wenn nur das Netz fehlt. */
let nochmal = false; // während des Ladens gewechselt: danach gleich noch einmal, damit die neue Ansicht ihre Daten bekommt
function laden(still) { if (laedt) { nochmal = true; return laedt; } return laedt = ladenJetzt(still).then(async () => { while (nochmal) { nochmal = false; await ladenJetzt(true); } }).finally(() => { laedt = null; }); }
/** Nach einer Wiederherstellung gibt es neue Anmeldekonten. Der Kern verbindet die Person dann über die bestätigte Mailadresse. */
async function meinKonto() {
  try { return await befehl('mein_konto'); }
  catch (e) { if (e.art !== 'unbekannt' || S.lage === 'reg' || (await befehl('konto_verbinden')).ergebnis !== 'ok') throw e; return befehl('mein_konto'); }
}
async function ladenJetzt(still) {
  const vorher = S.lage;
  try {
    const ich = await meinKonto(); S.ich = ich;
    if (!ich.zugestimmt.includes(FASSUNG)) { S.netz = false; S.lage = 'zustimmung'; return zeig(vorher !== 'zustimmung'); }
    const aktiv = ich.status === 'aktiv';
    await Promise.all([admin() ? befehl('admin_personen').then(p => { S.personen = p; }) : (S.personen = []), admin() ? befehl('sicherung_stand').then(x => { S.sicherung = x; }) : (S.sicherung = null), aktiv ? K.holen(...ort()) : null, aktiv ? T.holen(...ort()) : null, aktiv ? P.holen(ort()[0]) : null]);
    S.netz = false; S.lage = ich.status === 'aktiv' ? 'drin' : 'nichtAktiv';
  } catch (e) { stoerung(e, still); }
  zeig(S.lage !== vorher);
  if (ziel && S.lage === 'drin') { const z = ziel; ziel = null; geh(z); }
}
function stoerung(e, still) {
  if (e.art === 'netz') { S.netz = !!S.ich; if (!S.ich && !still) S.lage = 'keinNetz'; }
  else if (e.art === 'abgemeldet') { S.ich = undefined; S.netz = false; if (S.lage !== 'code' && S.lage !== 'mail') { const g = gemerkt(); S.form = { mail: g?.mail || '' }; S.lage = g ? 'code' : 'mail'; } }
  else if (e.art === 'unbekannt') { S.ich = null; S.netz = false; if (S.lage !== 'reg') { S.reg = NEU(); S.lage = 'reg'; } }
  else if (!still) { if (S.ich) toast(e.message); else S.lage = 'keinNetz'; }
}
/** Führt etwas aus, sperrt inzwischen doppeltes Tippen und zeigt Fehler an. Nur bei bestätigtem Erfolg kommt true zurück. */
async function tue(f) {
  if (S.arbeitet) return false; S.arbeitet = true; S.err = '';
  document.querySelectorAll('#app .btn, #dlg .btn').forEach(b => { b.disabled = true; });
  try { await f(); return true; }
  catch (e) {
    if (!e.art) console.error(e);
    if (e.art === 'abgemeldet' || e.art === 'unbekannt') stoerung(e); else S.err = e.art ? e.message : 'Das hat nicht geklappt. Bitte versuch es nochmals.';
    return false;
  } finally { S.arbeitet = false; zuletzt = ''; if ($('#dlg').open) document.querySelectorAll('#dlg .btn').forEach(b => { b.disabled = false; }); zeig(); }
}
/** Befehl, der etwas ändert: Lehnt der Kern ab, wird der Grund angezeigt. */
async function aendere(name, werte) {
  const r = await befehl(name, werte);
  if (r?.ergebnis === 'fehler') throw Object.assign(new Error(grundText(r.grund)), { art: 'fehler' });
  if (r?.ergebnis !== 'ok' && r?.ergebnis !== 'frage') throw Object.assign(new Error('Unerwartete Antwort. Bitte versuch es nochmals.'), { art: 'fehler' });
  return r;
}
const fehlerZeigen = () => { if (S.err) { toast(S.err); S.err = ''; zeig(); } };

async function codeSchicken(mail) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { S.err = 'Bitte eine gültige Mailadresse eingeben.'; return zeig(); }
  S.form = { mail };
  if (await tue(() => codeAnfordern(mail))) { merke({ mail, zeit: Date.now() }); lage('code'); toast('Der Code ist unterwegs.'); }
}
async function statusSetzen(person, status, bestaetigt) {
  let r; if (!await tue(async () => { r = await aendere('admin_status', { person, status, bestaetigt }); })) return fehlerZeigen();
  const p = S.personen.find(q => q.person === person);
  if (r.ergebnis === 'frage') return frage('Es gibt noch offene Termine', `<p>${esc(p?.name)} hat ${r.anzahl === 1 ? 'einen Termin, der' : r.anzahl + ' Termine, die'} noch nicht fix ${r.anzahl === 1 ? 'ist' : 'sind'}.</p><p>Eigene Angebote werden beendet. Für zugesagte Termine wird weitergesucht. Die Kollegen werden verständigt.</p>`, 'Trotzdem fortfahren', 'Zurück', () => statusSetzen(person, status, true), true);
  await laden(); toast({ aktiv: 'Freigeschaltet.', inaktiv: 'Deaktiviert.', abgelehnt: 'Abgelehnt.' }[status]);
}

/* ---------- Knöpfe ---------- */
const A = {
  ...K.A, ...T.A, ...P.A,
  dja() { const f = dlgJa; $('#dlg').close(); f?.(); }, dnein() { const f = dlgNein; $('#dlg').close(); f?.(); },
  geh, zurueck() { if (history.length > 1 && besucht > 0) history.back(); else geh(RUBRIK[ort()[0]]); },
  hinweisWeg() { hinweisWeg = true; zeig(); $('#mail')?.focus(); },
  neuLaden: () => laden(), seiteNeu: () => (K.offen() ? frage('Ungespeicherte Änderungen', '<p>Im Kalender ist noch etwas nicht gespeichert. Beim Laden der neuen Version geht es verloren.</p>', 'Trotzdem laden', 'Zurück', () => { S.entwurf = {}; S.va = {}; location.reload(); }) : location.reload()),
  dsVor: () => lage('datenschutzVor'), mailNeu: () => lage('mail'),
  zumCode() { S.form = { mail: gemerkt()?.mail || '' }; lage(S.form.mail ? 'code' : 'mail'); },
  codeNeu: () => codeSchicken(S.form.mail),
  regAndere: raus, regNeu() { S.reg.sicher = true; zeig(true); },
  regWeiter() { if (S.reg.schritt === 2 && !S.reg.klassen.length) { S.err = grundText('klasse_fehlt'); return zeig(); } S.reg.schritt++; S.err = ''; zeig(true); },
  regZurueck() { S.reg.schritt--; S.err = ''; zeig(true); },
  regKl(k) { S.reg.klassen = klDreh(S.reg.klassen, k); S.err = ''; zeig(); },
  async zustimmen() { if (await tue(() => aendere('zustimmen', { textfassung: FASSUNG }))) await laden(); },
  regNein: () => frage('Nicht zustimmen?', '<p>Dann ist keine Teilnahme möglich. Du wirst abgemeldet, und deine Mailadresse wird innerhalb von 24 Stunden gelöscht.</p>', 'Abmelden', 'Zurück', raus),
  async regFertig(grund) {
    const { name, telefon, klassen } = S.reg;
    let weg = false;
    const ok = await tue(async () => {
      try { await aendere('anmelden', { name, telefon, klassen, grundeinstellung: grund, textfassung: FASSUNG }); }
      catch (e) { if (e.art === 'unbekannt') weg = true; else if (e.message !== grundText('schon_angemeldet')) throw e; } // schon angemeldet: die Antwort vom ersten Versuch ging verloren
    });
    if (weg) { await raus(); S.err = 'Dein Anmeldekonto gibt es nicht mehr. Bitte beginne von vorne.'; return zeig(); }
    if (ok) { S.reg = NEU(); await laden(); }
  },
  aendern(x) { S.form = { name: S.ich.name, telefon: S.ich.telefon, klassen: [...(S.ich.klassen || [])] }; geh(x); },
  klDreh(k) { S.form.klassen = klDreh(S.form.klassen, k); S.err = ''; zeig(); },
  async klSpeichern() { if (await tue(() => aendere('klassen_setzen', { klassen: S.form.klassen }))) await gespeichert(); },
  status(x) {
    const [i, s] = x.split(','), p = S.personen.find(q => q.person === +i), w = { aktiv: p.status === 'wartend' ? 'freischalten' : 'aktivieren', inaktiv: 'deaktivieren', abgelehnt: 'ablehnen' }[s];
    frage(`${esc(p.name)} ${w}?`, `<p>${s === 'aktiv' ? 'Die Person kann danach mitmachen.' : 'Die Person bekommt keine Anfragen mehr.'}</p>`, 'Ja, ' + w, 'Zurück', () => statusSetzen(+i, s, false), s !== 'aktiv');
  },
  abmelden: () => frage('Abmelden?', '<p>Für die nächste Anmeldung brauchst du wieder einen Code. Deine Daten bleiben gespeichert.</p>', 'Ja, abmelden', 'Zurück', raus),
  async austritt() {
    let t; if (!await tue(async () => { t = await befehl('meine_termine'); })) return fehlerZeigen();
    const offen = t.filter(x => ['runde1', 'runde2', 'vergeben'].includes(x.status));
    const gib = offen.filter(x => x.ich === 'abgebend').length, nimm = offen.length - gib;
    frage('Austreten und alles löschen?', `${offen.length ? `<div class="note w"><b>Achtung, noch nicht fix:</b>${gib ? `<br>Du gibst ${gib === 1 ? 'einen Termin' : gib + ' Termine'} ab. Das Angebot endet, und wer übernehmen wollte, wird verständigt. <b>Der Termin bleibt dann bei dir.</b>` : ''}${nimm ? `<br>Du hast ${nimm === 1 ? 'einen Termin' : nimm + ' Termine'} zugesagt. Dafür wird weitergesucht.` : ''}</div>` : ''}<p>Alle deine Daten werden gelöscht. Das lässt sich nicht rückgängig machen.</p><p>Willst du wieder mitmachen, muss dich ein Administrator neu zulassen.</p>`,
      'Ja, endgültig löschen', 'Zurück', async () => { if (await tue(() => aendere('austreten'))) { await raus(); toast('Deine Daten sind gelöscht.'); } else fehlerZeigen(); }, true);
  }
};
async function gespeichert() { await laden(); geh('einst'); toast('Gespeichert.'); }
async function raus() { await loesen(); await abmelden(); merke(null); Object.assign(S, LEER()); history.replaceState(null, '', location.pathname); lage('mail'); }
const F = {
  ...K.F, ...T.F,
  mail: d => codeSchicken(d.mail.trim().toLowerCase()),
  async code(d) {
    const code = d.code.replace(/\D/g, ''); if (code.length !== 6) { S.err = 'Der Code hat sechs Ziffern.'; return zeig(); }
    if (await tue(() => codePruefen(S.form.mail, code))) { merke(null); S.form = {}; S.lage = 'laden'; await laden(); }
  },
  angaben(d) { Object.assign(S.reg, { name: d.name.trim(), telefon: d.telefon.trim() }); if (!S.reg.name || !S.reg.telefon) { S.err = 'Bitte Name und Telefonnummer eingeben.'; return zeig(); } A.regWeiter(); },
  async name(d) { S.form.name = d.name; if (await tue(() => aendere('angaben_aendern', { name: d.name, telefon: null }))) await gespeichert(); },
  async telefon(d) { S.form.telefon = d.telefon; if (await tue(() => aendere('angaben_aendern', { name: null, telefon: d.telefon }))) await gespeichert(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]?.(b.dataset.x); });
document.addEventListener('submit', e => { e.preventDefault(); if (!S.arbeitet) F[e.target.dataset.f]?.(Object.fromEntries(new FormData(e.target))); });
let besucht = 0;
addEventListener('beforeunload', e => { if (K.offen()) e.preventDefault(); });
/** Adresse aus einer angetippten Mitteilung: Ziel merken, Antippen quittieren, Adresse aufräumen. */
function ausMitteilung() {
  const m = /^#m=([^&]*)(?:&k=([0-9a-f-]{36}))?$/.exec(location.hash); if (!m) return false;
  history.replaceState(null, '', location.pathname); ziel = m[1] || 'start';
  if (m[2]) anSW({ geoeffnet: m[2] });
  return true;
}
addEventListener('hashchange', () => { besucht++; if (ausMitteilung()) return void laden(true); if ($('#dlg').open) $('#dlg').close(); S.err = ''; const v = ort()[0]; if (S.ich && ['name', 'telefon', 'klassen'].includes(v) && !S.form[v]) S.form = { name: S.ich.name, telefon: S.ich.telefon, klassen: [...(S.ich.klassen || [])] }; zeig(true); if (S.ich && (K.RUBRIK[v] || T.RUBRIK[v] || P.RUBRIK[v] || v === 'start')) laden(true); });

/* ---------- Start ---------- */
// Bei offener App alle 20 Sekunden nachsehen, dazu beim Zurückkehren und wenn das Netz wieder da ist.
const nachsehen = () => { if (document.visibilityState === 'visible' && !S.arbeitet && S.ich) laden(true); };
setInterval(nachsehen, 20000); addEventListener('offline', nachsehen); document.addEventListener('visibilitychange', nachsehen); addEventListener('online', () => (S.lage === 'keinNetz' ? laden() : nachsehen()));
const anSW = d => navigator.serviceWorker?.ready.then(r => r.active.postMessage(d)).catch(() => { /* geht auch ohne */ });
if (!ausMitteilung()) { history.replaceState(null, '', location.pathname); anSW({ app: 'neu' }); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') anSW({ app: 'vorne' }); });
laden();
if ('serviceWorker' in navigator) {
  const war = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('message', e => { if (typeof e.data?.ziel === 'string') { ziel = e.data.ziel; laden(true); } });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (war) { S.neueVersion = true; zeig(); } });
  navigator.serviceWorker.register('sw.js', { scope: './' }).then(r => { // Auch eine lange offene Seite soll von einer neuen Version erfahren.
    const pruefe = () => { if (document.visibilityState === 'visible') r.update().catch(() => { /* kein Netz */ }); };
    setInterval(pruefe, 5 * 60000); document.addEventListener('visibilitychange', pruefe);
  }).catch(() => { /* geht auch ohne */ });
}
