// Rating path: shows a rater where they are in the study and what comes next.
import { T, h } from '../util.js';
import { allStudies } from '../archive.js';
import { getEvaluation } from '../store.js';
import { ratingSteps, susScore, OVERALL, PROFILE } from '../protocol.js';

const taskDone = (ev, t) => !!(ev.tasks[t.id]?.done && (ev.tasks[t.id]?.rating || ev.tasks[t.id]?.done === 'no'));

export function patientsOfArchive() {
  const seen = new Map();
  for (const s of allStudies()) if (s.caseNo && !seen.has(s.patient.id)) seen.set(s.patient.id, { id: s.patient.id, no: s.caseNo, name: s.patient.name });
  return [...seen.values()];
}

/** Steps with their completion state for the signed-in rater. */
export function pathState() {
  const ev = getEvaluation();
  const steps = ratingSteps(patientsOfArchive()).map((st) => {
    if (st.kind === 'final') {
      const profile = PROFILE().every((p) => p.id === 'pacs' || (ev.profile[p.id] !== undefined && ev.profile[p.id] !== ''));
      const filled = profile && susScore(ev.sus) !== null && OVERALL().every(([id]) => ev.overall[id]) && !!ev.overall.global;
      return { ...st, open: ev.submitted ? 0 : 1, total: 1, done: !!ev.submitted, filled };
    }
    const openTasks = st.tasks.filter((t) => !taskDone(ev, t));
    const regOpen = st.reg && !ev.registration[st.id]?.rating ? 1 : 0;
    return { ...st, openTasks, regOpen, open: openTasks.length + regOpen, total: st.tasks.length + (st.reg ? 1 : 0), done: openTasks.length + regOpen === 0 };
  });
  return { ev, steps, next: steps.find((s) => !s.done) || null };
}

/** Panel for the worklist. `actions` = { openPatient(id), openDemoLists(), openFinal() }. */
export function pathPanel(actions) {
  const { ev, steps, next } = pathState();
  const go = (st) => (st.kind === 'patient' ? actions.openPatient(st.id) : st.kind === 'demo' ? actions.openDemoLists() : actions.openFinal());
  const todo = (st) => {
    if (st.kind === 'final') return T('Abschlussfragebogen ausfüllen (Angaben zur Person, 10 Fragen zur Bedienbarkeit, Gesamturteil) und abschicken.', 'Complete the final questionnaire (profile, 10 usability questions, overall judgement) and submit it.');
    const parts = st.openTasks.map((t) => t.title);
    if (st.regOpen) parts.push(T('Registrierung der Voruntersuchung („Compare“)', 'registration of the prior study ("Compare")'));
    if (st.kind === 'demo') return T('Demonstrationsliste anlegen, Fälle und Snapshots sammeln, Sitzung starten und beenden – danach erscheint die Bewertung.', 'Create a demonstration list, collect cases and snapshots, start and end the session – the rating appears afterwards.');
    return `${T('Zu erledigen', 'To do')}: ${parts.join(' · ')}. ${T('Beim Schließen des Falls („‹ Worklist“) erscheint die Bewertung.', 'The rating appears when you close the case ("‹ Worklist").')}`;
  };
  const doneCount = steps.filter((s) => s.done).length;
  return h('div.path.eval',
    h('div.path-head', h('b', T('Ihr Weg durch die Bewertung', 'Your path through the evaluation')), h('span', `${doneCount} / ${steps.length} ${T('Schritte erledigt', 'steps done')}`)),
    h('div.path-steps', steps.map((st, i) => h(`button.path-step${st.done ? '.done' : ''}${st === next ? '.next' : ''}`, { onclick: () => go(st), title: st.done ? T('erledigt – erneut öffnen', 'done – open again') : todo(st) },
      h('span.path-no', st.done ? '✓' : i + 1), h('span', st.label), st.done || st.kind === 'final' ? null : h('small', `${st.total - st.open}/${st.total}`)))),
    next ? h('div.path-next', h('div', h('b', `${T('Als Nächstes', 'Next')}: ${next.label}`), h('p', todo(next))),
      h('button.primary.big', { onclick: () => go(next) }, next.kind === 'patient' ? `${next.label} ${T('öffnen', '– open')}` : next.kind === 'demo' ? T('Demo-Listen öffnen', 'Open demo lists') : T('Zum Abschlussfragebogen', 'Go to the final questionnaire')))
      : h('div.path-next', h('div', h('b', T('Vielen Dank – Ihre Bewertung ist vollständig und abgeschickt.', 'Thank you – your evaluation is complete and submitted.')), h('p', T('Sie können weiterhin alles ansehen und Ihre Angaben unter „Evaluation“ ändern und erneut abschicken.', 'You can still look at everything, change your answers under "Evaluation" and submit again.')))),
    ev.submitted && next ? h('p.small', T('Hinweis: Nach dem Abschicken geänderte Angaben bitte erneut abschicken.', 'Note: if you change answers after submitting, please submit again.')) : null);
}
