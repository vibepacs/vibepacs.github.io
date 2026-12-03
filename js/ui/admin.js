// Administration: create the encrypted access file, collect and summarise evaluations,
// inspect the audit trail.
import { T, h, toast, download, fmtDateTime, fmtNum, modal } from '../util.js';
import { sealAccount, randomPassword, uploadCredential, loadConfig, KDF_ITERATIONS, currentUser } from '../auth.js';
import { fetchAllRemote, deleteRemote, remoteConfigured, getAudit, getEvaluation } from '../store.js';
import { TASKS, OVERALL, SUS, PROFILE, COMPLETION, susScore, REGISTRATION_CASES, REGISTRATION_SCALE } from '../protocol.js';
import { summarize, latestPerReader as latest, isTestReader } from '../stats.js';

const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const sd = (a) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const iqr = (a) => { if (!a.length) return [NaN, NaN]; const s = [...a].sort((x, y) => x - y); const q = (p) => { const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }; return [q(0.25), q(0.75)]; };

export function adminScreen(root, nav) {
  if (currentUser()?.role !== 'admin') { root.append(h('div.center', T('Kein Zugriff.', 'Access denied.'))); return () => {}; }
  const page = h('div.page');
  let evaluations = [], serverRows = [], includeTest = false;

  // ----- access file ---------------------------------------------------------------
  const endpoint = h('input', { type: 'url', placeholder: 'https://vibepacs-log.<account>.workers.dev' });
  const secret = h('input', { type: 'password', placeholder: 'STUDY_SECRET', autocomplete: 'off' });
  const userRows = h('tbody');
  const addUser = (id = '', name = '', role = 'reader') => {
    const tr = h('tr', h('td', h('input', { value: id, placeholder: 'reader01' })), h('td', h('input', { value: name, placeholder: T('Anzeigename', 'Display name') })),
      h('td', h('select', h('option', { value: 'reader', selected: role === 'reader' }, 'reader'), h('option', { value: 'admin', selected: role === 'admin' }, 'admin'))),
      h('td', h('input', { value: randomPassword(), size: 22 })), h('td', h('button.icon', { onclick: () => tr.remove() }, '✕')));
    userRows.append(tr);
  };
  loadConfig().then((c) => {
    endpoint.value = c.endpoint || '';
    (c.users?.length ? c.users : [{ id: 'admin', name: 'Admin', role: 'admin' }]).forEach((u) => addUser(u.id, u.name, u.role));
  });
  const pwOut = h('pre.pw-out');
  async function makeAccess() {
    const users = [...userRows.children].map((tr) => { const i = tr.querySelectorAll('input, select'); return { id: i[0].value.trim(), name: i[1].value.trim() || i[0].value.trim(), role: i[2].value, password: i[3].value }; }).filter((u) => u.id);
    if (!users.length || users.some((u) => u.password.length < 10)) { toast(T('Mindestens ein Zugang; Passwörter ≥ 10 Zeichen.', 'At least one account; passwords ≥ 10 characters.'), 'warn'); return; }
    if (new Set(users.map((u) => u.id.toLowerCase())).size !== users.length) { toast(T('Kennungen müssen eindeutig sein.', 'User IDs must be unique.'), 'warn'); return; }
    if (secret.value && !/^https:\/\/[\w.-]+/.test(endpoint.value.trim())) { toast(T('Adresse des Ergebnis-Servers angeben (https://…).', 'Enter the result server address (https://…).'), 'warn'); return; }
    const sealed = [];
    for (const u of users) sealed.push(await sealAccount(u, u.password, { token: secret.value ? await uploadCredential(secret.value, u.id, u.role) : null }));
    const cfg = { version: 1, iterations: KDF_ITERATIONS, endpoint: secret.value ? endpoint.value.trim() : null, users: sealed };
    download('access.json', JSON.stringify(cfg, null, 1));
    pwOut.textContent = users.map((u) => `${u.id}\t${u.password}\t(${u.role})`).join('\n');
    toast(T('access.json erzeugt – nach pacs/config/access.json committen. Passwörter jetzt sichern!', 'access.json created – commit it to pacs/config/access.json. Save the passwords now!'), 'ok', 8000);
  }

  // ----- results -------------------------------------------------------------------
  const results = h('div');
  const addFiles = h('input', { type: 'file', multiple: true, accept: '.json', hidden: true, onchange: async (e) => {
    for (const file of e.target.files) { try { const d = JSON.parse(await file.text()); if (d.schema?.startsWith('vibepacs-evaluation')) evaluations.push(d); } catch { /* ignore */ } }
    renderResults();
  } });
  const loadState = h('span.muted', '');
  async function loadRemote() {
    loadState.textContent = T('Lade Ergebnisse vom Server …', 'Loading results from the server …');
    try {
      const all = await fetchAllRemote();
      serverRows = all;
      evaluations = all.filter((r) => r.kind === 'evaluation').map((r) => r.data).filter((e) => e.schema?.startsWith('vibepacs-evaluation'));
      loadState.textContent = `${T('Stand', 'As of')} ${new Date().toLocaleTimeString()} – ${latest(evaluations).length} ${T('Rater', 'raters')}, ${all.length} ${T('gespeicherte Einträge', 'stored records')}`;
    } catch (e) { loadState.textContent = T('Abruf fehlgeschlagen: ', 'Fetch failed: ') + e.message; toast(T('Abruf fehlgeschlagen: ', 'Fetch failed: ') + e.message, 'error'); }
    renderResults();
  }
  const latestPerReader = () => latest(evaluations);
  function csv(list) {
    const tasks = TASKS(), ov = OVERALL();
    const header = ['reader', 'status', 'saved', 'submitted', 'role', 'years', 'clinical_pacs', 'input', 'sus', ...Array.from({ length: 10 }, (_, i) => `sus${i + 1}`),
      ...tasks.flatMap((t) => [`${t.id}_done`, `${t.id}_rating`, `${t.id}_comment`]), ...ov.map(([id]) => id), 'global', 'missing', 'bugs', 'comments',
      ...REGISTRATION_CASES().flatMap((c) => [`reg_${c.id}`, `reg_${c.id}_comment`]), 'auto_registration',
      'series_load_median_ms', 'screen', 'user_agent'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = list.map((e) => [e.reader, e.submitted && !e.partial ? 'final' : 'partial', e.saved, e.submitted, e.profile?.role, e.profile?.years, e.profile?.pacs, e.profile?.input, susScore(e.sus),
      ...Array.from({ length: 10 }, (_, i) => e.sus?.[i]), ...tasks.flatMap((t) => [e.tasks?.[t.id]?.done, e.tasks?.[t.id]?.rating, e.tasks?.[t.id]?.comment]),
      ...ov.map(([id]) => e.overall?.[id]), e.overall?.global, e.overall?.missing, e.overall?.bugs, e.overall?.comments,
      ...REGISTRATION_CASES().flatMap((c) => [e.registration?.[c.id]?.rating, e.registration?.[c.id]?.comment]), JSON.stringify(e.autoRegistration || {}),
      median((e.timings || []).filter((t) => t.name === 'series.load').map((t) => t.ms)), e.client?.screen, e.client?.ua].map(esc).join(','));
    return [header.join(','), ...lines].join('\n');
  }
  /** Everything one rater entered, for checking that results arrive completely. */
  function showReader(e) {
    const label = (pairs, v) => (pairs.find(([k]) => k === v) || [])[1] || (v ?? '–');
    const reg = e.autoRegistration || {};
    modal(`${e.readerName || e.reader} (${e.reader})${isTestReader(e) ? ' · TEST' : ''}`, [
      h('p.muted', `${e.submitted && !e.partial ? T('Abgeschlossen', 'Final') + ' ' + fmtDateTime(e.submitted) : T('Läuft noch – letzter Stand', 'In progress – last saved') + ' ' + fmtDateTime(e.saved)} · SUS ${fmtNum(susScore(e.sus) ?? NaN, 1)}`),
      h('h3', T('Angaben zur Person', 'Profile')),
      h('table.wl', h('tbody', PROFILE().map((f) => h('tr', h('td', f.label), h('td', f.options ? label(f.options, e.profile?.[f.id]) : (e.profile?.[f.id] ?? '–')))))),
      h('h3', T('Aufgaben', 'Tasks')),
      h('table.wl', h('thead', h('tr', [T('Aufgabe', 'Task'), T('Gelöst', 'Completed'), T('Bewertung 1–5', 'Rating 1–5'), T('Kommentar', 'Comment')].map((c) => h('th', c)))),
        h('tbody', TASKS().map((t) => { const x = e.tasks?.[t.id] || {}; return h('tr', h('td', t.title), h('td', x.done ? label(COMPLETION(), x.done) : h('span.badge.new', T('offen', 'open'))), h('td', x.rating ?? '–'), h('td', x.comment || '')); }))),
      h('h3', T('Registrierung der Voruntersuchung', 'Registration of the prior study')),
      h('table.wl', h('thead', h('tr', [T('Fall', 'Case'), T('Urteil des Raters', 'Rater judgement'), T('Automatik', 'Automatic'), T('Übereinstimmung', 'Agreement'), T('von Hand korrigiert', 'corrected manually'), T('Kommentar', 'Comment')].map((c) => h('th', c)))),
        h('tbody', REGISTRATION_CASES().map((c) => { const x = e.registration?.[c.id] || {}; const a = Object.entries(reg).filter(([k]) => k.startsWith(c.id + ':')).map(([, v]) => v)[0] || {};
          return h('tr', h('td', c.label), h('td', x.rating ? label(REGISTRATION_SCALE(), x.rating) : h('span.badge.new', T('offen', 'open'))), h('td', a.auto === undefined ? '–' : a.auto ? T('gelungen', 'succeeded') : T('fehlgeschlagen', 'failed')), h('td', a.score ?? '–'), h('td', a.corrected ? T('ja', 'yes') : a.auto === undefined ? '–' : T('nein', 'no')), h('td', x.comment || '')); }))),
      h('h3', 'System Usability Scale'),
      h('table.wl', h('tbody', SUS().map((q, i) => h('tr', h('td', `${i + 1}. ${q}`), h('td', e.sus?.[i] ?? h('span.badge.new', T('offen', 'open'))))))),
      h('h3', T('Gesamturteil', 'Overall judgement')),
      h('table.wl', h('tbody', OVERALL().map(([id, q]) => h('tr', h('td', q), h('td', e.overall?.[id] ?? h('span.badge.new', T('offen', 'open'))))),
        h('tr', h('td', T('Gesamteindruck im Vergleich zum klinischen PACS', 'Overall impression compared with the clinical PACS')), h('td', e.overall?.global ?? h('span.badge.new', T('offen', 'open')))),
        [['missing', T('Vermisste Funktionen', 'Missing functions')], ['bugs', T('Fehler / Probleme', 'Errors / problems')], ['comments', T('Anmerkungen', 'Comments')]].map(([k, l]) => h('tr', h('td', l), h('td', e.overall?.[k] || '–'))))),
      h('h3', T('Automatisch erfasst', 'Recorded automatically')),
      h('p.muted', `${T('Funktionsnutzung', 'Feature use')}: ${Object.entries(e.usage || {}).map(([k, v]) => `${k} ${v}`).join(', ') || '–'}`),
      h('p.muted', `${T('Protokolleinträge', 'Audit entries')}: ${(e.audit || []).length} · ${T('Ladezeiten', 'load timings')}: ${(e.timings || []).length} · ${e.client?.screen || ''} · ${(e.client?.ua || '').slice(0, 90)}`),
    ], { wide: true });
  }

  async function deleteReader(reader) {
    const keys = serverRows.filter((r) => r.data?.reader === reader).map((r) => r.key);
    if (!keys.length) { evaluations = evaluations.filter((e) => e.reader !== reader); renderResults(); return; }
    if (!window.confirm(T(`Alle ${keys.length} gespeicherten Einträge von „${reader}“ auf dem Server löschen?`, `Delete all ${keys.length} stored records of "${reader}" on the server?`))) return;
    try { for (const k of keys) await deleteRemote(k); toast(T('Gelöscht. Die Liste aktualisiert sich nach einigen Sekunden.', 'Deleted. The list updates after a few seconds.'), 'ok'); } catch (e) { toast(T('Löschen fehlgeschlagen: ', 'Delete failed: ') + e.message, 'error'); }
    serverRows = serverRows.filter((r) => r.data?.reader !== reader); evaluations = evaluations.filter((e) => e.reader !== reader); renderResults();
  }

  function renderResults() {
    const everyone = latestPerReader();
    const list = everyone.filter((e) => includeTest || !isTestReader(e));
    const sus = list.map((e) => susScore(e.sus)).filter((v) => v !== null);
    const glob = list.map((e) => e.overall?.global).filter(Boolean);
    const loads = list.flatMap((e) => (e.timings || []).filter((t) => t.name === 'series.load').map((t) => t.ms / 1000));
    const [q1, q3] = iqr(sus);
    results.replaceChildren(...[
      h('div.stats',
        h('div.stat', h('b', list.length), h('span', includeTest ? T('Reader (inkl. Test)', 'Readers (incl. test)') : T('Reader (ohne Test-Rater)', 'Readers (without test raters)'))),
        h('div.stat', h('b', fmtNum(mean(sus), 1)), h('span', `SUS ${T('Mittelwert', 'mean')} (SD ${fmtNum(sd(sus), 1)})`)),
        h('div.stat', h('b', fmtNum(median(sus), 1)), h('span', `SUS Median (IQR ${fmtNum(q1, 1)}–${fmtNum(q3, 1)})`)),
        h('div.stat', h('b', fmtNum(median(glob), 1)), h('span', T('Gesamt vs. klinisches PACS (Median, 1–5)', 'Overall vs clinical PACS (median, 1–5)'))),
        h('div.stat', h('b', fmtNum(median(loads), 1) + ' s'), h('span', T('Serien-Ladezeit (Median)', 'Series load time (median)')))),
      h('h3', T('Aufgaben', 'Tasks')),
      h('table.wl', h('thead', h('tr', [T('Aufgabe', 'Task'), T('gelöst', 'completed'), T('mit Schwierigkeiten', 'with difficulty'), T('nicht lösbar', 'failed'), T('Bewertung Median (1–5)', 'Rating median (1–5)')].map((c) => h('th', c)))),
        h('tbody', TASKS().map((t) => { const a = list.map((e) => e.tasks?.[t.id] || {}); const n = (v) => a.filter((x) => x.done === v).length;
          return h('tr', h('td', t.title), h('td', n('yes')), h('td', n('partly')), h('td', n('no')), h('td', fmtNum(median(a.map((x) => x.rating).filter(Boolean)), 1))); }))),
      h('h3', T('Automatische Registrierung der Voruntersuchungen', 'Automatic registration of prior studies')),
      h('table.wl', h('thead', h('tr', [T('Fall', 'Case'), ...REGISTRATION_SCALE().map(([, l]) => l), T('automatisch gelungen', 'automatic success'), T('manuell korrigiert', 'corrected manually'), T('Übereinstimmung (Median)', 'Agreement (median)')].map((c) => h('th', c)))),
        h('tbody', summarize(evaluations, { tasks: TASKS().map((t) => ({ id: t.id, label: t.title })), cases: REGISTRATION_CASES(), overall: OVERALL().map(([id]) => id), includePartial: true, includeTest }).registration.map((r) =>
          h('tr', h('td', r.label), h('td', r.counts.exact), h('td', r.counts.minor), h('td', r.counts.major), h('td', r.counts.failed), h('td', `${r.autoOk}/${r.autoRuns}`), h('td', r.corrected), h('td', fmtNum(r.score, 2)))))),
      h('h3', T('Rater – Zeile anklicken, um alle Angaben zu sehen', 'Raters – click a row to see every entry')),
      h('table.wl', h('thead', h('tr', [T('Name', 'Name'), 'ID', 'Status', T('Aufgaben', 'Tasks'), T('Registrierung', 'Registration'), 'SUS', T('Gesamt', 'Overall'), T('Stand', 'Last saved'), ''].map((c) => h('th', c)))),
        h('tbody', everyone.map((e) => { const nt = TASKS().filter((t) => e.tasks?.[t.id]?.done).length, nr = REGISTRATION_CASES().filter((c) => e.registration?.[c.id]?.rating).length;
          return h('tr.clickable', { onclick: () => showReader(e) },
            h('td', h('b', e.readerName || e.reader), isTestReader(e) ? h('span.chip', 'TEST') : null), h('td.muted', e.reader),
            h('td', h(`span.badge.${e.submitted && !e.partial ? 'final' : 'draft'}`, e.submitted && !e.partial ? T('abgeschlossen', 'final') : T('läuft', 'in progress'))),
            h('td', `${nt}/${TASKS().length}`), h('td', `${nr}/${REGISTRATION_CASES().length}`), h('td', fmtNum(susScore(e.sus) ?? NaN, 1)), h('td', e.overall?.global || '–'), h('td', fmtDateTime(e.saved || e.submitted)),
            h('td.actions', h('button', { title: T('Alle Einträge dieses Raters löschen', 'Delete all records of this rater'), onclick: (ev) => { ev.stopPropagation(); deleteReader(e.reader); } }, T('Löschen', 'Delete')))); }))),
      everyone.length ? null : h('p.muted', T('Noch keine Bewertungen geladen.', 'No evaluations loaded yet.')),
      h('label.pill', h('input', { type: 'checkbox', checked: includeTest, onchange: (ev) => { includeTest = ev.target.checked; renderResults(); } }), T('Test-Rater in die Auswertung oben einbeziehen', 'Include test raters in the summary above')),
      h('div.row', h('button', { disabled: !list.length, onclick: () => download('vibepacs-results.csv', csv(list), 'text/csv') }, 'CSV'),
        h('button', { disabled: !list.length, onclick: () => download('vibepacs-results.json', JSON.stringify(list, null, 1)) }, T('JSON (für das Paper)', 'JSON (for the paper)')))].filter(Boolean));
  }

  // ----- own password ----------------------------------------------------------------
  // The new password is typed only here, in the browser. The result is the encrypted account
  // record (the same kind of record that is public in config/access.json); it contains neither
  // the password nor anything that reveals it directly.
  const pw1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: T('Neues Passwort', 'New password') });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: T('Wiederholen', 'Repeat') });
  const pwRecord = h('textarea', { rows: 4, readOnly: true, placeholder: T('Hier erscheint der verschlüsselte Eintrag.', 'The encrypted record appears here.') });
  async function makeOwnRecord() {
    if (pw1.value.length < 6) { toast(T('Mindestens 6 Zeichen.', 'At least 6 characters.'), 'warn'); return; }
    if (pw1.value !== pw2.value) { toast(T('Die beiden Eingaben stimmen nicht überein.', 'The two entries do not match.'), 'warn'); return; }
    const u = currentUser();
    const rec = await sealAccount({ id: u.id, name: u.name, role: u.role }, pw1.value, { token: u.token });
    pwRecord.value = JSON.stringify(rec);
    pw1.value = ''; pw2.value = '';
    try { await navigator.clipboard.writeText(pwRecord.value); toast(T('Eintrag erzeugt und in die Zwischenablage kopiert.', 'Record created and copied to the clipboard.'), 'ok'); } catch { toast(T('Eintrag erzeugt – bitte markieren und kopieren.', 'Record created – please select and copy it.'), 'ok'); }
  }

  const auditLog = getAudit().slice(-200).reverse();
  page.append(
    h('header.page-head', h('button.back', { onclick: () => nav('#/worklist') }, '‹ ' + T('Arbeitsliste', 'Worklist')), h('h1', T('Verwaltung', 'Administration'))),
    h('section', h('h2', T('Ergebnisse der Reader-Studie', 'Reader study results')),
      h('div.row', h('button.primary', { disabled: !remoteConfigured(), onclick: loadRemote }, T('Aktualisieren', 'Refresh')), loadState,
        addFiles, h('button', { onclick: () => addFiles.click() }, T('Bewertungsdateien hinzufügen (.json)', 'Add evaluation files (.json)')),
        h('button', { onclick: () => { const e = getEvaluation(); evaluations.push({ schema: 'vibepacs-evaluation/2', reader: currentUser().id, saved: new Date().toISOString(), partial: !e.submitted, ...e }); renderResults(); } }, T('Eigene Bewertung hinzufügen', 'Add own evaluation'))),
      results),
    h('section', h('h2', T('Mein Passwort ändern', 'Change my password')),
      h('p.muted', T('Das neue Passwort geben Sie nur hier in Ihrem Browser ein. Daraus entsteht ein verschlüsselter Eintrag, den Sie kopieren und weitergeben können (z. B. in den Chat mit Claude); er wird dann in die Zugangsdatei übernommen. Das Passwort selbst verlässt diesen Browser nicht. Hinweis: Die Zugangsdatei ist öffentlich – ein sehr kurzes oder erratbares Passwort ließe sich daran durchprobieren.', 'You type the new password only here in your browser. It produces an encrypted record that you can copy and pass on (for example into the chat with Claude) to be placed in the access file. The password itself never leaves this browser. Note: the access file is public – a very short or guessable password could be found by trying candidates against it.')),
      h('div.form-grid', h('label', T('Neues Passwort', 'New password')), pw1, h('label', T('Wiederholen', 'Repeat')), pw2),
      h('div.row', h('button.primary', { onclick: makeOwnRecord }, T('Verschlüsselten Eintrag erzeugen', 'Create encrypted record'))),
      pwRecord),
    h('section', h('h2', T('Zugänge und Ergebnis-Server', 'Accounts and result server')),
      h('p.muted', T('Erzeugt die Datei config/access.json. Jeder Zugang ist ein mit dem Passwort verschlüsselter Umschlag (PBKDF2 + AES-GCM). Mit Server-Adresse und Studien-Secret (wie im Worker hinterlegt) erhält jeder Zugang ein eigenes Upload-Kennwort; ohne Secret läuft die Installation im lokalen Modus.', 'Creates config/access.json. Each account is an envelope encrypted with its password (PBKDF2 + AES-GCM). With the server address and the study secret (as stored in the worker) each account receives its own upload credential; without a secret the installation runs in local mode.')),
      h('div.form-grid', h('label', T('Ergebnis-Server', 'Result server')), endpoint, h('label', T('Studien-Secret', 'Study secret')), secret),
      h('table.wl.users', h('thead', h('tr', [T('Kennung', 'User ID'), 'Name', T('Rolle', 'Role'), T('Passwort', 'Password'), ''].map((c) => h('th', c)))), userRows),
      h('div.row', h('button', { onclick: () => addUser(`reader${String(userRows.children.length).padStart(2, '0')}`, `Reader ${userRows.children.length}`) }, T('+ Zugang', '+ Account')),
        h('button.primary', { onclick: makeAccess }, T('access.json erzeugen', 'Create access.json'))),
      pwOut),
    h('section', h('h2', T('Protokoll (dieser Browser)', 'Audit trail (this browser)')),
      h('div.table-scroll.short', h('table.wl', h('tbody', auditLog.map((a) => h('tr', h('td', fmtDateTime(a.t)), h('td', a.action), h('td.muted', JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k]) => k !== 't' && k !== 'action'))))))))))
  );
  renderResults();
  root.append(page);
  if (remoteConfigured()) loadRemote();          // results are shown right away
  return () => {};
}
