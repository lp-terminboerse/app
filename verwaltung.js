// Verwaltung, nur für Administratoren. Ob jemand darf, entscheidet bei jedem Befehl der Kern.
import { befehl } from './kern.js';
import { TESTBETRIEB } from './config.js';
import { heute, lang, monatName } from './tage.js';

const KLASSEN = ['A', 'B', 'BE', 'C', 'CE', 'D', 'DE', 'F'];
const STATUS = { wartend: ['w', '🕐', 'wartet auf Freischaltung'], aktiv: ['v', '✅', 'aktiv'], inaktiv: ['', '⛔', 'inaktiv'], abgelehnt: ['s', '❌', 'abgelehnt'] };
const PUSH = { an: 'eingeschaltet', aus: 'nicht eingeschaltet', gestoert: '⚠️ gestört, Handy abgemeldet', ausgeblieben: '⚠️ kommen nicht an' };
const GRUPPEN = [['✅', 'Verfügbar', ['verfuegbar']], ['⬜', 'Frei', ['frei']], ['📍', 'Vom Verkehrsamt eingeteilt', ['eingeteilt']], ['📌', 'Hat schon einen Termin', ['boersentermin', 'noch_nicht_fix']], ['⛔', 'Gesperrt', ['gesperrt']]];
const AKTION = { eingeladen: 'hat jemanden eingeladen', einladung_zurueckgenommen: 'hat eine Einladung zurückgenommen', angemeldet: 'hat sich angemeldet', konto_verbunden: 'Anmeldekonto neu verbunden', erster_administrator: 'Erster Administrator eingetragen', status_aktiv: 'hat freigeschaltet', status_inaktiv: 'hat deaktiviert', status_abgelehnt: 'hat abgelehnt',
  klassen_geaendert: 'hat Klassen geändert', push_erlaubt: 'hat Mitteilungen erlaubt', push_entzogen: 'hat Mitteilungen nicht mehr erlaubt', rolle_gegeben_administrator: 'hat zum Administrator gemacht', rolle_genommen_administrator: 'hat die Administratorrechte entzogen', person_geloescht: 'Eine Person ist ausgetreten', geloescht_durch_administrator: 'hat eine Person gelöscht',
  tag_abgefragt: 'hat einen Tag abgefragt', freier_tag_eingetragen: 'hat einen freien Tag eingetragen', freier_tag_entfernt: 'hat einen freien Tag entfernt', va_kontakt_geaendert: 'hat den Kontakt des Verkehrsamts geändert', anstoss_gescheitert: '⚠️ Eine Mitteilung ließ sich nicht wiederholen' };
const aktion = a => AKTION[a] || (a.startsWith('fehler_versand_') ? `⚠️ Fehler beim Verschicken (${a.slice(15)})` : a.startsWith('fehler_') ? `⚠️ Fehler im Kern (${a.slice(7)})` : a);
const wannGenau = z => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(z));
const uhr = z => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit' }).format(z);
const tagText = d => new Intl.DateTimeFormat('de-AT', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(d + 'T00:00Z'));
const wann = z => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium' }).format(new Date(z));

