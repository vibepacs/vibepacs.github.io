// Worklist: searchable, sortable study list with report status and local DICOM import.
import { T, h, toast, modal, fmtDate, fmtTime, getLang, setLang } from '../util.js';
import { allStudies, importFiles, removeLocalStudy } from '../archive.js';
import { getReports, getEvaluation, audit, countUse, remoteConfigured, getPrefs, setPref } from '../store.js';
import { currentUser, logout, isDemoUser } from '../auth.js';
import { getActiveDemoList, countViews } from '../store.js';
import { manageDialog, addToActiveList } from './demolist.js';
import { showGuide, showGuideOnce } from './guide.js';
import { pathPanel } from './path.js';
import { TASKS } from '../protocol.js';
import { getSite, loc } from '../site.js';

const MODALITY = () => ({ CT: 'CT', MR: T('MRT', 'MRI'), DX: T('Röntgen', 'Radiography'), CR: T('Röntgen', 'Radiography'), US: T('Sonografie', 'Ultrasound'), MG: T('Mammografie', 'Mammography'), PT: 'PET', NM: T('Nuklearmedizin', 'Nuclear medicine'), XA: T('Angiografie', 'Angiography') });
const modalityText = (s) => s.modalities.map((m) => MODALITY()[m] || m).join(', ');
const regionText = (s) => loc(s.region) || '–';

