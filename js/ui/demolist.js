// Demonstration lists for clinical conferences. A list holds patients; each patient holds one
// or more snapshots (study, series, image, window, zoom) with notes. A list can be arranged and
// presented as a session that steps through all snapshots, patient by patient.
import { T, h, toast, modal, fmtDate, uid } from '../util.js';
import { findStudy, allStudies, stackOf } from '../archive.js';
import { thumbnail } from '../viewer/render.js';
import { getDemoLists, saveDemoLists, getActiveDemoList, addToDemoList, countViews, setPref, countUse, audit } from '../store.js';
import { taskDebrief } from './evaluation.js';

function createList(name) {
  const lists = getDemoLists();
  const list = { id: uid(), name: name.trim().slice(0, 60), created: new Date().toISOString(), cases: [] };
  lists.push(list); saveDemoLists(lists); setPref('demoList', list.id);
  countUse('demolist.create'); audit('demolist.create', { list: list.name });
  return list;
}

function askNewList() {
  const name = window.prompt(T('Name der Demonstrationsliste (z. B. „Tumorkonferenz Dienstag“):', 'Name of the demonstration list (e.g. "Tumor board Tuesday"):'), '');
  return name && name.trim() ? createList(name) : null;
}

/**
 * Adds a study or a snapshot to a demonstration list. The reader picks the list (the one used
 * last is preselected, Enter confirms) or creates a new one.
 */
export function addToActiveList(study, view, onChange) {
  const add = (list) => {
    setPref('demoList', list.id);
    const r = addToDemoList(list.id, study.patient.id, { studyUid: study.uid, ...view });
    countUse(view?.seriesUid ? 'demolist.snapshot' : 'demolist.add');
    const n = r.list.cases.find((c) => c.patientId === study.patient.id).views.length;
    toast(r.added ? T(`${study.patient.name}: ${view?.seriesUid ? 'Snapshot' : 'Untersuchung'} in „${list.name}“ (${n} Ansicht${n === 1 ? '' : 'en'} für diesen Patienten)`, `${study.patient.name}: ${view?.seriesUid ? 'snapshot' : 'study'} added to "${list.name}" (${n} view${n === 1 ? '' : 's'} for this patient)`)
      : T('Diese Untersuchung ist bereits in der Liste.', 'This study is already in the list.'), r.added ? 'ok' : 'info');
    onChange?.();
  };
  const lists = getDemoLists(), active = getActiveDemoList();
  if (!lists.length) { const l = askNewList(); if (l) add(l); return; }
  let close = () => {};
  const preferred = lists.find((l) => l.id === active?.id) || lists[0];
  // Enter adds to the highlighted list wherever the keyboard focus happens to be.
  const onKey = (e) => { if (e.key === 'Enter' && !e.target.matches('button')) { e.preventDefault(); e.stopPropagation(); pick(preferred); } };
  document.addEventListener('keydown', onKey, true);
  const pick = (l) => { close(); add(l); };
  const buttons = lists.map((l) => h(`button.list-pick${l.id === active?.id ? '.primary' : ''}`, { onclick: () => pick(l) },
    h('b', l.name), h('small', `${l.cases.length} ${T('Patienten', 'patients')} · ${countViews(l)} ${T('Ansichten', 'views')}${l.cases.some((c) => c.patientId === study.patient.id) ? ' · ' + T('enthält diesen Patienten', 'contains this patient') : ''}`)));
  close = modal(T('In welche Demonstrationsliste?', 'Add to which demonstration list?'), [
    h('p.muted', `${study.patient.name} · ${view?.seriesUid ? T('Snapshot der aktuellen Ansicht', 'snapshot of the current view') : T('ganze Untersuchung', 'whole study')}`),
    h('div.list-picks', buttons),
    h('div.row', h('button', { onclick: () => { close(); const l = askNewList(); if (l) add(l); } }, '+ ' + T('Neue Liste …', 'New list …')), h('div.spacer'), h('small.muted', T('Enter übernimmt die markierte Liste', 'Enter adds to the highlighted list')))], { onClose: () => document.removeEventListener('keydown', onKey, true) });
  setTimeout(() => (buttons[lists.findIndex((l) => l.id === active?.id)] || buttons[0])?.focus(), 30);
}