export function verwaltung({ S, bub, keys, btn, h1, err, esc, zeile, toast, frage, zeig, geh, ersetze, zurueck, tue, aendere, laden, fehlerZeigen }) {
  const wer = i => S.personen.find(p => p.person === +i), istAdmin = p => (p.rollen || []).includes('administrator'), weg = () => bub(`${h1('Nicht gefunden')}<p>Das gibt es nicht mehr.</p>`);
  const personZeile = p => zeile('geh', 'person/' + p.person, STATUS[p.status][1], esc(p.name), STATUS[p.status][2] + (istAdmin(p) ? ', Administrator' : ''));
  const link = () => location.origin + location.pathname;
  const einladung = mail => `Hallo!\n\nDu bist zur LP Terminbörse eingeladen.${TESTBETRIEB ? ' Sie ist noch im Testbetrieb, bitte verwende einen erfundenen Namen und eine erfundene Telefonnummer.' : ''}\n\n1. Öffne ${link()}\n2. iPhone: In Safari auf „Teilen“ tippen, dann auf „Zum Home-Bildschirm“. Android: Im Menü des Browsers die App installieren.\n3. Starte die App vom Startbildschirm und melde dich mit ${mail} an. Du bekommst einen Code per Mail, ein Passwort brauchst du nicht.\n\nDanach schaltet dich ein Administrator frei.`;
  const offen = () => (S.einladungen || []).filter(e => !S.personen.some(p => p.mail.toLowerCase() === e.mail)); // die Liste kann einen Augenblick älter sein als die Personen
  const kl = p => (S.vkl?.person === p.person ? S.vkl.klassen : p.klassen || []);

  const RUBRIK = { verw: 'menue', personen: 'verw', person: 'personen', pklassen: 'personen', einladen: 'verw', einladung: 'einladen', tagab: 'verw', ausw: 'verw', betrieb: 'verw', freietage: 'betrieb', kontakt: 'betrieb', protokoll: 'betrieb' };
  const W = {
    verw: () => { const w = S.personen.filter(p => p.status === 'wartend').length; return bub(h1('Verwaltung') + zeile('geh', 'personen', '👥', 'Personen', w ? `<b>${w} ${w === 1 ? 'wartet' : 'warten'} auf Freischaltung</b>` : 'Freischalten, Klassen, Rechte, löschen') + zeile('geh', 'einladen', '✉️', 'Einladen', 'Neue Mailadressen zulassen')
      + zeile('geh', 'tagab', '🔍', 'Tag abfragen', 'Wer ist verfügbar, frei oder eingeteilt?') + zeile('geh', 'ausw', '📊', 'Auswertung', 'Zahlen pro Monat, ohne Namen')
      + zeile('geh', 'betrieb', '⚙️', 'Betrieb', 'Freie Tage, Verkehrsamt, Sicherung, Protokoll')); },
    betrieb: () => { const s = S.sicherung; return bub(h1('Betrieb') + zeile('geh', 'freietage', '🗓️', 'Freie Tage', 'Zusätzliche Tage ohne Prüfung') + zeile('geh', 'kontakt', '🏛️', 'Kontakt des Verkehrsamts', 'Mailadresse und Telefonnummern') + zeile('geh', 'protokoll', '📜', 'Protokoll', 'Verwaltung und Störungen'))
      + bub(`<h2>Sicherung</h2>${!s ? '<p>Einen Moment …</p>' : `<div class="note ${s.stand === 'ok' ? '' : 'w'}">${{ ok: '✅ Die Sicherung läuft.', zu_alt: '⚠️ Die letzte Sicherung ist zu alt. Bitte im Google-Konto nachsehen, ob das Skript läuft.', nicht_eingerichtet: '⚠️ Die Sicherung ist noch nicht eingerichtet.' }[s.stand]}</div>${s.zuletzt ? `<p>Zuletzt am ${esc(wannGenau(s.zuletzt))} Uhr, alle 6 Stunden kommt eine neue dazu.</p>` : ''}`}`); },
    freietage: () => { const b = S.betrieb; return bub(`${h1('Freie Tage')}<p>Sonntage und gesetzliche Feiertage kennt die App schon. Trag hier nur Tage ein, an denen es zusätzlich keine Prüfungen gibt.</p>
      <form data-f="freietage" novalidate><div><label for="frd">Tag</label><input type="date" id="frd" name="datum" min="${heute()}"></div><div><label for="frb">Bezeichnung</label><input id="frb" name="bezeichnung" maxlength="60" autocomplete="off"></div>${err()}<button class="btn p">Eintragen</button></form>`)
      + bub(`<h2>Eingetragen</h2>${!b ? '<p>Einen Moment …</p>' : b.freie_tage.map(t => zeile('vFreiWeg', t.datum, '🗓️', esc(lang(t.datum)), esc(t.bezeichnung) + '<br>Antippen zum Entfernen')).join('') || '<p class="mut">Keine zusätzlichen freien Tage.</p>'}`); },
    kontakt: () => { const b = S.betrieb; return bub(`${h1('Kontakt des Verkehrsamts')}${!b ? '<p>Einen Moment …</p>' : `<p>Damit bereitet die App die Mail vor und zeigt die Nummern zum Anrufen.</p>${TESTBETRIEB ? '<div class="note w">Testbetrieb: Bitte noch nicht die echten Angaben eintragen, sonst landet eine Testmail beim Verkehrsamt.</div>' : ''}
      <form data-f="kontakt" novalidate><div><label for="vam">Mailadresse</label><input id="vam" name="mail" type="email" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="200" value="${esc(b.mail)}"></div><div><label for="vat2">Telefonnummern, mehrere mit Beistrich trennen</label><input id="vat2" name="telefon" autocomplete="off" maxlength="200" value="${esc(b.telefon)}"></div>${err()}<button class="btn p">Speichern</button></form>`}`); },
    protokoll: () => { const l = S.protokoll; return bub(`${h1('Protokoll')}<p class="sm mut">Nur Verwaltung und Störungen, höchstens die letzten 200 Einträge. Wer Termine abgibt oder übernimmt, steht hier nicht.</p>${!l ? '<p>Einen Moment …</p>' : l.length ? `<dl>${l.map(p => `<div><dt>${esc(wannGenau(p.zeit))}</dt><dd>${p.von ? esc(p.von) + ' ' : ''}${esc(aktion(p.aktion))}${p.betrifft && p.betrifft !== p.von ? ': ' + esc(p.betrifft) : ''}${p.tag ? ': ' + esc(tagText(p.tag)) : ''}</dd></div>`).join('')}</dl>` : '<p>Noch keine Einträge.</p>'}`); },
    tagab: () => { const t = S.tagab;
      return bub(`${h1('Tag abfragen')}<form data-f="tagab" novalidate><div><label for="tagabd">Für welchen Tag?</label><input type="date" id="tagabd" name="datum" min="${heute()}" value="${esc(t?.datum || '')}"></div>${err()}<button class="btn p">Anzeigen</button></form><p class="sm mut">Jede Abfrage steht im Protokoll.</p>`)
        + (t ? bub(`<h2>${esc(lang(t.datum))}</h2><p class="sm mut">Stand ${esc(uhr(t.zeit))} Uhr</p><dl>${GRUPPEN.map(([i, n, z]) => { const l = t.personen.filter(p => z.includes(p.zustand)); return `<div><dt>${i} ${n} (${l.length})</dt><dd>${l.map(p => esc(p.name) + (p.zustand === 'noch_nicht_fix' ? ' <span class="mut">(noch nicht fix)</span>' : '')).join('<br>') || '<span class="mut">niemand</span>'}</dd></div>`; }).join('')}</dl><p class="sm mut">„Frei“ heißt nur, dass nichts eingetragen ist. Die Einteilung kennt die App nur, soweit sie eingetragen wurde.</p>`) : ''); },
    ausw: x => { const a = S.ausw, m = x || heute().slice(0, 7); if (!a || a.monat !== m) return bub(`${h1('Auswertung')}<p>Einen Moment …</p>`);
      const d = (t, n) => `<div><dt>${t}</dt><dd>${n}</dd></div>`;
      return bub(`${h1('Auswertung ' + monatName(m))}<p class="sm mut">Nach Termindatum, ohne Namen.</p>${a.unvollstaendig ? '<div class="note w">Dieser Monat ist nicht mehr vollständig, ältere Termine sind schon gelöscht.</div>' : ''}<dl>${d('Abgaben', a.abgaben)}${d('Vergeben in Runde 1, an Verfügbare', a.runde1)}${d('Vergeben in Runde 2, an alle', a.runde2)}${d('Niemand gefunden', a.niemand)}${d('Zurückgezogen oder abgebrochen', a.zurueckgezogen)}${a.laufend ? d('Noch in Suche', a.laufend) : ''}${d('Erst nach der Einteilung abgegeben', a.nach_einteilung)}${d('Telefonisch gemeldete Zusagen', a.telefonisch)}${a.nicht_mehr ? d('Später „Habe ich nicht mehr“', a.nicht_mehr) : ''}</dl>`)
        + bub(`<h2>Anderer Monat</h2><div class="two">${a.monate.map(q => `<button type="button" class="btn klein" data-a="vMonat" data-x="ausw/${q}" aria-pressed="${q === m}">${monatName(q)}</button>`).join('')}</div>`); },
    personen: () => { const r = Object.keys(STATUS); return bub(`${h1('Personen')}<p>${r.map(s => `${STATUS[s][2]}: <b>${S.personen.filter(p => p.status === s).length}</b>`).join('<br>')}</p>`)
      + bub([...S.personen].sort((a, b) => r.indexOf(a.status) - r.indexOf(b.status)).map(personZeile).join('')); },
    person: x => {
      const p = wer(x); if (!p) return weg(); const [k, i, t] = STATUS[p.status], ich = p.ich, aktiv = p.status === 'aktiv';
      const st = { wartend: [btn('✅ Freischalten', 'status', p.person + ',aktiv', 'p'), btn('❌ Ablehnen', 'status', p.person + ',abgelehnt', 'rot')], aktiv: ich ? [] : [btn('⛔ Deaktivieren', 'status', p.person + ',inaktiv', 'rot')] }[p.status] || [btn('✅ Aktivieren', 'status', p.person + ',aktiv', 'p')];
      const d = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
      return bub(`${h1(esc(p.name))}<span class="tag ${k}">${i} ${t}</span><dl>${d('Telefon', esc(p.telefon))}${d('Mail', esc(p.mail))}${d('Klassen', (p.klassen || []).join(', '))}${d('Angemeldet am', esc(wann(p.angemeldet_am)))}${d('Mitteilungen', p.push ? PUSH[p.mitteilungen] : 'nicht erlaubt')}${istAdmin(p) ? d('Rolle', 'Administrator') : ''}</dl>`)
        + keys(...(p.status === 'wartend' ? st : []), btn('Klassen ändern', 'geh', 'pklassen/' + p.person), p.push_alle ? '' : btn(p.push ? '🔕 Mitteilungen nicht mehr erlauben' : '🔔 Mitteilungen erlauben', 'vPush', p.person),
          aktiv && !istAdmin(p) ? btn('🛠 Zum Administrator machen', 'vAdmin', p.person) : '', istAdmin(p) ? btn('🛠 Administrator entziehen', 'vAdmin', p.person, 'rot') : '', ...(p.status === 'wartend' ? [] : st), ich ? '' : btn('🗑 Löschen', 'vLoeschen', p.person, 'rot'))
        + (ich ? bub('<p class="sm mut">Das bist du selbst. Deine Daten löschst du im Menü mit „Austreten“.</p>') : '');
    },
    pklassen: x => { const p = wer(x); if (!p) return weg(); const g = kl(p);
      return bub(`${h1('Klassen von ' + esc(p.name))}<p>Mindestens eine ist Pflicht.</p><div class="two">${KLASSEN.map(k => `<button type="button" class="btn" data-a="vKl" data-x="${p.person},${k}" aria-pressed="${g.includes(k)}">${g.includes(k) ? '✅ ' : ''}Klasse ${k}</button>`).join('')}</div>${err()}`) + keys(btn('Speichern', 'vKlSpeichern', p.person, 'p')); },
    einladen: () => bub(`${h1('Einladen')}<p>Nur eingetragene Adressen bekommen einen Anmeldecode. Die App verschickt hier nichts, den Einladungstext teilst du danach selbst.</p>${TESTBETRIEB ? '<div class="note w">Testbetrieb: Bitte nur Adressen eintragen, die für den Test vorgesehen sind.</div>' : ''}
      <form data-f="einladen" novalidate><div><label for="email">Mailadresse</label><input id="email" name="mail" type="email" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="200"></div>
      <button type="button" class="btn" data-a="vPushWahl" aria-pressed="${!!S.vpush}">${S.vpush ? '✅ ' : ''}Mitteilungen erlauben</button>${err()}<button class="btn p">Eintragen</button></form>`)
      + (offen().length ? bub(`<h2>Eingeladen, noch nicht angemeldet</h2>${offen().map(e => zeile('geh', 'einladung/' + encodeURIComponent(e.mail), '✉️', esc(e.mail), 'seit ' + esc(wann(e.am)))).join('')}`) : ''),
    einladung: x => { let m = ''; try { m = decodeURIComponent(x || ''); } catch { /* unlesbar */ }
      const e = offen().find(q => q.mail === m); if (!S.einladungen) return bub('<p>Einen Moment …</p>');
      if (!e) return bub(`${h1('Keine offene Einladung')}<p>Sie wurde zurückgenommen, oder die Person hat sich schon angemeldet. Dann steht sie unter „Personen“.</p>`) + keys(btn('Zu den Personen', 'geh', 'personen', 'p'));
      return bub(`${h1('Einladung')}<dl><div><dt>Mail</dt><dd>${esc(e.mail)}</dd></div><div><dt>Eingetragen am</dt><dd>${esc(wann(e.am))}</dd></div><div><dt>Mitteilungen</dt><dd>${e.push ? 'erlaubt' : 'nicht erlaubt'}</dd></div></dl><h2>Text zum Weitergeben</h2><div class="mail">${esc(einladung(e.mail))}</div>`)
        + keys(btn(navigator.share ? 'Einladung teilen' : 'Text kopieren', 'vTeilen', e.mail, 'p'), btn('Einladung zurücknehmen', 'vWeg', e.mail, 'rot')); }
  };

  async function statusSetzen(person, status, bestaetigt) {
    let r; if (!await tue(async () => { r = await aendere('admin_status', { person, status, bestaetigt }); })) return fehlerZeigen();
    if (r.ergebnis === 'frage') return frage('Es gibt noch offene Termine', `<p>${esc(wer(person)?.name)} hat ${r.anzahl === 1 ? 'einen Termin, der' : r.anzahl + ' Termine, die'} noch nicht fix ${r.anzahl === 1 ? 'ist' : 'sind'}.</p><p>Eigene Angebote werden beendet. Für zugesagte Termine wird weitergesucht. Die Kollegen werden verständigt.</p>`, 'Trotzdem fortfahren', 'Zurück', () => statusSetzen(person, status, true), true);
    await laden(); toast({ aktiv: 'Freigeschaltet.', inaktiv: 'Deaktiviert.', abgelehnt: 'Abgelehnt.' }[status]);
  }
  const mach = async (name, werte, text) => { if (!await tue(() => aendere(name, werte))) return fehlerZeigen(); await laden(); toast(text); };
  const A = {
    status(x) {
      const [i, s] = x.split(','), p = wer(i), w = { aktiv: p.status === 'wartend' ? 'freischalten' : 'aktivieren', inaktiv: 'deaktivieren', abgelehnt: 'ablehnen' }[s];
      frage(`${esc(p.name)} ${w}?`, `<p>${s === 'aktiv' ? 'Die Person kann danach mitmachen.' : 'Die Person bekommt keine Anfragen mehr.'}</p>`, 'Ja, ' + w, 'Zurück', () => statusSetzen(+i, s, false), s !== 'aktiv');
    },
    vPush(i) { const p = wer(i); return mach('admin_push', { person: p.person, an: !p.push }, p.push ? 'Mitteilungen sind nicht mehr erlaubt.' : 'Mitteilungen sind erlaubt.'); },
    vAdmin(i) {
      const p = wer(i), an = !istAdmin(p), ich = p.ich;
      frage(an ? `${esc(p.name)} zum Administrator machen?` : ich ? 'Dir selbst die Rechte entziehen?' : `${esc(p.name)} die Rechte entziehen?`, an ? '<p>Administratoren sehen alle Kontaktdaten, können Personen löschen und auch dir die Rechte entziehen.</p>' : `<p>${ich ? 'Du siehst die Verwaltung danach nicht mehr. Zurückgeben kann sie dir nur ein anderer Administrator.' : 'Mitmachen kann die Person weiterhin.'}</p>`,
        an ? 'Ja, ernennen' : 'Ja, entziehen', 'Zurück', () => mach('admin_rolle', { person: p.person, rolle: 'administrator', an }, an ? 'Ist jetzt Administrator.' : 'Die Rechte sind entzogen.'), !an);
    },
    async vLoeschen(i) {
      const p = wer(i); let r; if (!await tue(async () => { r = await aendere('admin_loeschen', { person: p.person, bestaetigt: false }); })) return fehlerZeigen();
      const t = r.termine || [];
      frage(`${esc(p.name)} löschen?`, `${t.length ? `<div class="note w"><b>Noch nicht fix:</b>${t.map(q => `<br>${esc(tagText(q.datum))}: ${q.ich === 'abgebend' ? 'gibt ab, das Angebot endet' : 'hat zugesagt, es wird weitergesucht'}`).join('')}<br>Die Kollegen werden verständigt.</div>` : ''}<p>Alle Daten der Person werden gelöscht. Das lässt sich nicht rückgängig machen. Für eine neue Teilnahme musst du sie neu einladen.</p>`,
        'Ja, endgültig löschen', 'Zurück', async () => { if (!await tue(() => aendere('admin_loeschen', { person: p.person, bestaetigt: true }))) return fehlerZeigen(); await laden(); zurueck(); toast('Gelöscht.'); }, true);
    },
    vKl(x) { const [i, k] = x.split(','), p = wer(i), g = kl(p); S.vkl = { person: p.person, klassen: KLASSEN.filter(q => (q === k) !== g.includes(q)) }; S.err = ''; zeig(); },
    async vKlSpeichern(i) { const p = wer(i); if (await tue(() => aendere('admin_klassen', { person: p.person, klassen: kl(p) }))) { S.vkl = null; await laden(); zurueck(); toast('Gespeichert.'); } },
    vMonat: ersetze,
    vFreiWeg(d) { const t = S.betrieb.freie_tage.find(q => q.datum === d); frage('Freien Tag entfernen?', `<p class="big">${esc(lang(d))}</p><p>${esc(t.bezeichnung)}</p><p>An diesem Tag gibt es dann wieder Prüfungen. Kalendereinträge, die in der Nacht schon gelöscht wurden, kommen nicht zurück.</p>`, 'Ja, entfernen', 'Zurück', () => mach('admin_freier_tag_weg', { datum: d }, 'Entfernt.'), true); },
    vPushWahl() { S.vpush = !S.vpush; zeig(); },
    async vTeilen(m) {
      const text = einladung(m);
      try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Der Text ist kopiert.'); } }
      catch (e) { if (e.name !== 'AbortError') toast('Das ging nicht. Bitte markiere den Text und kopiere ihn.'); }
    },
    vWeg(m) { frage('Einladung zurücknehmen?', `<p>${esc(m)} kann sich dann nicht mehr anmelden.</p>`, 'Ja, zurücknehmen', 'Zurück', async () => { if (!await tue(() => aendere('admin_einladung_weg', { mail: m }))) return fehlerZeigen(); await laden(); zurueck(); toast('Zurückgenommen.'); }, true); }
  };
  async function freiEintragen(datum, bezeichnung, bestaetigt) {
    let r; if (!await tue(async () => { r = await aendere('admin_freier_tag', { datum, bezeichnung, bestaetigt }); })) return;
    if (r.ergebnis === 'frage') return frage('An diesem Tag steht schon etwas', `<p class="big">${esc(lang(datum))}</p><p>${r.anzahl === 1 ? 'Ein Eintrag' : r.anzahl + ' Einträge'} in den Kalendern der Prüfer${r.eingeteilt ? `, davon ${r.eingeteilt} „eingeteilt“` : ''}. ${r.anzahl === 1 ? 'Er wird' : 'Sie werden'} in der Nacht gelöscht.</p>`, 'Trotzdem eintragen', 'Zurück', () => freiEintragen(datum, bezeichnung, true), true);
    document.querySelectorAll('#frd, #frb').forEach(i => { i.value = ''; }); await laden(); toast('Eingetragen.');
  }
  const F = {
    freietage(d) { if (!/^\d{4}-\d\d-\d\d$/.test(d.datum)) { S.err = 'Bitte einen Tag wählen.'; return zeig(); } return freiEintragen(d.datum, d.bezeichnung, false); },
    async kontakt(d) { if (await tue(() => aendere('admin_va_kontakt', { mail: d.mail, telefon: d.telefon }))) { await laden(); zurueck(); toast('Gespeichert.'); } },
    async tagab(d) {
      if (!/^\d{4}-\d\d-\d\d$/.test(d.datum)) { S.err = 'Bitte einen Tag wählen.'; return zeig(); }
      let r; S.tagab = null; if (await tue(async () => { r = await aendere('admin_tag', { datum: d.datum }); })) { S.tagab = { ...r, zeit: Date.now() }; zeig(); }
    },
    async einladen(d) {
      let r; if (!await tue(async () => { r = await aendere('admin_einladen', { mail: d.mail, push: !!S.vpush }); })) return;
      S.vpush = false; await laden(); geh('einladung/' + encodeURIComponent(r.mail)); toast('Eingetragen.');
    }
  };
  const holen = async (v, x) => { S.personen = await befehl('admin_personen'); if (v === 'einladen' || v === 'einladung') S.einladungen = await befehl('admin_einladungen');
    if (v === 'freietage' || v === 'kontakt') S.betrieb = await befehl('admin_betrieb');
    if (v === 'protokoll') S.protokoll = await befehl('admin_protokoll');
    if (v === 'ausw') { const r = await befehl('admin_auswertung', { monat: x ? x + '-01' : null }); if (r.ergebnis === 'ok') S.ausw = r; else { toast('Für diesen Monat gibt es keine Auswertung.'); ersetze('ausw'); } } };
  const start = () => { const w = S.personen.filter(p => p.status === 'wartend'); return w.length ? bub(`<h2>Warten auf Freischaltung</h2>${w.map(personZeile).join('')}`) : ''; };
  return { RUBRIK, W, A, F, holen, start };
}
