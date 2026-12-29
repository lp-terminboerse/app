// Kalender, VA-Einteilung und Verhinderungstage. Welche Tage wählbar sind und was sich ändert, sagt der Kern.
import { befehl } from './kern.js';
import { heute, kw, wochentag, alleTage, monatPlus, monatName, kurz, lang, WT, MONATE } from './tage.js';
import { einteilungLesen, bekanntgabeLesen, docxText, namePasst } from './lesen.js';

const Z = { frei: ['f', '⬜', 'frei'], verfuegbar: ['v', '✅', 'verfügbar'], gesperrt: ['s', '⛔', 'gesperrt'], eingeteilt: ['e', '📍', 'eingeteilt'], boersentermin: ['b', '📌', 'Börsentermin'], noch_nicht_fix: ['w', '⏳', 'noch nicht fix'] };
const WEITER = { frei: 'verfuegbar', verfuegbar: 'gesperrt', gesperrt: 'frei' }; // Reihenfolge beim Antippen
const MONATE_VOR = 12;
const zahl = (n, e, m) => `${n === 1 ? e : n + ' ' + m}`;
const liste = t => t.map(d => kurz(d)).join('<br>');

export function kalender({ S, bub, keys, btn, h1, err, esc, zeile, zeig, geh, tue, aendere, toast, frage, laden, fehlerZeigen }) {
  const jetzt = () => heute().slice(0, 7), tag = d => S.kal[d.slice(0, 7)]?.[d];
  const zustand = d => S.entwurf[d] || tag(d)?.zustand || 'frei', aenderbar = d => tag(d)?.waehlbar && tag(d).zustand in WEITER;
  const marke = z => `<span class="tag ${Z[z][0]}"><span aria-hidden="true">${Z[z][1]}</span> ${Z[z][2]}</span>`;
  const monatGueltig = ym => (/^\d{4}-\d\d$/.test(ym || '') && ym >= jetzt() && ym <= monatPlus(jetzt(), MONATE_VOR) ? ym : jetzt());
  const setze = (d, z) => { if (tag(d).zustand === z) delete S.entwurf[d]; else S.entwurf[d] = z; };

  const vaVon = ym => Object.fromEntries(Object.entries(S.va).filter(([d]) => d.startsWith(ym))), vaWeg = ym => { for (const d of Object.keys(vaVon(ym))) delete S.va[d]; };

  /** Links die Kalenderwoche, oben die Wochentage: Antippen ändert alle diese Tage gemeinsam. */
  function gitter(ym, knopf, gruppe) {
    const t = alleTage(ym).filter(d => wochentag(d) !== 7), h = heute();
    const zu = S.kal[ym] ? '' : ' disabled', woche = d => `<button type="button" class="kopf-kw"${zu} data-a="${gruppe}" data-x="${ym}/w${kw(d)}" aria-label="Ganze KW ${kw(d)}">${kw(d)}</button>`;
    return `<div class="cal"><span>KW</span>${WT.slice(0, 6).map((w, i) => `<button type="button" class="kopf-wt"${zu} data-a="${gruppe}" data-x="${ym}/t${i + 1}" aria-label="Alle ${w}e">${w.slice(0, 2)}</button>`).join('')}${woche(t[0])}${'<i></i>'.repeat(wochentag(t[0]) - 1)}${t.map((d, i) => (i && wochentag(d) === 1 ? woche(d) : '') + feld(d)).join('')}</div>`;
    function feld(d) {
      const n = +d.slice(8), x = tag(d); if (!x) return `<i>${n}</i>`; if (!x.waehlbar) return `<i>${n}${d >= h ? '<small>Feiertag</small>' : x.zustand === 'frei' ? '' : `<span role="img" aria-label="${Z[x.zustand][2]}">${Z[x.zustand][1]}</span>`}</i>`; return knopf(d, n, x);
    }
  }
  const gruppenTage = x => { const [ym, g] = x.split('/'), n = +g.slice(1); return { ym, was: g[0] === 'w' ? `KW ${n}` : `Alle ${WT[n - 1]}e`, tage: alleTage(ym).filter(d => (g[0] === 'w' ? kw(d) : wochentag(d)) === n && tag(d)?.waehlbar) }; };
  const zelle = (d, n, z, a, extra = '') => `<button type="button" class="${Z[z][0]}${d === heute() ? ' heute' : ''}" data-a="${a}" data-x="${d}" aria-label="${lang(d)}: ${Z[z][2]}" ${extra}>${n}${z === 'frei' ? '' : `<span aria-hidden="true">${Z[z][1]}</span>`}</button>`;

  /** Holt, was die aktuelle Ansicht braucht. */
  async function holen(v, x) {
    const offene = befehl('meine_vorschlaege').then(r => { S.vorschlaege = r; }); if (v === 'vorschlag') await offene;
    const aufgaben = [offene];
    const vs = v === 'vorschlag' ? S.vorschlaege.find(q => q.vorschlag === +x) : null;
    const monate = v === 'kalender' || v === 'va2' ? [monatGueltig(x)] : vs ? [vs.monat.slice(0, 7)] : [];
    for (const ym of monate) aufgaben.push(monatHolen(ym));
    if (v === 'va') aufgaben.push(offenHolen());
    await Promise.all(aufgaben);
  }
  async function monatHolen(ym) {
    const t = alleTage(ym), r = await befehl('mein_kalender', { von: t[0], bis: t.at(-1) });
    S.kal[ym] = Object.fromEntries(r.map(q => [q.datum, q]));
    for (const d of Object.keys(S.entwurf)) if (d.startsWith(ym) && (!aenderbar(d) || tag(d).zustand === S.entwurf[d])) delete S.entwurf[d]; // inzwischen anders eingetragen
  }
  // Ob der nächste Monat schon eingetragen werden kann, weiß nur der Kern. Ein Vorschlag ohne Tage wird nie angelegt, der Grund der Ablehnung sagt es.
  async function offenHolen() { const ym = monatPlus(jetzt(), 1), r = await befehl('vorschlag_anlegen', { art: 'einteilung', monat: ym + '-01', tage: [], quelle: 'text' }); S.offen = { ym, ja: r.grund !== 'monat_noch_nicht_offen' }; }

  /* ---------- Ansichten ---------- */
  const ERKLAERT = { verfuegbar: 'Du wirst bei Anfragen zuerst gefragt.', gesperrt: 'Du bekommst für diesen Tag keine Anfragen.', frei: 'Nichts eingetragen. Du wirst gefragt, wenn sonst niemand kann.',
    eingeteilt: 'Vom Verkehrsamt eingeteilt. Du bekommst keine Anfragen. Stimmt der Tag nicht mehr, nimm ihn unter „VA-Einteilung“ heraus.', boersentermin: 'Diesen Termin hast du über die Börse. Er lässt sich hier nicht ändern.', noch_nicht_fix: 'Zugesagt, aber das Verkehrsamt ist noch nicht informiert. Bis dahin lässt sich der Tag nicht ändern.' };
  function einzeltag(ym) {
    const d = S.tag; if (!d?.startsWith(ym) || !tag(d)?.waehlbar) return ''; const z = zustand(d), auto = tag(d).automatisch && !S.entwurf[d];
    return bub(`<h2>${lang(d)}</h2>${marke(z)}<p>${ERKLAERT[z]}${auto ? ' Automatisch gesperrt, weil leere Tage bei dir gesperrt sind.' : ''}</p>${aenderbar(d) ? `<div class="drei">${Object.keys(WEITER).map(k => `<button type="button" class="btn klein" data-a="tagSetzen" data-x="${k}" aria-pressed="${z === k}">${Z[k][1]} ${Z[k][2]}</button>`).join('')}</div>` : ''}${['eingeteilt', 'boersentermin'].includes(tag(d).zustand) && !S.termine.some(t => t.datum === d && t.ich === 'abgebend' && ['runde1', 'runde2'].includes(t.status)) ? btn('➡️ Diesen Termin abgeben', 'abgTag', d) : ''}`);
  }
  const vorschlagZeilen = () => S.vorschlaege.map(v => zeile('geh', 'vorschlag/' + v.vorschlag, v.art === 'einteilung' ? '📍' : '⛔', `${v.art === 'einteilung' ? 'VA-Einteilung' : 'Verhinderungstage'} ${monatName(v.monat)}`, 'Erkannt, aber noch nicht übernommen')).join('');
  const monatWahl = (ym, a) => `<div class="monat"><button type="button" data-a="${a}" data-x="${monatPlus(ym, -1)}" aria-label="Voriger Monat" ${ym <= jetzt() ? 'disabled' : ''}>‹</button>${h1(monatName(ym))}<button type="button" data-a="${a}" data-x="${monatPlus(ym, 1)}" aria-label="Nächster Monat" ${ym >= monatPlus(jetzt(), MONATE_VOR) ? 'disabled' : ''}>›</button></div>`;
  const laedt = () => (S.netz ? '' : '<p class="mut">Einen Moment …</p>');
  const eingetragen = ym => (S.ich.einteilung_eingetragen || []).some(m => m.startsWith(ym));

  const W = {
    kalender: x => {
      const ym = monatGueltig(x);
      return (S.vorschlaege.length ? bub(`<h2>Bitte prüfen</h2>${vorschlagZeilen()}`) : '')
        + bub(`${monatWahl(ym, 'monat')}<p class="sm">Tippe auf einen Tag, links auf die KW oder oben auf einen Wochentag. Leere Tage sind bei dir <b>${esc(S.ich.grundeinstellung)}</b>.</p>${gitter(ym, (d, m) => zelle(d, m, zustand(d), 'tag', `aria-pressed="${S.tag === d}"${S.entwurf[d] ? ' data-neu="1"' : ''}`), 'gruppe')}${S.kal[ym] ? '' : laedt()}`)
        + einzeltag(ym)
        + keys(btn('📍 VA-Einteilung eintragen', 'geh', 'va'), btn('⛔ Verhinderungstage aus Word', 'geh', 'verh'))
        + bub(`<h2>Das bedeuten die Zeichen</h2><div class="leg">${['eingeteilt', 'boersentermin', 'verfuegbar', 'noch_nicht_fix', 'gesperrt', 'frei'].map(marke).join('')}</div><p class="sm">Blau heißt: An diesem Tag prüfst du. 📍 hat das Verkehrsamt eingeteilt, 📌 hast du über die Börse übernommen.</p>`);
    },
    va: () => {
      const n = monatPlus(jetzt(), 1), zu = S.offen?.ym === n && !S.offen.ja;
      const z = (ym, gesperrt) => (gesperrt ? `<div class="note">🕐 <b>${monatName(ym)}</b>: Die Einteilung ist noch nicht bekannt. Du kannst sie ab Mitte ${MONATE[+jetzt().slice(5) - 1]} eintragen.</div>` : zeile('geh', 'va2/' + ym, '📍', monatName(ym), eingetragen(ym) ? 'Schon eingetragen, Tage ändern' : 'Noch nicht eingetragen, Tage antippen'));
      return bub(`${h1('VA-Einteilung eintragen')}<p>An deinen eingeteilten Tagen bekommst du keine Anfragen, und du kannst sie abgeben.</p>`) + keys(btn('📄 Mailtext einfügen', 'geh', 'va3', 'p')) + bub(`<h2>Oder Tage antippen</h2>${z(jetzt())}${z(n, zu)}`);
    },
    va2: x => {
      const ym = monatGueltig(x), e = vaVon(ym), ist = d => e[d] ?? tag(d)?.zustand === 'eingeteilt', n = Object.keys(e).length;
      return bub(`${h1('Wann bist du eingeteilt?')}<p class="big">${monatName(ym)}</p><p class="sm">Antippen trägt 📍 ein, nochmals antippen nimmt es heraus. Links die KW oder oben der Wochentag gilt für alle diese Tage.</p>${gitter(ym, (d, m, q) => (['boersentermin', 'noch_nicht_fix'].includes(q.zustand) ? `<i>${m}<span aria-hidden="true">${Z[q.zustand][1]}</span></i>` : zelle(d, m, ist(d) ? 'eingeteilt' : q.zustand === 'eingeteilt' ? 'frei' : q.zustand, 'vaTag', `aria-pressed="${ist(d)}"${d in e ? ' data-neu="1"' : ''}`)), 'vaGruppe')}${S.kal[ym] ? '' : laedt()}
        <p class="sm mut">Bist du in diesem Monat gar nicht eingeteilt, speichere einfach ohne 📍.</p>${n ? '' : err()}`) + (n ? '' : keys(btn('Speichern', 'vaSpeichern', ym, 'p')));
    },
    va3: () => bub(`${h1('Mailtext einfügen')}<p>Kopiere den Text der Einteilungsmail hierher.</p><form data-f="vaText" novalidate><div><label for="vat">Text der Mail</label><textarea id="vat" name="vat" rows="7" maxlength="50000"></textarea></div>${err()}<button class="btn p">Tage erkennen</button></form><p class="sm mut">Der Text bleibt auf deinem Gerät. An die Börse gehen nur Monat und Tage.</p>`),
    verh: () => bub(`${h1('Verhinderungstage sperren')}<p>Freiwillig: Wähle deine Word-Bekanntgabe ans Verkehrsamt aus. Die Tage unter „Nicht einteilen“ werden nach deiner Bestätigung gesperrt.</p><div><input type="file" id="datei" class="datei" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><label for="datei" class="btn p">📄 Word-Datei auswählen</label></div>${err()}<p class="sm mut">Die Datei bleibt auf deinem Gerät. Gelesen werden nur Name, Monat und diese Tage, an die Börse gehen nur Monat und Tage. Gründe werden nicht gespeichert.</p>${S.gelesen ? nichtVerstanden(S.gelesen) : ''}`),
    vorschlag: x => {
      const v = S.vorschlaege.find(q => q.vorschlag === +x); if (!v) return bub(`${h1('Schon erledigt')}<p>Diesen Vorschlag gibt es nicht mehr.</p>`) + keys(btn('Zum Kalender', 'geh', 'kalender', 'p'));
      const ein = v.art === 'einteilung', ym = v.monat.slice(0, 7), mit = (...w) => v.tage.filter(t => w.includes(t.wirkung)), nur = t => t.map(q => q.datum), neu = mit('wird_eingeteilt', 'wird_gesperrt');
      const absatz = (t, d) => (d.length ? `<p><b>${t}</b><br>${liste(d)}</p>` : ''), auch = Object.values(S.kal[ym] || {}).filter(q => q.waehlbar && q.zustand === 'eingeteilt' && !v.tage.some(t => t.datum === q.datum)).map(q => q.datum);
      const gesperrt = neu.filter(t => t.bisher === 'gesperrt' && S.kal[ym]?.[t.datum] && !S.kal[ym][t.datum].automatisch), boerse = v.tage.filter(t => ['boersentermin', 'noch_nicht_fix'].includes(t.bisher)), warVerf = neu.filter(t => t.bisher === 'verfuegbar');
      return bub(`${h1(neu.length ? 'Diese Tage habe ich erkannt' : 'Nichts Neues einzutragen')}<p class="big">${ein ? '📍 Eingeteilt' : '⛔ Nicht einteilen'}, ${monatName(ym)}</p>${absatz(ein ? 'Wird eingetragen:' : 'Wird gesperrt:', nur(neu))}${absatz('Steht schon im Kalender:', nur(mit('schon_eingetragen')))}
        ${ein ? absatz('Bleibt eingetragen, steht aber nicht in der Mail:', auch) : absatz('Bleibt, dort bist du eingeteilt:', nur(mit('bleibt').filter(t => t.bisher === 'eingeteilt')))}
        ${boerse.length ? `<div class="note w">📌 ${liste(nur(boerse))}<br>${ein ? 'Hier hast du schon einen Termin über die Börse. Bist du dort auch vom Verkehrsamt eingeteilt, ruf bitte gleich dort an.' : 'Bleibt, hier hast du einen Termin über die Börse.'}</div>` : ''}
        ${ein && gesperrt.length ? `<div class="note w">⛔ ${liste(nur(gesperrt))}<br>Hier bist du gesperrt, das Verkehrsamt hat dich trotzdem eingeteilt. Kannst du nicht, melde dich dort oder gib den Termin ab.</div>` : ''}
        ${!ein && warVerf.length ? `<div class="note w">✅ ${liste(nur(warVerf))}<br>Hier warst du bisher als verfügbar eingetragen.</div>` : ''}
        ${mit('kein_pruefungstag').length ? `<p class="sm mut">Sonn- und Feiertage werden übersprungen: ${nur(mit('kein_pruefungstag')).map(d => +d.slice(8) + '.').join(', ')}</p>` : ''}${mit('vergangen').length ? `<p class="sm mut">Schon vorbei: ${nur(mit('vergangen')).map(d => +d.slice(8) + '.').join(', ')}</p>` : ''}
        ${S.gelesen?.id === v.vorschlag ? nichtVerstanden(S.gelesen) : ''}${neu.length || ein ? '<p class="note">Eingetragen wird erst nach „Übernehmen“. Schon Eingetragenes bleibt stehen.</p>' : ''}${err()}`)
        + keys(neu.length || ein ? btn('✅ Übernehmen', 'vorschlagJa', v.vorschlag, 'p') : '', btn(neu.length || ein ? 'Verwerfen' : 'Zum Kalender', 'vorschlagNein', v.vorschlag));
    }
  };
  /** Bei ungespeicherten Änderungen steht das unten statt des Menüs, damit der ganze Kalender sichtbar bleibt. */
  function leiste(v, x) {
    const ym = monatGueltig(x), n = v === 'kalender' ? Object.keys(S.entwurf).length : v === 'va2' ? Object.keys(vaVon(ym)).length : 0; if (!n) return '';
    const k = v === 'kalender' ? ['kalSpeichern', 'kalVerwerfen'] : ['vaSpeichern', 'vaVerwerfen'];
    return `<div class="sichern" role="group" aria-label="Änderungen">${err()}<p><b>${zahl(n, 'Eine Änderung', 'Änderungen')}</b> noch nicht gespeichert</p><div class="two">${btn('Speichern', k[0], ym, 'p')}${btn('Verwerfen', k[1], ym)}</div></div>`;
  }
  const nichtVerstanden = g => (g.unklar?.length ? `<div class="note w"><b>Nicht sicher verstanden:</b><br>${g.unklar.map(z => `„${esc(z)}“`).join('<br>')}<br>Diese Tage bitte selbst im Kalender eintragen.</div>` : '')
    + (g.ausserhalb?.length ? `<div class="note w"><b>Liegt nicht oder nicht ganz in diesem Monat:</b><br>${g.ausserhalb.map(z => `„${esc(z)}“`).join('<br>')}<br>Übernommen werden nur Tage dieses Monats.</div>` : '');

  /* ---------- Ablauf ---------- */
  async function vorschlagen(art, g, quelle) {
    let r; S.gelesen = null;
    const ok = await tue(async () => { r = await aendere('vorschlag_anlegen', { art, monat: g.monat + '-01', tage: g.tage, quelle }); await holen(''); await monatHolen(g.monat); });
    if (!ok) return; S.gelesen = { id: r.vorschlag, unklar: g.unklar, ausserhalb: g.ausserhalb }; geh('vorschlag/' + r.vorschlag);
  }
  function mailtext(text, vorgabe) {
    const g = einteilungLesen(text, vorgabe), n = monatPlus(jetzt(), 1);
    if (g.monatFehlt) return frage('Für welchen Monat?', '<p>Im Text steht kein Monat.</p>', monatName(jetzt()), monatName(n), () => mailtext(text, jetzt()), false, () => mailtext(text, n));
    if (g.fehler || !g.tage.length) { S.err = g.fehler || `Nicht verstanden: „${g.unklar.join('“, „')}“. Bitte trag die Tage selbst ein.`; return zeig(); }
    return vorschlagen('einteilung', g, 'text');
  }
  async function datei(f) {
    S.gelesen = null; let g; if (!await tue(async () => { g = bekanntgabeLesen(await docxText(f), heute()); })) return;
    if (g.fehler) { S.err = g.fehler; return zeig(); }
    const los = () => { if (g.tage.length) return vorschlagen('verhinderung', g, 'datei'); S.gelesen = g; S.err = g.unklar.length || g.ausserhalb.length ? 'Ich habe keinen Tag sicher erkannt.' : 'In der Datei stehen keine Verhinderungstage.'; return zeig(); };
    if (g.name && !namePasst(g.name, S.ich.name)) return frage('Ist das deine Bekanntgabe?', `<p>In der Datei steht der Name <b>${esc(g.name)}</b>.</p>`, 'Ja, das ist meine', 'Zurück', los);
    return los();
  }
  const uebrig = l => (l.length ? ` Nicht geändert: ${l.map(q => kurz(q.datum)).join(', ')}.` : '');
  async function entscheiden(id, ja) {
    let r; if (!await tue(async () => { r = await aendere('vorschlag_entscheiden', { vorschlag: +id, uebernehmen: ja }); })) return;
    const v = S.vorschlaege.find(q => q.vorschlag === +id); S.gelesen = null; S.vorschlaege = S.vorschlaege.filter(q => q !== v);
    geh('kalender/' + v.monat.slice(0, 7)); toast(!ja ? 'Verworfen, es wurde nichts eingetragen.' : v.art === 'einteilung' ? 'Die Einteilung ist eingetragen.' : 'Die Tage sind gesperrt.');
  }
  const A = {
    monat(x) { S.tag = null; history.replaceState(null, '', '#kalender/' + x); S.err = ''; zeig(); laden(true); },
    tag(d) { S.tag = d; S.err = ''; if (aenderbar(d)) setze(d, WEITER[zustand(d)]); zeig(); },
    tagSetzen(z) { setze(S.tag, z); zeig(); },
    gruppe(x) { // wie im Bot: alle gleich, dann weiterschalten, gemischt: alle verfügbar
      const g = gruppenTage(x), tage = g.tage.filter(aenderbar); S.tag = null; S.err = '';
      if (!tage.length) { zeig(); return toast(`${g.was}: hier lässt sich nichts ändern.`); }
      const z = zustand(tage[0]), neu = tage.every(d => zustand(d) === z) ? WEITER[z] : 'verfuegbar';
      tage.forEach(d => setze(d, neu)); zeig(); toast(`${g.was}: ${zahl(tage.length, 'Ein Tag', 'Tage')} ${Z[neu][2]}`);
    },
    vaGruppe(x) {
      const g = gruppenTage(x), tage = g.tage.filter(d => !['boersentermin', 'noch_nicht_fix'].includes(tag(d).zustand)), ist = d => S.va[d] ?? tag(d).zustand === 'eingeteilt'; S.err = '';
      if (!tage.length) return toast(`${g.was}: hier lässt sich nichts ändern.`);
      const neu = !tage.every(ist); tage.forEach(d => { if ((tag(d).zustand === 'eingeteilt') === neu) delete S.va[d]; else S.va[d] = neu; }); zeig(); toast(`${g.was}: ${zahl(tage.length, 'Ein Tag', 'Tage')} ${neu ? 'eingeteilt' : 'nicht eingeteilt'}`);
    },
    kalVerwerfen() { S.entwurf = {}; S.err = ''; zeig(); toast('Die Änderungen sind verworfen.'); },
    async kalSpeichern() {
      const nicht = [], monate = new Set(Object.keys(S.entwurf).map(d => d.slice(0, 7)));
      const ok = await tue(async () => { for (const z of Object.keys(WEITER)) { const tage = Object.keys(S.entwurf).filter(d => S.entwurf[d] === z); if (!tage.length) continue; const r = await aendere('tage_setzen', { tage, zustand: z }); nicht.push(...r.unveraendert); tage.forEach(d => { delete S.entwurf[d]; if (tag(d) && !r.unveraendert.some(q => q.datum === d)) Object.assign(tag(d), { zustand: z, automatisch: false }); }); } });
      if (ok) toast('Gespeichert.' + uebrig(nicht)); for (const ym of monate) if (ym !== monatGueltig(location.hash.split('/')[1])) delete S.kal[ym]; await laden(true);
    },
    vaTag(d) { if (d in S.va) delete S.va[d]; else S.va[d] = tag(d).zustand !== 'eingeteilt'; S.err = ''; zeig(); },
    vaVerwerfen(ym) { vaWeg(ym); S.err = ''; zeig(); toast('Die Änderungen sind verworfen.'); },
    async vaSpeichern(ym) {
      const w = vaVon(ym); let r;
      if (!await tue(async () => { r = await aendere('einteilung_eintragen', { monat: ym + '-01', dazu: Object.keys(w).filter(d => w[d]), weg: Object.keys(w).filter(d => !w[d]) }); })) return;
      vaWeg(ym); geh('kalender/' + ym); toast('Die Einteilung ist gespeichert.' + uebrig(r.unveraendert));
    },
    vorschlagJa: id => entscheiden(id, true), vorschlagNein: id => entscheiden(id, false),
    grund() {
      const f = S.ich.grundeinstellung === 'gesperrt', neu = f ? 'frei' : 'gesperrt';
      frage(f ? 'Leere Tage auf frei stellen?' : 'Leere Tage sperren?', f ? '<p>Du bekommst dann auch für leere Tage Anfragen. Selbst gesperrte Tage bleiben gesperrt.</p>' : '<p>Alle leeren Tage in diesem und im nächsten Monat werden gesperrt, später kommt jeder neue Monat dazu. Das passt, wenn du hauptsächlich abgibst. Anfragen bekommst du nur für Tage, die du selbst frei oder verfügbar einträgst.</p>', 'Ja, umstellen', 'Zurück',
        async () => { if (!await tue(() => aendere('grundeinstellung_setzen', { wert: neu }))) return fehlerZeigen(); S.kal = {}; await laden(); toast(`Leere Tage sind jetzt ${neu}.`); });
    }
  };
  document.addEventListener('change', e => { if (e.target.id === 'datei' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; if (!S.arbeitet) datei(f); } });
  return { W, A, F: { vaText: d => mailtext(d.vat) }, holen, leiste, vorschlagZeilen, offen: () => Object.keys(S.entwurf).length > 0 || Object.keys(S.va).length > 0, RUBRIK: { kalender: 'kalender', va: 'kalender', va2: 'kalender', va3: 'kalender', verh: 'kalender', vorschlag: 'kalender' } };
}
