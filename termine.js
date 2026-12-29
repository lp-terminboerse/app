// Abgeben, Übernehmen, Meldung ans Verkehrsamt. Was erlaubt ist und was als Nächstes gefragt wird, sagt der Kern.
import { befehl } from './kern.js';
import { KERN } from './config.js';
import { heute, plus, wochentag, kurz, lang, WT } from './tage.js';

const LAEUFT = ['runde1', 'runde2', 'vergeben'];
const KOMM = { bekannt: 'bekannt', nicht_bekannt: 'noch nicht bekannt', keine_angabe: 'noch nicht eingeteilt' };
const VORAUS = 62; // so viele Tage stehen auf „Start“ und zur Auswahl

/* ---------- Texte zum Weitergeben, wie im Bot ---------- */
const punkt = d => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
export const vaMail = (t, ich) => ({ cc: t.partner.mail, betreff: 'Prüfertausch am ' + punkt(t.datum),
  text: `Sehr geehrte Damen und Herren,\n\nmeinen Prüfungstermin am ${WT[wochentag(t.datum) - 1]}, ${punkt(t.datum)} übernimmt ${t.partner.name}.\n\nMit freundlichen Grüßen\n${ich.name}` });
const ohneAB = k => (k || []).filter(q => q !== 'A' && q !== 'B');
export function verteilerMail(t, ich) {
  const bekannt = t.kommission === 'bekannt', w = WT[wochentag(t.datum) - 1], kl = bekannt && ohneAB(t.klassen).length ? t.klassen.join(', ') : '', mehr = t.kommission === 'nicht_bekannt' ? ohneAB(ich.klassen) : [];
  return { betreff: `Abgabe Lenkerprüfung ${w.slice(0, 2)} ${punkt(t.datum)}${kl ? ', Klassen ' + kl : ''}`,
    text: `Liebe Kolleginnen und Kollegen,\n\nkönnte jemand ${bekannt ? 'krankheitsbedingt ' : ''}meinen Prüfungstermin am ${w}, ${punkt(t.datum)}${kl ? ` (Klassen ${kl})` : ''} übernehmen?${mehr.length ? `\nEs könnte eine Kommission mit ${mehr.join(', ')} sein.` : ''}\n\nDanke und liebe Grüße\n${ich.name}` };
}
const enc = s => encodeURIComponent(String(s).replace(/\r?\n/g, '\r\n'));
export const mailto = (an, m) => `mailto:${encodeURIComponent(an || '').replace(/%40/g, '@')}?${m.cc ? `cc=${encodeURIComponent(m.cc).replace(/%40/g, '@')}&` : ''}subject=${enc(m.betreff)}&body=${enc(m.text)}`;