const patientName = (c) => allStudies().find((s) => s.patient.id === c.patientId)?.patient.name || c.patientId;
function viewText(v) {
  const st = findStudy(v.studyUid);
  if (!st) return T('Untersuchung nicht mehr vorhanden', 'Study no longer available');
  const se = v.seriesUid ? st.series.find((s) => s.uid === v.seriesUid) : null;
  const head = `${st.modalities.join('/')} ${fmtDate(st.date)}`;
  return se ? `${head} · ${T('Serie', 'series')} ${se.number} ${se.description || ''} · ${T('Bild', 'image')} ${(v.index ?? 0) + 1}` : `${head} · ${T('ganze Untersuchung', 'whole study')}`;
}
function viewThumb(v) {
  const box = h('div.demo-thumb');
  const st = findStudy(v.studyUid), se = st && (st.series.find((s) => s.uid === v.seriesUid) || st.series[0]);
  if (se) { const stack = stackOf(st, se); stack.getFrame(v.seriesUid ? Math.min(v.index ?? 0, stack.length - 1) : Math.floor((stack.length - 1) / 2)).then((f) => box.append(thumbnail(v.wc != null && !f.color ? { ...f, wc: v.wc, ww: v.ww } : f, 64))).catch(() => {}); }
  return box;
}

/** All presentable snapshots of a list in order, with their position inside the patient. */
function flatten(list) {
  const out = [];
  list.cases.forEach((c, ci) => c.views.forEach((v, vi) => { if (findStudy(v.studyUid)) out.push({ c, v, ci, vi }); }));
  return out;
}
export const sessionUrl = (list, n) => { const f = flatten(list)[n]; return `#/viewer/${encodeURIComponent(f.v.studyUid)}?demo=${encodeURIComponent(list.id)}&i=${n}`; };

