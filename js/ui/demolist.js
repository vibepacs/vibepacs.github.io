// Demonstration lists: collections of studies (optionally with a bookmarked series, image and
// window) for clinical conferences. A list can be arranged, annotated and presented as a session
// that steps through the cases in the viewer.
import { T, h, toast, modal, fmtDate, uid } from '../util.js';
import { findStudy } from '../archive.js';
import { getDemoLists, saveDemoLists, getActiveDemoList, addToDemoList, setPref, countUse, audit } from '../store.js';
import { taskDebrief } from './evaluation.js';

function createList(name) {
  const lists = getDemoLists();
  const list = { id: uid(), name: name.trim().slice(0, 60), created: new Date().toISOString(), items: [] };
  lists.push(list); saveDemoLists(lists); setPref('demoList', list.id);
  countUse('demolist.create'); audit('demolist.create', { list: list.name });
  return list;
}

function askNewList() {
  const name = window.prompt(T('Name der Demonstrationsliste (z. B. „Tumorkonferenz Dienstag“):', 'Name of the demonstration list (e.g. "Tumor board Tuesday"):'), '');
  return name && name.trim() ? createList(name) : null;
}

/** Adds a study or bookmarked view to the active list (asks for a name if there is none). */
export function addToActiveList(item, onChange) {
  const list = getActiveDemoList() || askNewList();
  if (!list) return;
  addToDemoList(list.id, item);
  countUse(item.seriesUid ? 'demolist.bookmark' : 'demolist.add');
  toast(T(`Zur Liste „${list.name}“ hinzugefügt`, `Added to list "${list.name}"`), 'ok');
  onChange?.();
}

const describe = (it) => {
  const st = findStudy(it.studyUid);
  if (!st) return { title: T('Untersuchung nicht mehr vorhanden', 'Study no longer available'), sub: '' };
  const se = it.seriesUid ? st.series.find((s) => s.uid === it.seriesUid) : null;
  return { st, title: `${st.patient.name} · ${st.modalities.join('/')} · ${fmtDate(st.date)}`,
    sub: se ? `${T('Gemerkte Ansicht', 'Bookmarked view')}: ${T('Serie', 'series')} ${se.number} ${se.description || ''}, ${T('Bild', 'image')} ${(it.index ?? 0) + 1}` : (st.description || '') };
};

export const sessionUrl = (list, i) => `#/viewer/${encodeURIComponent(list.items[i].studyUid)}?demo=${encodeURIComponent(list.id)}&i=${i}`;

/** Dialog to arrange, annotate and start a list. */
export function manageDialog(nav, onChange) {
  const body = h('div.demo-manage');
  let close = () => {};
  const render = () => {
    // Work on one copy of the stored lists so that every change below is saved.
    const lists = getDemoLists(), activeId = getActiveDemoList()?.id, list = lists.find((l) => l.id === activeId) || null;
    const save = () => { saveDemoLists(lists); onChange?.(); };
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= list.items.length) return; [list.items[i], list.items[j]] = [list.items[j], list.items[i]]; save(); render(); };
    body.replaceChildren(...[
      h('div.row', h('select', { onchange: (e) => { setPref('demoList', e.target.value); onChange?.(); render(); } }, lists.map((l) => h('option', { value: l.id, selected: l === list }, `${l.name} (${l.items.length})`))),
        h('button', { onclick: () => { if (askNewList()) { onChange?.(); render(); } } }, T('Neue Liste', 'New list')),
        list ? h('button', { onclick: () => { const n = window.prompt(T('Neuer Name:', 'New name:'), list.name); if (n && n.trim()) { list.name = n.trim().slice(0, 60); save(); render(); } } }, T('Umbenennen', 'Rename')) : null,
        list ? h('button', { onclick: () => { if (window.confirm(T('Liste löschen?', 'Delete this list?'))) { lists.splice(lists.indexOf(list), 1); save(); render(); } } }, T('Löschen', 'Delete')) : null),
      !list ? h('p.muted', T('Noch keine Liste. „Neue Liste“ anlegen und in der Arbeitsliste oder im Viewer Fälle hinzufügen.', 'No list yet. Create one with "New list", then add cases from the worklist or the viewer.')) : null,
      list && !list.items.length ? h('p.muted', T('Die Liste ist leer. Fälle über „+ Demo“ in der Arbeitsliste oder das Lesezeichen im Viewer hinzufügen.', 'The list is empty. Add cases with "+ Demo" in the worklist or the bookmark button in the viewer.')) : null,
      list ? h('div.demo-items', list.items.map((it, i) => { const d = describe(it); return h('div.demo-item',
        h('span.no', i + 1), h('div.grow', h('b', d.title), h('small', d.sub),
          h('input', { type: 'text', placeholder: T('Notiz / Fragestellung für die Demonstration', 'Note / question for the conference'), value: it.note || '', onchange: (e) => { it.note = e.target.value.slice(0, 200); save(); } })),
        h('button.icon', { title: T('Nach oben', 'Move up'), disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        h('button.icon', { title: T('Nach unten', 'Move down'), disabled: i === list.items.length - 1, onclick: () => move(i, 1) }, '↓'),
        h('button.icon', { title: T('Entfernen', 'Remove'), onclick: () => { list.items.splice(i, 1); save(); render(); } }, '✕')); })) : null,
      list?.items.length ? h('div.row', h('button.primary.big', { onclick: () => {
        const first = list.items.findIndex((it) => findStudy(it.studyUid));
        if (first < 0) return;
        countUse('demolist.start'); audit('demolist.start', { list: list.name, items: list.items.length });
        close(); nav(sessionUrl(list, first));
      } }, T('Sitzung starten', 'Start session'))) : null,
    ].filter(Boolean));
  };
  render();
  close = modal(T('Demonstrationslisten', 'Demonstration lists'), body, { wide: true });
}

/** Bar shown in the viewer while a session runs. Returns null if the parameters do not match. */
export function sessionBar(params, nav) {
  const list = getDemoLists().find((l) => l.id === params.get('demo'));
  const i = Number(params.get('i'));
  const item = list?.items[i];
  if (!item) return null;
  const step = (d) => { let j = i + d; while (list.items[j] && !findStudy(list.items[j].studyUid)) j += d; return list.items[j] ? j : -1; };
  const prev = step(-1), next = step(1);
  const end = () => taskDebrief(['demolist'], T('Bewertung: Demonstrationsliste', 'Evaluation: demonstration list'), () => nav('#/worklist'));
  const el = h('div.session-bar',
    h('b', `${T('Demonstration', 'Demonstration')}: ${list.name}`), h('span.count', `${i + 1} / ${list.items.length}`),
    h('span.note', item.note || ''), h('div.spacer'),
    h('button', { disabled: prev < 0, onclick: () => nav(sessionUrl(list, prev)) }, '‹ ' + T('Zurück', 'Previous')),
    h('button.primary', { disabled: next < 0, onclick: () => nav(sessionUrl(list, next)) }, T('Weiter', 'Next') + ' ›'),
    h('button', { onclick: end }, T('Sitzung beenden', 'End session')));
  const onKey = (e) => {
    if (e.target.matches('input, textarea, select') || document.querySelector('.modal-back')) return;
    if (e.key === 'n' && next >= 0) nav(sessionUrl(list, next)); else if (e.key === 'b' && prev >= 0) nav(sessionUrl(list, prev));
  };
  document.addEventListener('keydown', onKey);
  return { el, item, end, dispose: () => document.removeEventListener('keydown', onKey) };
}