const utc = x => new Date(x).toISOString().replace(/[-:]|\.\d+/g, '');
/** Am iPhone trägt nur Safari Termine ein, und nur von einem Server. Im Link stehen Beginn und Ende, sonst nichts. */
export const kalenderLink = t => `${KERN}/functions/v1/kalender?von=${utc(t.beginn)}&bis=${utc(t.ende)}&forceFunctionRegion=eu-central-1`;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Kalendereintrag nach dem üblichen Standard (iCalendar), Zeilen höchstens 75 Byte. */
export function kalenderDatei(t, jetzt = new Date()) {
  const sauber = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const text = `Übernommen${t.partner ? ' von ' + t.partner.name : ''} über die LP Terminbörse.${t.klassen ? '\nKlassen: ' + t.klassen.join(', ') : ''}${t.hinweise ? '\nHinweise: ' + t.hinweise : ''}`;
  const falte = z => { let aus = '', n = 0; for (const c of z) { const b = new TextEncoder().encode(c).length; if (n + b > 74) { aus += '\r\n '; n = 1; } aus += c; n += b; } return aus; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LP Terminboerse//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:web-${t.angebot}@lp-terminboerse`, 'DTSTAMP:' + utc(jetzt),
    'DTSTART:' + utc(t.beginn), 'DTEND:' + utc(t.ende), 'SUMMARY:Lenkerprüfung', 'DESCRIPTION:' + sauber(text), 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR'].map(falte).join('\r\n') + '\r\n';
}

export function termine({ S, bub, keys, btn, h1, err, esc, zeile, zeig, geh, tue, aendere, toast, frage, laden, fehlerZeigen }) {
  const uhr = x => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit' }).format(new Date(x));
  const zeiten = t => `${t.von} bis ${t.bis} Uhr`, tagUndZeit = t => `<p class="big">${lang(t.datum)}</p><p>${zeiten(t)}</p>`;
  const wann = x => { const d = heute(new Date(x)); return `${d === heute() ? '' : d === plus(heute(), 1) ? 'morgen, ' : kurz(d) + ', '}${uhr(x)} Uhr`; };
  const finde = id => S.termine.find(t => t.angebot === +id), nah = d => (d === heute() ? ' (heute)' : d === plus(heute(), 1) ? ' (morgen)' : '');
  const laufend = d => S.termine.find(t => t.datum === d && t.ich === 'abgebend' && LAEUFT.includes(t.status));
  const weiter = btn('Zum Start', 'geh', 'start', 'p');
  const link = (href, t, c = '') => `<a class="btn ${c}" href="${esc(href)}">${t}</a>`, tel = (n, t, c) => link('tel:' + n.replace(/[^\d+]/g, ''), '📞 ' + t, c);
  const vaTel = () => (S.amt.telefon || '').split(',').map(n => n.trim()).filter(Boolean).map(n => tel(n, `Verkehrsamt <span class="nw">${esc(n)}</span>`)).join('') || '<p class="sm mut">Die Telefonnummer des Verkehrsamts ist noch nicht eingetragen.</p>';
  const kontakt = p => (p ? `<dl><div><dt>Name</dt><dd>${esc(p.name)}</dd></div><div><dt>Telefon</dt><dd>${esc(p.telefon)}</dd></div><div><dt>Mail</dt><dd>${esc(p.mail)}</dd></div></dl>` : '<p>Die Person ist nicht mehr dabei.</p>');
  const angaben = t => (t.klassen?.length ? `<p><b>Zugeteilte Klassen:</b> ${esc(t.klassen.join(', '))}</p>` : '') + (t.hinweise ? `<p><b>Hinweise:</b> ${esc(t.hinweise)}</p>` : '');
  const GRUND_NOETIG = '<div class="note w"><b>Dringlicher Grund nötig:</b> Ist die Kommission bekannt, verlangt das Verkehrsamt einen dringlichen Grund, zum Beispiel Krankheit. Er geht nur das Verkehrsamt etwas an, hier trägst du ihn nicht ein.</div>';
  const vorlage = m => `<details><summary>Text ansehen oder kopieren</summary><div class="mail">Betreff: ${esc(m.betreff)}\n\n${esc(m.text)}</div></details>`;
  const verteiler = t => { const m = verteilerMail(t, S.ich); return bub(`<h2>Großer Mailverteiler</h2><p>Du kannst die Kollegen auch direkt fragen. Die Mail ist vorbereitet, <b>die Empfänger trägst du selbst ein</b>.</p>${link(mailto('', m), '✉️ Mail an die Kollegen öffnen')}${vorlage(m)}`); };

  async function holen(v) {
    const h = heute(), viel = ['start', 'abgeben'].includes(v);
    await Promise.all([befehl('meine_anfragen').then(r => { S.anfragen = r; }), befehl('meine_termine').then(r => { S.termine = r; }),
      viel ? befehl('mein_kalender', { von: h, bis: plus(h, VORAUS) }).then(r => { S.meine = r.filter(q => ['eingeteilt', 'boersentermin', 'noch_nicht_fix'].includes(q.zustand)); }) : (S.meine = null),
      ['start', 'nachrichten', 'termin'].includes(v) ? befehl('meine_nachrichten').then(r => { S.nachrichten = r; }) : null,
      S.amt.geladen && v !== 'termin' ? null : befehl('va_kontakt').then(r => { S.amt = { ...r, geladen: true }; })]);
  }

  /* ---------- Nachrichten ---------- */
  const NACHRICHT = {
    anfrage: () => ['📩', 'Kannst du übernehmen?'], anfrage_erledigt: d => ['📩', d.warum === 'passt_nicht_mehr' ? 'Anfrage geschlossen, der Tag passt bei dir nicht mehr' : 'Anfrage erledigt, du musst nichts tun'],
    frist_abgelaufen: () => ['🕐', 'Die Antwortzeit ist abgelaufen, der Nächste wird gefragt'], zusage_gespeichert: () => ['⏳', 'Deine Zusage ist gespeichert, noch nicht fix'],
    jemand_uebernimmt: () => ['⏳', 'Jemand übernimmt. Bitte das Verkehrsamt informieren'], termin_fix: () => ['📌', 'Der Termin ist fix, du übernimmst'], abgabe_fix: () => ['✅', 'Deine Abgabe ist fix'],
    zusage_abgebrochen: d => ['❌', `Abgebrochen, du musst nicht prüfen.${d.grund ? ` Grund: ${esc(d.grund)}` : ''}${d.wieder_verfuegbar ? ' Dein ✅ ist wieder eingetragen.' : ''}`],
    runde2_beginnt: () => ['🕐', 'Runde 2: Jetzt werden alle gefragt, die nicht gesperrt oder eingeteilt sind'], derzeit_niemand_frei: () => ['🕐', 'Derzeit ist niemand frei. Die Suche läuft weiter'],
    erinnerung_niemand_gefunden: () => ['⚠️', 'Noch niemand gefunden. Versuch es auch über den Mailverteiler'], mailverteiler_anbieten: () => ['✉️', 'Alle sind gefragt. Versuch es auch über den Mailverteiler'],
    niemand_gefunden: () => ['⚠️', 'Niemand gefunden, die Suche ist zu Ende. Der Termin bleibt bei dir'], erinnerung_va_informieren: () => ['⏰', 'Ist das Verkehrsamt schon informiert?'],
    uebernehmender_ausgeschieden: () => ['⚠️', 'Der Kollege ist nicht mehr dabei. Es wird weitergesucht'], abgebender_ausgeschieden: () => ['⚠️', 'Der Kollege ist nicht mehr dabei. Der Termin kommt nicht zustande'],
    erinnerung_einteilung: () => ['📍', 'Bitte trag deine VA-Einteilung für den nächsten Monat ein'], zugang_aktiv: () => ['👋', 'Du bist freigeschaltet'],
    neue_anmeldung: () => ['👤', 'Jemand wartet auf Freischaltung'], fehler: () => ['🛠', 'Im Betrieb ist ein Fehler aufgetreten'], kontaktweg_gestoert: () => ['🛠', 'Bei einer Person kommen Nachrichten nicht an']
  };
  const nachricht = n => {
    const [i, t] = (NACHRICHT[n.anlass] || (() => ['ℹ️', 'Neue Nachricht']))(n.daten || {}), tag = n.datum || n.daten?.datum;
    const ziel = n.angebot && finde(n.angebot) ? 'termin/' + n.angebot : S.anfragen.some(q => q.angebot === n.angebot) ? 'anfrage/' + n.angebot : '', titel = tag ? kurz(tag) : 'LP Terminbörse', zeit = `${heute(new Date(n.erstellt_am)) === heute() ? 'heute' : kurz(heute(new Date(n.erstellt_am)))}, ${uhr(n.erstellt_am)} Uhr`;
    return ziel ? zeile('geh', ziel, i, titel, `${t}<br>${zeit}`) : `<div class="zeile"><span aria-hidden="true">${i}</span><span><b>${titel}</b><span class="sm mut">${t}<br>${zeit}</span></span></div>`;
  };
  // Auf „Start“ nur, was dort sonst nirgends steht, und nur von den letzten zwei Tagen.
  const NEU = ['anfrage_erledigt', 'frist_abgelaufen', 'termin_fix', 'abgabe_fix', 'zusage_abgebrochen', 'erinnerung_niemand_gefunden', 'mailverteiler_anbieten', 'niemand_gefunden', 'erinnerung_va_informieren', 'uebernehmender_ausgeschieden', 'abgebender_ausgeschieden', 'erinnerung_einteilung', 'fehler', 'kontaktweg_gestoert'];
  const neues = () => S.nachrichten.filter(n => NEU.includes(n.anlass) && Date.now() - new Date(n.erstellt_am) < 48 * 36e5).slice(0, 3);

  /* ---------- Start ---------- */
  const STATUS = { runde1: ['', '🕐 Suche läuft'], runde2: ['', '🕐 Suche läuft'], vergeben: ['w', '⏳ noch nicht fix'], fix: ['v', '✅ fix'], abgelaufen: ['s', '⚠️ niemand gefunden'] };
  const status = t => { const [c, x] = STATUS[t.status]; return `<span class="tag ${c}">${t.status === 'vergeben' && t.ich === 'abgebend' ? '⏳ Zusage da, jetzt melden' : x}</span>`; };
  const frist = a => (a.frist ? `<span class="tag w">🕐 antworten bis ${wann(a.frist)}</span>` : '<span class="tag">Wer zuerst zusagt, übernimmt</span>');
  function start() {
    const h = heute(), offen = S.termine.filter(t => t.datum >= h && (LAEUFT.includes(t.status) || (t.status === 'abgelaufen' && t.ich === 'abgebend' && !S.termine.some(q => q.datum === t.datum && q.angebot > t.angebot))));
    const teil = (t, l, leer) => (l.length || leer ? bub(`<h2>${t}</h2>${l.join('') || `<p class="mut">${leer}</p>`}`) : '');
    const naechste = (S.meine || []).filter(q => q.zustand !== 'noch_nicht_fix').slice(0, 5).map(q => { const t = S.termine.find(x => x.datum === q.datum && x.noch); return zeile(t ? 'geh' : 'zumTag', t ? 'termin/' + t.angebot : q.datum, q.zustand === 'boersentermin' ? '📌' : '📍', kurz(q.datum) + nah(q.datum), laufend(q.datum) ? 'Du suchst gerade Ersatz' : q.zustand === 'boersentermin' ? 'Börsentermin' : 'eingeteilt'); });
    return teil('Anfragen an dich', S.anfragen.map(a => zeile('geh', 'anfrage/' + a.angebot, '📩', kurz(a.datum) + nah(a.datum), `Ein Kollege sucht Ersatz<br>${frist(a)}`)), 'Gerade keine offenen Anfragen.')
      + teil('Läuft gerade', offen.map(t => zeile('geh', 'termin/' + t.angebot, t.ich === 'abgebend' ? '➡️' : '📥', kurz(t.datum) + nah(t.datum), `${t.ich === 'abgebend' ? 'Du gibst ab' : 'Du übernimmst'}<br>${status(t)}`)))
      + teil('Neuigkeiten', neues().map(nachricht)) + teil('Deine nächsten Termine', naechste, S.meine ? 'Keine Termine eingetragen.' : 'Einen Moment …');
  }

  /* ---------- Ansichten ---------- */
  function fragen() { // Schritte beim Abgeben. Welcher dran ist, steht in der Antwort des Kerns.
    const g = S.abg, tag = `<p class="big">${lang(g.datum)}</p>`, r = g.antwort, zurueck = btn('Zurück', 'abgZurueck');
    if (!r) return bub(`${h1('Termin abgeben')}${tag}${S.err ? err() : '<p class="mut">Einen Moment …</p>'}`) + (S.err ? keys(btn('Nochmals versuchen', 'abgNochmal', '', 'p'), btn('Anderen Tag wählen', 'geh', 'abgeben')) : '');
    if (r.grund === 'bist_du_eingeteilt') return bub(`${h1('Bist du an diesem Tag eingeteilt?')}${tag}<p>Der Tag steht in deinem Kalender noch nicht als eingeteilt.</p>${err()}`) + keys(btn('Ja, eintragen und abgeben', 'abgAntwort', 'eingeteilt_bestaetigt,ja', 'p'), btn('Nein, zurück', 'geh', 'abgeben'));
    if (r.grund === 'ist_die_kommission_bekannt') return bub(`${h1('Kennst du deine Kommission schon?')}${tag}<p>Das Verkehrsamt hat für diesen Tag schon eingeteilt. „Bekannt“ heißt: Du weißt, welche Klassen du prüfst.</p>${err()}`) + keys(btn('Ja, ist bekannt', 'abgAntwort', 'kommission,bekannt', 'p'), btn('Nein, noch nicht', 'abgAntwort', 'kommission,nicht_bekannt'), zurueck);
    if (r.grund === 'welche_klassen') return bub(`${h1('Welche Klassen sind dir zugeteilt?')}${tag}<p>Gefragt werden nur Kollegen, die alle diese Klassen prüfen.</p><div class="two">${(S.ich.klassen || []).map(k => `<button type="button" class="btn" data-a="abgKl" data-x="${esc(k)}" aria-pressed="${g.klassen.includes(k)}">${g.klassen.includes(k) ? '✅ ' : ''}Klasse ${esc(k)}</button>`).join('')}</div>
      <form data-f="abgKlassen" novalidate><div><label for="hin">Sonstige Hinweise (freiwillig)</label><textarea id="hin" name="hin" rows="3" maxlength="500">${esc(g.hinweise)}</textarea><p class="sm mut">Bitte keine Fahrschule, keine Namen, keine Kandidaten- und keine Gesundheitsdaten.</p></div>${GRUND_NOETIG}${err()}<button class="btn p">Weiter</button></form>`) + keys(zurueck);
    return bub(`${h1('Stimmt alles?')}<dl><div><dt>Du gibst ab</dt><dd>${lang(g.datum)}</dd></div><div><dt>Prüfungszeit</dt><dd>${zeiten(r)}</dd></div><div><dt>Kommission</dt><dd>${KOMM[r.kommission]}</dd></div>${r.klassen?.length ? `<div><dt>${r.kommission === 'bekannt' ? 'Zugeteilte Klassen' : 'Deine Klassen'}</dt><dd>${esc(r.klassen.join(', '))}</dd></div>` : ''}${r.hinweise ? `<div><dt>Hinweise</dt><dd>${esc(r.hinweise)}</dd></div>` : ''}<div><dt>Gesucht wird bis</dt><dd>${kurz(heute(new Date(r.ende_suche)))}, ${uhr(r.ende_suche)} Uhr</dd></div></dl>
      <p class="note">Zuerst werden Kollegen gefragt, die an dem Tag verfügbar sind, danach alle Übrigen, die passen.${r.nachtruhe ? ' In der Nacht wird niemand gestört, die Suche beginnt um 6 Uhr.' : ''} Der Termin bleibt bei dir, bis das Verkehrsamt informiert ist.</p>${err()}`) + keys(btn('➡️ Suche starten', 'abgLos', '', 'p'), zurueck);
  }
  const W = {
    abgeben: () => {
      const l = (S.meine || []).filter(q => q.zustand !== 'noch_nicht_fix' && !laufend(q.datum)), fertig = S.termine.filter(t => t.ich === 'abgebend' && t.status === 'fix' && t.datum >= heute());
      return bub(`${h1('Welchen Termin gibst du ab?')}${l.map(q => zeile('abgTag', q.datum, q.zustand === 'boersentermin' ? '📌' : '📍', kurz(q.datum) + nah(q.datum), q.zustand === 'boersentermin' ? 'Börsentermin' : 'eingeteilt')).join('') || `<p class="mut">${S.meine ? 'Im Kalender steht gerade kein Termin, den du abgeben kannst.' : 'Einen Moment …'}</p>`}`)
        + bub(`<h2>Anderer Tag</h2><form data-f="abgDatum" novalidate><div><label for="abgd">Für Termine, die noch nicht im Kalender stehen</label><input type="date" id="abgd" name="abgd" min="${heute()}"></div>${err()}<button class="btn">Weiter</button></form>`)
        + (fertig.length ? bub(`<h2>Schon abgegeben</h2>${fertig.map(t => zeile('geh', 'termin/' + t.angebot, '✅', kurz(t.datum), 'fix')).join('')}`) : '');
    },
    abg: () => (S.abg ? fragen() : W.abgeben()),
    anfrage: x => {
      const a = S.anfragen.find(q => q.angebot === +x); if (!a) return bub(`${h1('Anfrage geschlossen')}<p>Diese Anfrage ist nicht mehr offen. Du musst nichts tun.</p>`) + keys(weiter);
      return bub(`${h1('Kannst du übernehmen?')}${tagUndZeit(a)}${a.kommission === 'keine_angabe' ? '<p>Das Verkehrsamt hat für diesen Tag noch nicht eingeteilt.</p>' : a.kommission === 'nicht_bekannt' ? '<p>Die Kommission ist noch nicht bekannt.</p>' : ''}${angaben(a)}
        ${a.fehlende_klassen?.length ? `<div class="note w">Der Kollege prüft auch Klasse <b>${esc(a.fehlende_klassen.join(', '))}</b>, die bei dir nicht eingetragen ist. Die Kommission könnte diese Klasse enthalten.</div>` : ''}
        <p>${a.frist ? `🕐 Bitte antworte bis <b>${wann(a.frist)}</b>. Danach wird der Nächste gefragt.` : '🕐 Mehrere Kollegen sind gefragt. Wer zuerst zusagt, übernimmt.'}</p>${err()}`) + keys(btn('✅ Übernehmen', 'zusagen', a.angebot, 'p'), btn('❌ Kann nicht', 'kannNicht', a.angebot));
    },
    termin: x => {
      const t = finde(x); if (!t) { // Nach einem Abbruch ist der Termin weg. Warum, steht in der Nachricht dazu.
        const n = S.nachrichten.find(q => q.angebot === +x && q.anlass === 'zusage_abgebrochen'); if (!n) return bub(`${h1('Nicht mehr aktuell')}<p>Dieser Termin ist nicht mehr bei dir.</p>`) + keys(weiter);
        return bub(`${h1('Der Kollege hat abgebrochen')}<p class="big">${lang(n.datum)}</p><div class="note w"><b>Du musst nicht prüfen.</b> Der Termin ist nicht mehr bei dir.</div>${n.daten?.grund ? `<p><b>Grund:</b> ${esc(n.daten.grund)}</p>` : ''}${n.daten?.wieder_verfuegbar ? '<p>Dein ✅ ist im Kalender wieder eingetragen.</p>' : ''}`) + keys(weiter);
      }
      const gebe = t.ich === 'abgebend', wer = esc(t.partner?.name || 'Ein Kollege');
      if (['runde1', 'runde2'].includes(t.status)) return bub(`${h1('Suche läuft')}${tagUndZeit(t)}${angaben(t)}<p class="note">🕐 ${t.status === 'runde1' ? '<b>Runde 1:</b> Wer an dem Tag verfügbar ist, wird einzeln gefragt.' : '<b>Runde 2:</b> Gefragt werden alle, die nicht gesperrt oder eingeteilt sind.'} Gesucht wird bis ${kurz(heute(new Date(t.ende_suche)))}, ${uhr(t.ende_suche)} Uhr.</p><p>Bis das Verkehrsamt informiert ist, bleibt der Termin bei dir.</p>`) + verteiler(t) + keys(btn('Angebot zurückziehen', 'zurueckziehen', t.angebot, 'rot'));
      if (t.status === 'zurueckgezogen') return bub(`${h1('Die Suche ist beendet')}${tagUndZeit(t)}<p>Der Termin bleibt bei dir.</p>`) + keys(weiter);
      if (t.status === 'abgelaufen') return bub(`${h1('Niemand hat zugesagt')}${tagUndZeit(t)}<div class="note w"><b>Die Suche ist zu Ende.</b> Der Termin bleibt bei dir. Kümmere dich bitte selbst um Ersatz oder ruf beim Verkehrsamt an.</div>${vaTel()}`) + verteiler(t) + keys(weiter);
      if (t.status === 'vergeben') {
        const telefon = t.meldeweg === 'telefon' || !t.mail_moeglich, m = gebe && !telefon && t.partner ? vaMail(t, S.ich) : null;
        return bub(`${h1(gebe ? wer + ' übernimmt' : 'Danke, du übernimmst')}${tagUndZeit(t)}${angaben(t)}<div class="note w"><b>⏳ Noch nicht fix.</b> ${telefon && t.meldeweg === 'mail' ? (gebe ? 'Mails nimmt das Verkehrsamt für diesen Tag nicht mehr an. Hast du noch keine geschickt, ruf bitte dort an.' : `${wer} informiert das Verkehrsamt.`) : telefon ? 'Macht euch aus, wer beim Verkehrsamt anruft. Mails nimmt es für diesen Tag nicht mehr an.' : gebe ? 'Bitte melde es jetzt dem Verkehrsamt.' : `${wer} informiert das Verkehrsamt. Du musst nichts tun.`}</div>${gebe && t.kommission === 'bekannt' ? GRUND_NOETIG : ''}`)
          + bub(`<h2>${gebe ? 'Dein Kollege' : 'Von wem'}</h2>${kontakt(t.partner)}${t.partner ? tel(t.partner.telefon, 'Anrufen') : ''}`) + (telefon && t.ich_kann_bestaetigen ? bub(`<h2>Verkehrsamt</h2>${vaTel()}`) : '')
          + (m ? bub(`<h2>1. Mail ans Verkehrsamt</h2><p>Sie ist fertig ausgefüllt, ${wer} bekommt eine Kopie. <b>Abschicken musst du sie selbst.</b></p>${S.amt.mail ? '' : '<p class="sm mut">Die Mailadresse des Verkehrsamts ist noch nicht eingetragen.</p>'}${link(mailto(S.amt.mail, m), '✉️ Mail öffnen', 'p')}${vorlage(m)}`) : '')
          + (t.ich_kann_bestaetigen ? bub(`<h2>${m ? '2. Danach bestätigen' : 'Danach bestätigen'}</h2><p>Erst damit ist der Termin fix.</p>${btn('✅ Verkehrsamt ist informiert', 'vaFrage', t.angebot, 'p')}`) : '') + (gebe ? keys(btn('Abbrechen, mit Grund', 'geh', 'abbruch/' + t.angebot, 'rot')) : '');
      }
      if (gebe) return bub(`${h1('Erledigt, der Termin ist fix')}${tagUndZeit(t)}<div class="note v">✅ <b>${wer}</b> übernimmt.</div>${t.tag_frei ? '<p>Der Tag ist in deinem Kalender jetzt frei. Du könntest dafür Anfragen bekommen.</p>' : ''}`) + bub(`<h2>Dein Kollege</h2>${kontakt(t.partner)}`) + keys(t.tag_frei ? btn('⛔ Diesen Tag sperren', 'tagSperren', t.datum) : '', weiter);
      if (!t.noch) return bub(`${h1('Diesen Termin hast du nicht mehr')}${tagUndZeit(t)}`) + keys(weiter);
      return bub(`${h1('Der Termin ist fix')}${tagUndZeit(t)}${angaben(t)}<div class="note v">📌 Das Verkehrsamt ist informiert. Der Termin steht als Börsentermin in deinem Kalender.</div>`) + keys(iphone() ? `<a class="btn p" href="${esc(kalenderLink(t))}" target="_blank" rel="noopener noreferrer">📅 In Handy-Kalender eintragen</a>` : btn('📅 In Handy-Kalender eintragen', 'ics', t.angebot, 'p'), iphone() ? '<p class="sm mut">Dein iPhone fragt nach, ob es die Kalendereinladung anzeigen darf. Tippe auf „Zulassen“.</p>' : '')
        + bub(`<h2>Übernommen von</h2>${kontakt(t.partner)}`) + (t.datum >= heute() && !laufend(t.datum) ? keys(btn('➡️ Weitergeben', 'abgTag', t.datum), btn('Habe ich nicht mehr', 'nichtMehr', t.angebot)) : laufend(t.datum) ? keys(btn('Du suchst gerade Ersatz', 'geh', 'termin/' + laufend(t.datum).angebot)) : '');
    },
    abbruch: x => {
      const t = finde(x); if (!t || t.status !== 'vergeben' || t.ich !== 'abgebend') return W.termin(x); const wer = esc(t.partner?.name || 'Der Kollege');
      return bub(`${h1('Warum brichst du ab?')}<p class="big">${lang(t.datum)}</p><p>${wer} hat schon zugesagt und bekommt deinen Grund zu lesen.</p><div><label for="gru">Grund (Pflicht)</label><textarea id="gru" rows="3" maxlength="500"></textarea><p class="sm mut">Zum Beispiel: Ich kann den Termin doch selbst machen. Bitte keine Gesundheitsdaten.</p></div>${err()}`)
        + keys(btn('Abbrechen und weitersuchen', 'abbrechen', t.angebot + ',ja', 'rot'), btn('Abbrechen und Termin behalten', 'abbrechen', t.angebot + ',nein', 'rot'), btn('Doch nicht abbrechen', 'geh', 'termin/' + t.angebot));
    },
    nachrichten: () => bub(`${h1('Nachrichten')}${S.nachrichten.map(nachricht).join('') || '<p class="mut">Noch keine Nachrichten.</p>'}`)
  };

  /* ---------- Ablauf ---------- */
  const werte = g => ({ datum: g.datum, kommission: g.kommission, klassen: g.klassen.length ? g.klassen : null, hinweise: g.hinweise || null, eingeteilt_bestaetigt: g.eingeteilt_bestaetigt });
  /** Fragt den Kern, was noch fehlt. Er speichert dabei nichts. */
  async function vorschau(g) {
    let r; if (!await tue(async () => { r = await aendere('abgeben_vorschau', werte(g)); })) return false;
    S.abg = { ...g, antwort: r, davor: [...(g.davor || []), S.abg].filter(q => q?.antwort) }; zeig(true); return true;
  }
  /** Ein Befehl an den Kern. Ging nur die Antwort verloren, zeigt der neu geholte Stand, ob er doch gewirkt hat. */
  async function sicher(name, w, gewirkt) {
    let r; if (await tue(async () => { r = await aendere(name, w); })) { await laden(true); return r; }
    const text = S.err; await laden(true); const da = !S.netz && gewirkt?.(); if (da) { S.err = ''; return { ergebnis: 'ok', nachgesehen: da }; }
    S.err = text; fehlerZeigen(); return null;
  }
  async function zusagen(id, frei) {
    const r = await sicher('zusagen', { angebot: +id, frei_bestaetigt: frei }, () => finde(id)?.ich === 'uebernehmend'); if (!r) return;
    if (r.grund === 'bist_du_frei') { const a = S.anfragen.find(q => q.angebot === +id); return a && frage('Bist du an dem Tag frei?', `<p class="big">${lang(a.datum)}</p><p>Deine VA-Einteilung für diesen Monat ist noch nicht eingetragen. Sieh bitte nach, ob du dort nicht selbst eingeteilt bist.</p>`, 'Ja, ich bin frei', 'Zurück', () => zusagen(id, true)); }
    geh('termin/' + id); toast('Deine Zusage ist gespeichert.');
  }
  async function kannNicht(id, danach) {
    const r = await sicher('kann_nicht', { angebot: +id, danach }, () => !S.anfragen.some(q => q.angebot === +id)); if (!r) return;
    geh('start'); toast(r.nachgesehen ? 'Die Anfrage ist geschlossen.' : 'Danke für die Antwort. Ablehnen hat für dich keinen Nachteil.');
  }
  const A = {
    zumTag(d) { S.tag = d; geh('kalender/' + d.slice(0, 7)); },
    async abgTag(d) { S.err = ''; S.abg = { datum: d, kommission: null, klassen: [], hinweise: '', eingeteilt_bestaetigt: false }; geh('abg'); await vorschau(S.abg); },
    abgNochmal: () => vorschau(S.abg),
    abgAntwort(x) { const [k, w] = x.split(','); return vorschau({ ...S.abg, [k]: w === 'ja' ? true : w }); },
    abgKl(k) { S.abg.klassen = (S.ich.klassen || []).filter(q => (q === k) !== S.abg.klassen.includes(q)); S.err = ''; zeig(); },
    abgZurueck() { const g = S.abg; S.err = ''; if (!g.davor?.length) return geh('abgeben'); S.abg = g.davor.at(-1); zeig(true); },
    async abgLos() {
      const g = S.abg, r = await sicher('abgeben', werte(g), () => laufend(g.datum)?.angebot); if (!r) return;
      if (r.ergebnis === 'frage') { S.abg = { ...g, antwort: r }; return zeig(true); } // inzwischen eingeteilt, der Kern will mehr wissen
      S.abg = null; history.replaceState(null, '', '#abgeben'); geh('termin/' + (r.nachgesehen || r.angebot));
      toast(r.derzeit_niemand_passend ? 'Die Suche ist gestartet. Derzeit passt niemand, versuch es auch über den Mailverteiler.' : 'Die Suche ist gestartet.');
    },
    zusagen(id) { const a = S.anfragen.find(q => q.angebot === +id); if (a) frage('Termin wirklich übernehmen?', `${tagUndZeit(a)}<p>Danach seht ihr beide die Kontaktdaten des anderen.</p>`, 'Ja, übernehmen', 'Zurück', () => zusagen(id, false)); },
    async kannNicht(id) {
      const a = S.anfragen.find(q => q.angebot === +id); if (!a) return; let z = 'frei';
      if (!await tue(async () => { z = (await befehl('mein_kalender', { von: a.datum, bis: a.datum }))[0].zustand; })) return fehlerZeigen();
      frage('Was soll mit dem Tag passieren?', `<p>${lang(a.datum)}</p>${z === 'verfuegbar' ? btn('✅ Verfügbar lassen', 'kn', id + ',') : ''}${btn('⬜ Frei lassen', 'kn', id + (z === 'verfuegbar' ? ',frei' : ','))}`, '⛔ Tag sperren', 'Zurück zur Anfrage', () => kannNicht(id, 'gesperrt'), true);
    },
    kn(x) { const [id, d] = x.split(','); document.querySelector('#dlg').close(); return kannNicht(id, d || null); },
    zurueckziehen(id) { const t = finde(id); frage('Angebot zurückziehen?', `<p class="big">${lang(t.datum)}</p><p>Die Suche endet, alle offenen Anfragen werden geschlossen. Der Termin bleibt bei dir.</p>`, 'Ja, zurückziehen', 'Weitersuchen', async () => { if (await sicher('zurueckziehen', { angebot: +id }, () => finde(id)?.status === 'zurueckgezogen')) { geh('start'); toast('Zurückgezogen. Der Termin bleibt bei dir.'); } }, true); },
    vaFrage(id) { const t = finde(id); frage('Ist das Verkehrsamt wirklich informiert?', `<p class="big">${lang(t.datum)}</p><p>${t.meldeweg === 'mail' ? 'Hast du die Mail abgeschickt oder dort angerufen?' : 'Hat einer von euch dort angerufen?'} Danach ist der Termin fix und lässt sich nicht mehr abbrechen.</p>`, 'Ja, ist informiert', 'Zurück', async () => {
      const r = await sicher('va_informiert', { angebot: +id }, () => finde(id)?.status === 'fix'); if (!r) return; zeig(true); toast('Der Termin ist fix.');
      if (r.tag_sperren_fragen) frage('Diesen Tag sperren?', `<p class="big">${lang(t.datum)}</p><p>Der Tag ist jetzt frei. Gesperrt heißt: Du bekommst dafür keine Anfragen.</p>`, '⛔ Ja, sperren', 'Nein, frei lassen', () => A.tagSperren(t.datum)); }); },
    async tagSperren(d) { const r = await sicher('tage_setzen', { tage: [d], zustand: 'gesperrt' }); if (!r) return; zeig(); toast(r.unveraendert?.length ? 'Dieser Tag lässt sich nicht mehr ändern.' : 'Der Tag ist gesperrt.'); },
    async abbrechen(x) {
      const [id, w] = x.split(','), grund = document.querySelector('#gru').value.trim(); if (!grund) { S.err = 'Bitte gib einen Grund an.'; return zeig(); }
      const weitersuchen = w === 'ja', r = await sicher('abbrechen', { angebot: +id, grund, weitersuchen }, () => finde(id)?.status !== 'vergeben'); if (!r) return;
      geh(weitersuchen ? 'termin/' + id : 'start'); toast(weitersuchen ? 'Abgebrochen. Die Suche läuft weiter.' : 'Abgebrochen. Der Termin bleibt bei dir.');
    },
    nichtMehr(id) { const t = finde(id); frage('Diesen Termin hast du nicht mehr?', `<p class="big">${lang(t.datum)}</p><p>Zum Beispiel, weil du ihn anders weitergegeben hast oder das Verkehrsamt ihn gestrichen hat. Er zählt dann nicht mehr bei dir.</p>`, 'Ja, habe ich nicht mehr', 'Zurück', async () => { if (await sicher('habe_ich_nicht_mehr', { angebot: +id }, () => finde(id)?.nicht_mehr)) { geh('start'); toast('Ausgetragen.'); } }, true); },
    ics(id) {
      const t = finde(id), name = `Pruefung_${t.datum}.ics`, f = new File([kalenderDatei(t)], name, { type: 'text/calendar' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast('Öffne die Datei, um den Termin einzutragen.');
    }
  };
  const F = {
    abgDatum(d) { if (!/^\d{4}-\d\d-\d\d$/.test(d.abgd) || d.abgd < heute()) { S.err = 'Bitte einen Tag ab heute wählen.'; return zeig(); } return A.abgTag(d.abgd); },
    abgKlassen(d) { S.abg.hinweise = d.hin.trim(); if (!S.abg.klassen.length) { S.err = 'Bitte mindestens eine Klasse antippen.'; return zeig(); } return vorschau(S.abg); }
  };
  return { W, A, F, holen, start, laufend, RUBRIK: { abgeben: 'abgeben', abg: 'abgeben', anfrage: 'start', termin: 'start', abbruch: 'start', nachrichten: 'menue' } };
}