/** Dialog to arrange, annotate and start a list. */
export function manageDialog(nav, onChange) {
  const body = h('div.demo-manage');
  let close = () => {};
  const render = () => {
    // Work on one copy of the stored lists so that every change below is saved.
    const lists = getDemoLists(), activeId = getActiveDemoList()?.id, list = lists.find((l) => l.id === activeId) || null;
    const save = () => { saveDemoLists(lists); onChange?.(); };
    const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; save(); render(); };
    const arrows = (arr, i) => [
      h('button.icon', { title: T('Nach oben', 'Move up'), disabled: i === 0, onclick: () => move(arr, i, -1) }, '↑'),
      h('button.icon', { title: T('Nach unten', 'Move down'), disabled: i === arr.length - 1, onclick: () => move(arr, i, 1) }, '↓'),
      h('button.icon', { title: T('Entfernen', 'Remove'), onclick: () => { arr.splice(i, 1); save(); render(); } }, '✕')];
    body.replaceChildren(...[
      h('div.row', h('select', { onchange: (e) => { setPref('demoList', e.target.value); onChange?.(); render(); } }, lists.map((l) => h('option', { value: l.id, selected: l === list }, `${l.name} (${l.cases.length} ${T('Patienten', 'patients')}, ${countViews(l)} ${T('Ansichten', 'views')})`))),
        h('button', { onclick: () => { if (askNewList()) { onChange?.(); render(); } } }, T('Neue Liste', 'New list')),
        list ? h('button', { onclick: () => { const n = window.prompt(T('Neuer Name:', 'New name:'), list.name); if (n && n.trim()) { list.name = n.trim().slice(0, 60); save(); render(); } } }, T('Umbenennen', 'Rename')) : null,
        list ? h('button', { onclick: () => { if (window.confirm(T('Liste löschen?', 'Delete this list?'))) { lists.splice(lists.indexOf(list), 1); save(); render(); } } }, T('Löschen', 'Delete')) : null),
      !list ? h('p.muted', T('Noch keine Liste. „Neue Liste“ anlegen, dann in der Arbeitsliste („+ Demo“) oder im Viewer (Snapshot, Taste D) Fälle hinzufügen.', 'No list yet. Create one with "New list", then add cases from the worklist ("+ Demo") or the viewer (snapshot, key D).')) : null,
      list && !list.cases.length ? h('p.muted', T('Die Liste ist leer. Jeder Patient erscheint einmal; weitere Snapshots desselben Patienten werden darunter gesammelt.', 'The list is empty. Each patient appears once; further snapshots of the same patient are collected under it.')) : null,
      list ? h('div.demo-items', list.cases.map((c, ci) => h('div.demo-case',
        h('div.demo-case-head', h('span.no', ci + 1), h('b', patientName(c)), h('span.muted', `${c.views.length} ${c.views.length === 1 ? T('Ansicht', 'view') : T('Ansichten', 'views')}`),
          h('input', { type: 'text', placeholder: T('Fragestellung / Notiz zum Patienten', 'Question / note for this patient'), value: c.note || '', onchange: (e) => { c.note = e.target.value.slice(0, 200); save(); } }),
          ...arrows(list.cases, ci)),
        c.views.map((v, vi) => h('div.demo-view', viewThumb(v), h('div.grow', h('span', viewText(v)),
          h('input', { type: 'text', placeholder: T('Notiz zu dieser Ansicht', 'Note for this view'), value: v.note || '', onchange: (e) => { v.note = e.target.value.slice(0, 200); save(); } })),
          ...arrows(c.views, vi)))))) : null,
      list && flatten(list).length ? h('div.row', h('button.primary.big', { onclick: () => {
        countUse('demolist.start'); audit('demolist.start', { list: list.name, patients: list.cases.length, views: countViews(list) });
        close(); nav(sessionUrl(list, 0));
      } }, T('Sitzung starten', 'Start session'))) : null,
    ].filter(Boolean));
  };
  render();
  close = modal(T('Demonstrationslisten', 'Demonstration lists'), body, { wide: true });
}

/** Bar shown in the viewer while a session runs. Returns null if the parameters do not match. */
export function sessionBar(params, nav) {
  const list = getDemoLists().find((l) => l.id === params.get('demo'));
  const flat = list ? flatten(list) : [], n = Number(params.get('i')), cur = flat[n];
  if (!cur) return null;
  const end = () => taskDebrief(['demolist'], T('Bewertung: Demonstrationsliste', 'Evaluation: demonstration list'), () => nav('#/worklist'));
  const go = (k) => nav(sessionUrl(list, k));
  const note = [cur.c.note, cur.v.note].filter(Boolean).join(' — ');
  const el = h('div.session-bar',
    h('b', `${T('Demonstration', 'Demonstration')}: ${list.name}`),
    h('span.count', `${T('Patient', 'Patient')} ${cur.ci + 1}/${list.cases.length}`), h('span.count', `${T('Ansicht', 'View')} ${cur.vi + 1}/${cur.c.views.length}`),
    h('span.note', note), h('div.spacer'),
    h('button', { disabled: n === 0, onclick: () => go(n - 1) }, '‹ ' + T('Zurück', 'Previous')),
    h('button.primary', { disabled: n >= flat.length - 1, onclick: () => go(n + 1) }, T('Weiter', 'Next') + ' ›'),
    h('button', { onclick: end }, T('Sitzung beenden', 'End session')));
  const onKey = (e) => {
    if (e.target.matches('input, textarea, select') || document.querySelector('.modal-back')) return;
    if (e.key === 'n' && n < flat.length - 1) go(n + 1); else if (e.key === 'b' && n > 0) go(n - 1);
  };
  document.addEventListener('keydown', onKey);
  return { el, item: cur.v, end, dispose: () => document.removeEventListener('keydown', onKey) };
}
