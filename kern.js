// Verbindung zum Kern: Anmeldung und Befehle. Hier stehen keine Regeln, nur Aufrufe und verständliche Meldungen.
import { AuthClient } from './fremd/auth.js';
import { KERN, SCHLUESSEL } from './config.js';

const auth = new AuthClient({ url: KERN + '/auth/v1', headers: { apikey: SCHLUESSEL }, storageKey: 'lp-app-anmeldung',
  persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit' });

/** art: 'netz' (nicht erreichbar), 'abgemeldet', 'unbekannt' (angemeldet, aber noch keine Person), 'gesperrt', 'fehler' */
export class Stoerung extends Error { constructor(art, text) { super(text || art); this.art = art; } }
const KEIN_NETZ = 'Keine Verbindung. Bitte prüfe dein Internet und versuch es nochmals.';
const istNetz = f => f?.name === 'AuthRetryableFetchError' || f?.status === 0 || f?.status >= 500;

const AUTHTEXT = f => {
  const t = String(f.message || ''), sek = /after (\d+) second/.exec(t);
  if (t.includes('nicht_zugelassen')) return 'Für diese Adresse ist noch kein Zugang vorgesehen. Bitte wende dich an einen Administrator.';
  if (sek) return `Es wurde gerade erst ein Code geschickt. Einen neuen gibt es in ${sek[1]} Sekunden.`;
  if (f.code === 'over_email_send_rate_limit' || f.code === 'over_request_rate_limit' || f.status === 429) return 'Derzeit werden zu viele Codes angefordert. Bitte versuch es später nochmals.';
  if (f.code === 'otp_expired' || f.code === 'invalid_credentials' || f.status === 403) return 'Der Code stimmt nicht oder gilt nicht mehr. Es gilt immer nur der zuletzt geschickte.';
  if (f.code === 'email_address_invalid' || f.code === 'validation_failed') return 'Bitte eine gültige Mailadresse eingeben.';
  return 'Das hat nicht geklappt. Bitte versuch es nochmals.';
};
const pruefe = ({ data, error }) => { if (!error) return data; if (istNetz(error)) throw new Stoerung('netz', KEIN_NETZ); throw new Stoerung('fehler', AUTHTEXT(error)); };

export const codeAnfordern = async mail => { pruefe(await auth.signInWithOtp({ email: mail, options: { shouldCreateUser: true } })); };
export const codePruefen = async (mail, code) => { pruefe(await auth.verifyOtp({ email: mail, token: code, type: 'email' })); };
/** Meldet nur dieses Gerät ab. Gelingt auch ohne Netz. */
export const abmelden = async () => { try { await auth.signOut({ scope: 'local' }); } catch { /* unten wird in jedem Fall gelöscht */ } try { localStorage.removeItem('lp-app-anmeldung'); } catch { /* kein Speicher */ } };

/** Mit welcher Adresse dieses Gerät angemeldet ist. */
export const meineAdresse = () => { try { return JSON.parse(localStorage.getItem('lp-app-anmeldung'))?.user?.email || ''; } catch { return ''; } };
const gemerkteAnmeldung = () => { try { return !!localStorage.getItem('lp-app-anmeldung'); } catch { return false; } };
async function ausweis() {
  if (navigator.onLine === false) throw gemerkteAnmeldung() ? new Stoerung('netz', KEIN_NETZ) : new Stoerung('abgemeldet'); // nicht auf Wiederholungen des Anmeldebausteins warten
  const { data, error } = await auth.getSession();
  if (error && istNetz(error)) throw new Stoerung('netz', KEIN_NETZ);
  if (!data?.session) throw new Stoerung('abgemeldet');
  return data.session.access_token;
}
const ABBRUCH_MS = 15000;
/** Ruft einen Befehl des Kerns auf. Ohne bestätigte Antwort gibt es immer eine Störung, nie ein stilles Weitermachen. */
export async function befehl(name, werte = {}, nochmal = true) {
  const token = await ausweis(); let r, t;
  try {
    r = await fetch(`${KERN}/rest/v1/rpc/${name}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(ABBRUCH_MS),
      headers: { apikey: SCHLUESSEL, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(werte) });
    t = await r.text();
  } catch { throw new Stoerung('netz', KEIN_NETZ); }
  let d = null; try { d = t ? JSON.parse(t) : null; } catch { /* keine gültige Antwort */ }
  if (r.ok) return d;
  if (r.status >= 500 || r.status === 429) throw new Stoerung('netz', 'Der Server antwortet gerade nicht. Bitte versuch es gleich nochmals.');
  if (d?.message === 'nicht_angemeldet') throw new Stoerung('unbekannt');
  if (d?.message === 'nicht_freigeschaltet') throw new Stoerung('gesperrt', 'Dein Zugang ist derzeit nicht freigeschaltet.');
  if (d?.message === 'keine_berechtigung') throw new Stoerung('fehler', 'Dafür fehlt dir die Berechtigung.');
  if (r.status === 401) { // Ausweis abgelaufen, z. B. weil die Uhr am Gerät falsch geht: einmal erneuern
    if (nochmal) { const { error } = await auth.refreshSession(); if (error && istNetz(error)) throw new Stoerung('netz', KEIN_NETZ); if (!error) return befehl(name, werte, false); }
    throw new Stoerung('abgemeldet');
  }
  throw new Stoerung('fehler', 'Das hat nicht geklappt. Bitte versuch es nochmals.');
}

const GRUND = {
  name_fehlt: 'Bitte Vor- und Nachnamen eingeben.', telefon_ungueltig: 'Bitte eine gültige Telefonnummer eingeben.', mail_ungueltig: 'Die Mailadresse ist ungültig.',
  klasse_fehlt: 'Bitte mindestens eine Klasse wählen.', klasse_unbekannt: 'Diese Klasse gibt es nicht.', grundeinstellung_fehlt: 'Bitte wählen, was für leere Tage gilt.',
  zustimmung_fehlt: 'Ohne Zustimmung ist keine Anmeldung möglich.', schon_angemeldet: 'Du bist schon angemeldet.',
  schon_frei: 'An diesem Tag gibt es ohnehin keine Prüfungen.', bezeichnung_fehlt: 'Bitte eine kurze Bezeichnung eingeben, höchstens 60 Zeichen.', termine_vorhanden: 'Das geht nicht: An diesem Tag gibt es eine laufende Suche oder einen Börsentermin. Bitte klär das zuerst mit den Kollegen.',
  tag_vorbei: 'Bitte einen Tag ab heute wählen.', schon_dabei: 'Diese Person ist schon dabei. Du findest sie unter „Personen“.', nicht_aktiv: 'Dafür muss die Person zuerst freigeschaltet sein.', eigene_person: 'Dich selbst löschst du im Menü mit „Austreten“.',
  letzter_administrator: 'Das geht nicht: Es muss immer mindestens ein Administrator übrig bleiben.', nicht_gefunden: 'Das gibt es nicht mehr.', keine_berechtigung: 'Dafür fehlt dir die Berechtigung.',
  monat_vorbei: 'Dieser Monat ist schon vorbei.', monat_noch_nicht_offen: 'Die Einteilung für diesen Monat lässt sich noch nicht eintragen.', monat_zu_weit_weg: 'Dieser Monat ist zu weit weg.', tag_nicht_im_monat: 'Ein Tag liegt nicht in diesem Monat.', tage_fehlen: 'Es ist kein Tag gewählt.', vorschlag_nicht_mehr_aktuell: 'Dieser Vorschlag ist nicht mehr aktuell.',
  kein_pruefungstag: 'An diesem Tag gibt es keine Prüfungen (Sonntag oder Feiertag).', zu_knapp: 'Für diesen Tag ist es zu spät. Bitte ruf beim Verkehrsamt an.', angebot_laeuft_schon: 'Für diesen Tag suchst du schon Ersatz.',
  noch_nicht_fix: 'Dieser Termin ist noch nicht fix. Erst muss das Verkehrsamt informiert sein.', hinweise_zu_lang: 'Die Hinweise sind zu lang, höchstens 500 Zeichen.', grund_zu_lang: 'Der Grund ist zu lang, höchstens 500 Zeichen.',
  nicht_mehr_aktiv: 'Leider zu spät: Der Termin ist schon vergeben oder die Anfrage nicht mehr offen.', nicht_moeglich: 'Das geht nicht mehr: Dieser Tag passt bei dir nicht mehr.', nicht_mehr_moeglich: 'Das geht nicht mehr, der Stand hat sich geändert.', push_aus: 'Mitteilungen sind ausgeschaltet.', push_test_zu_oft: 'Bitte warte kurz, bevor du noch eine Testnachricht schickst.',
  eigenes_angebot_laeuft: 'Du suchst für diesen Tag gerade Ersatz. Zieh zuerst dein Angebot zurück.'
};
export const grundText = g => GRUND[g] || 'Das ist nicht möglich.';