export function worklistScreen(root, nav, rerender) {
  const user = currentUser();
  const f = { q: '', modality: '', status: '', sort: getPrefs().wlSort3 || 'no', dir: getPrefs().wlDir3 || 1 };
  const tbody = h('tbody');
  const count = h('span.muted');
  const expanded = new Set(getPrefs().wlOpen || []);
  let selected = 0, rows = [];

  const statusOf = (s) => getReports()[s.uid]?.status || 'new';
  const statusLabel = { new: T('Unbefundet', 'Unread'), draft: T('Entwurf', 'Draft'), final: T('Freigegeben', 'Final') };
  const images = (s) => s.series.reduce((a, r) => a + r.instances.length, 0);
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  // Sortable columns act on the patient level; studies inside a patient are always newest first.
  const cols = [
    ['no', T('Nr.', 'No.'), (g) => g.no], ['name', T('Patient', 'Patient'), (g) => g.no],
    ['mod', T('Modalität', 'Modality'), (g) => g.modality], ['region', T('Körperregion', 'Body region'), (g) => g.region],
    ['n', T('Untersuchungen', 'Studies'), (g) => g.studies.length], ['date', T('Letzte Untersuchung', 'Latest study'), (g) => g.studies[0].date],
    ['sex', T('G/Alter', 'Sex/age'), (g) => g.sexAge], ['status', T('Status', 'Status'), (g) => g.unread],
  ];

  function groups() {
    const q = f.q.trim().toLowerCase();
    const by = new Map();
    for (const s of allStudies()) {
      const key = s.patient.id || s.uid;
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(s);
    }
    const out = [];
    for (const [key, all] of by) {
      all.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
      const text = all.map((s) => [s.patient.name, s.patient.id, s.description, s.accession, s.collection, modalityText(s), regionText(s), s.modalities.join(' '), s.series.map((r) => r.description).join(' ')].join(' ')).join(' ').toLowerCase();
      if (q && !text.includes(q)) continue;
      const studies = all.filter((s) => (!f.modality || s.modalities.includes(f.modality)) && (!f.status || statusOf(s) === f.status));
      if (!studies.length) continue;
      const first = studies[0];
      out.push({ key, studies, no: first.caseNo ?? 999, name: first.patient.name, id: first.patient.id,
        modality: uniq(studies.map(modalityText)).join(', '), region: uniq(studies.map(regionText)).join(', '),
        sexAge: `${first.patient.sex || ''} ${first.patient.age || ''}`.trim(), unread: studies.filter((s) => statusOf(s) !== 'final').length,
        local: first.local });
    }
    const get = cols.find((c) => c[0] === f.sort)[2];
    return out.sort((a, b) => { const x = get(a), y = get(b); return ((typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) || a.no - b.no) * f.dir; });
  }

  function toggle(key) {
    if (expanded.has(key)) expanded.delete(key); else expanded.add(key);
    setPref('wlOpen', [...expanded]);
    fill();
  }

  function fill() {
    const gs = groups();
    rows = [];
    for (const g of gs) {
      rows.push({ g });
      if (expanded.has(g.key)) g.studies.forEach((s, i) => rows.push({ g, s, i }));
    }
    selected = Math.min(selected, Math.max(0, rows.length - 1));
    tbody.replaceChildren(...rows.map((r, i) => {
      const sel = i === selected ? '.sel' : '';
      if (!r.s) {
        const g = r.g, open = expanded.has(g.key);
        return h(`tr.ptrow${open ? '.open' : ''}${sel}`, { onclick: () => { selected = i; toggle(g.key); }, title: T('Klicken, um die Untersuchungen ein- oder auszublenden', 'Click to show or hide the studies') },
          h('td.no', g.no === 999 ? '–' : g.no),
          h('td', h('span.twisty', open ? '▾' : '▸'), h('b', g.name), h('span.muted.pid', g.id)),
          h('td', h('span.mod', g.modality)), h('td', g.region),
          h('td', h('span.stack', { title: T('Anzahl Untersuchungen', 'Number of studies') }, g.studies.length), g.studies.length > 1 ? T(' Untersuchungen', ' studies') : T(' Untersuchung', ' study')),
          h('td', fmtDate(g.studies[0].date)), h('td', g.sexAge || '–'),
          h('td', g.unread ? h('span.badge.new', `${g.unread} ${T('offen', 'open')}`) : h('span.badge.final', T('alle freigegeben', 'all final'))),
          h('td.actions', ''));
      }
      const s = r.s, st = statusOf(s);
      const role = r.g.studies.length > 1 ? (r.i === 0 ? T('aktuell', 'current') : T('Voruntersuchung', 'prior')) : '';
      return h(`tr.strow${sel}`, { onclick: () => { selected = i; mark(); }, ondblclick: () => open(s) },
        h('td', ''),
        h('td.sub', h('span.branch', r.i === r.g.studies.length - 1 ? '└' : '├'), `${fmtDate(s.date)} ${fmtTime(s.time)}`, role ? h('span.chip', role) : null),
        h('td', h('span.mod.light', modalityText(s))), h('td', regionText(s)),
        h('td', { colSpan: 2 }, s.description || '–'),
        h('td.muted', `${s.series.length} ${T('Serien', 'series')} · ${images(s)} ${T('Bilder', 'images')}`),
        h('td', h(`span.badge.${st}`, statusLabel[st])),
        h('td.actions', h('button', { title: T('Zur Demonstrationsliste hinzufügen', 'Add to the demonstration list'), onclick: (e) => { e.stopPropagation(); addToActiveList(s, {}, updateDemoBtn); } }, '+ Demo'),
          h('button.primary', { onclick: (e) => { e.stopPropagation(); open(s); } }, T('Öffnen', 'Open')),
          s.local ? h('button.icon', { title: T('Lokale Untersuchung entfernen', 'Remove local study'), onclick: async (e) => { e.stopPropagation(); await removeLocalStudy(s.uid); fill(); } }, '✕') : null));
    }));
    const nStudies = gs.reduce((a, g) => a + g.studies.length, 0);
    count.textContent = `${gs.length} ${T('Patienten', 'patients')} · ${nStudies} ${T('Untersuchungen', 'studies')}`;
    if (!rows.length) tbody.append(h('tr', h('td.muted', { colSpan: 9 }, T('Keine Untersuchungen gefunden.', 'No studies found.'))));
  }
  const mark = () => [...tbody.children].forEach((tr, i) => tr.classList.toggle('sel', i === selected));
  const open = (s) => { countUse('worklist.open'); nav(`#/viewer/${s.uid}`); };

  const head = h('tr', cols.map(([id, label]) => h('th', { onclick: () => { if (f.sort === id) f.dir = -f.dir; else { f.sort = id; f.dir = 1; } setPref('wlSort3', f.sort); setPref('wlDir3', f.dir); renderHead(); fill(); } }, label, h('span.sort', ''))), h('th', ''));
  function renderHead() { [...head.children].forEach((th, i) => { const x = th.querySelector('.sort'); if (x) x.textContent = cols[i]?.[0] === f.sort ? (f.dir > 0 ? ' ▲' : ' ▼') : ''; }); }

  const demoBtn = h('button', { onclick: () => manageDialog(nav, updateDemoBtn, () => rerender()) });
  function updateDemoBtn() { const l = getActiveDemoList(); demoBtn.textContent = l ? `${T('Demo-Liste', 'Demo list')}: ${l.name} (${l.cases.length} ${T('Pat.', 'pat.')}, ${countViews(l)} ${T('Ansichten', 'views')})` : T('Demo-Listen', 'Demo lists'); }
  updateDemoBtn();

  const modalities = [...new Set(allStudies().flatMap((s) => s.modalities))].sort();
  const fileInput = h('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => doImport(e.target.files) });
  const dirInput = h('input', { type: 'file', webkitdirectory: true, hidden: true, onchange: (e) => doImport(e.target.files) });
  async function doImport(files) {
    if (!files?.length) return;
    const note = h('div.toast.info', '');
    document.body.append(note);
    const res = await importFiles(files, (i, n) => { note.textContent = `${T('Importiere', 'Importing')} ${i}/${n} …`; });
    note.remove();
    audit('import.local', res); countUse('import');
    toast(`${res.imported} ${T('Objekte importiert', 'objects imported')}${res.skipped ? `, ${res.skipped} ${T('übersprungen', 'skipped')}` : ''}. ${T('Die Dateien bleiben in diesem Browser.', 'Files stay in this browser.')}`, res.imported ? 'ok' : 'warn', 6000);
    fill();
  }

  function onKey(e) {
    if (e.target.matches('input, textarea, select') || document.querySelector('.modal-back')) return;
    if (e.key === 'ArrowDown') { selected = Math.min(rows.length - 1, selected + 1); mark(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { selected = Math.max(0, selected - 1); mark(); e.preventDefault(); }
    else if (e.key === 'Enter' && rows[selected]) { if (rows[selected].s) open(rows[selected].s); else toggle(rows[selected].g.key); }
    else if (e.key === 'ArrowRight' && rows[selected] && !rows[selected].s && !expanded.has(rows[selected].g.key)) toggle(rows[selected].g.key);
    else if (e.key === 'ArrowLeft' && rows[selected] && expanded.has(rows[selected].g.key)) { const k = rows[selected].g.key; selected = rows.findIndex((r) => r.g.key === k && !r.s); toggle(k); }
    else if (e.key === '/') { search.focus(); e.preventDefault(); }
  }
  document.addEventListener('keydown', onKey);

  const ev = getEvaluation();
  const nDone = TASKS().filter((t) => ev.tasks[t.id]?.done).length;
  const search = h('input.search', { type: 'search', placeholder: T('Suche: Patient, Modalität, Region, Untersuchung …  ( / )', 'Search: patient, modality, region, study …  ( / )'), oninput: (e) => { f.q = e.target.value; fill(); } });

  function about() {
    const sources = [...new Map(allStudies().filter((s) => s.collection).map((s) => [s.collection, s])).values()];
    modal(T('Über ', 'About ') + getSite().product, [
      getSite().fictitious ? h('p.muted', `${getSite().institution}: ` + T('fiktive Einrichtung. Name, Farben, Fenster-Voreinstellungen und Befundfuß stammen aus config/site.json.', 'fictitious institution. Name, colours, window presets and report footer come from config/site.json.')) : null,
      h('p', T('Dieses System ist ein Forschungsprototyp. Der gesamte Quelltext (DICOM-Parser, Bilddekodierung, Viewer, Arbeitsliste, Befundung, Zugangsverwaltung) wurde von einem KI-Coding-Agenten erzeugt. Die Anwendung läuft vollständig im Browser; es gibt keinen Anwendungsserver.', 'This system is a research prototype. The entire source code (DICOM parser, image decoding, viewer, worklist, reporting, access control) was generated by an AI coding agent. The application runs entirely in the browser; there is no application server.')),
      h('p', h('b', T('Kein Medizinprodukt. Nicht für die klinische Diagnostik.', 'Not a medical device. Not for clinical use.'))),
      h('h3', T('Sicherheit', 'Security')),
      h('ul', [
        T('Zugänge: je Konto ein mit dem Passwort verschlüsselter Umschlag (PBKDF2-SHA-256, 310 000 Runden, AES-256-GCM); keine Passwörter oder Hashes auf dem Server.', 'Accounts: one envelope per account encrypted with its password (PBKDF2-SHA-256, 310,000 iterations, AES-256-GCM); no passwords or hashes on a server.'),
        T('Sitzung nur im Arbeitsspeicher des Tabs; automatische Abmeldung nach Inaktivität; Sperre nach wiederholten Fehlversuchen.', 'Session kept only for the browser tab; automatic sign-out after inactivity; lock-out after repeated failed sign-ins.'),
        T('Strikte Content-Security-Policy: nur eigener Code, keine eingebetteten Skripte, keine Fremdbibliotheken.', 'Strict content security policy: own code only, no inline scripts, no third-party libraries.'),
        T('Integritätsprüfung: jedes Bildobjekt wird gegen seinen SHA-256-Wert aus dem Archivindex geprüft.', 'Integrity check: every image object is verified against the SHA-256 recorded in the archive index.'),
        T('Ergebnisablage: je Rater ein eigenes Schreib-Kennwort (HMAC), Lesen nur für die Studienleitung, Protokoll der Aktionen wird mit übertragen.', 'Result store: one write credential per rater (HMAC), read access for the study lead only, the audit trail is uploaded with the results.'),
      ].map((x) => h('li', x))),
      h('p.muted', T('Nicht vorhanden: serverseitige Zugriffskontrolle für die Bilddaten (sie sind öffentlich), Zwei-Faktor-Anmeldung, Verschlüsselung gespeicherter Daten, unabhängige Sicherheitsprüfung.', 'Not provided: server-side access control for the image data (they are public), two-factor sign-in, encryption of stored data, independent security testing.')),
      h('h3', T('Bilddaten', 'Image data')),
      h('p', T('Öffentliche, anonymisierte Daten aus den NCI Imaging Data Commons / The Cancer Imaging Archive:', 'Public, de-identified data from the NCI Imaging Data Commons / The Cancer Imaging Archive:')),
      h('ul', sources.map((s) => h('li', `${s.collection} – ${s.license} – `, h('a', { href: `https://doi.org/${s.doi}`, target: '_blank', rel: 'noopener' }, `doi:${s.doi}`)))),
      h('p.muted', T('Lokal importierte DICOM-Dateien verlassen Ihren Browser nicht.', 'Locally imported DICOM files never leave your browser.')),
    ]);
  }

  root.append(h('div.page.worklist',
    h('header.page-head',
      h('div.logo.small', h('span.logo-mark', '◧'), h('div', h('h1', getSite().product), getSite().institution ? h('small.inst', [getSite().institution, loc(getSite().department)].filter(Boolean).join(' · ')) : null)),
      h('span.warn-chip', T('Nicht für die klinische Diagnostik', 'Not for clinical use')),
      h('div.spacer'),
      isDemoUser() ? null : h('button.primary.eval-btn', { onclick: () => nav('#/evaluation') }, `${T('Bewertung', 'Evaluation')} (${nDone}/${TASKS().length})`),
      user.role === 'admin' ? h('button', { onclick: () => nav('#/admin') }, T('Verwaltung', 'Admin')) : null,
      h('button', { onclick: showGuide }, T('Anleitung', 'Guide')),
      isDemoUser() ? null : h('button', { onclick: about }, T('Info', 'About')),
      h('button', { onclick: () => { setLang(getLang() === 'de' ? 'en' : 'de'); rerender(); } }, getLang() === 'de' ? 'EN' : 'DE'),
      h('span.user', `${user.name}`, h('small', remoteConfigured() ? T('zentrale Ergebnisablage', 'central result store') : T('lokaler Modus', 'local mode'))),
      h('button', { onclick: () => { audit('logout'); logout(); nav('#/login'); } }, T('Abmelden', 'Sign out'))),
    isDemoUser() ? null : pathPanel({
      openPatient: (id) => { const st = allStudies().filter((s) => s.patient.id === id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (st) open(st); },
      openDemoLists: () => manageDialog(nav, updateDemoBtn, rerender),
      openFinal: () => nav('#/evaluation') }),
    h('div.filters', search,
      h('select', { onchange: (e) => { f.modality = e.target.value; fill(); } }, h('option', { value: '' }, T('Alle Modalitäten', 'All modalities')), modalities.map((m) => h('option', m))),
      h('select', { onchange: (e) => { f.status = e.target.value; fill(); } }, h('option', { value: '' }, T('Alle Status', 'All statuses')), Object.entries(statusLabel).map(([k, v]) => h('option', { value: k }, v))),
      count, h('div.spacer'), demoBtn, fileInput, dirInput,
      h('button', { onclick: () => fileInput.click(), title: T('DICOM-Dateien in diesen Browser laden (bleiben lokal)', 'Load DICOM files into this browser (they stay local)') }, T('DICOM-Dateien importieren', 'Import DICOM files')),
      h('button', { onclick: () => dirInput.click() }, T('Ordner importieren', 'Import folder'))),
    h('div.table-scroll', h('table.wl', h('thead', head), tbody)),
    h('footer.muted.small', T('Patient anklicken, um die Untersuchungen zu sehen; „Öffnen“ oder Doppelklick startet den Viewer. Bilddaten: NCI Imaging Data Commons (CC BY) – Details unter „Info“.', 'Click a patient to see the studies; "Open" or double-click starts the viewer. Image data: NCI Imaging Data Commons (CC BY) – see "About".'))));
  renderHead(); fill();
  showGuideOnce(rerender);
  const drop = (e) => { e.preventDefault(); doImport(e.dataTransfer.files); };
  const over = (e) => e.preventDefault();
  root.addEventListener('dragover', over); root.addEventListener('drop', drop);
  return () => { document.removeEventListener('keydown', onKey); root.removeEventListener('dragover', over); root.removeEventListener('drop', drop); };
}
