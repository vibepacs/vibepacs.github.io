// Short illustrated introduction shown at the first sign-in and available from the worklist.
import { T, h, modal, getLang, setLang } from '../util.js';
import { icon } from '../icons.js';
import { getPrefs, setPref } from '../store.js';
import { isDemoUser, currentUser } from '../auth.js';

const key = (k) => h('kbd', k);
const row = (lead, text) => h('div.guide-row', h('div.guide-lead', lead), h('div', text));

function pages() {
  const p = [
    { title: T('Arbeitsliste', 'Worklist'), body: [
      h('p', T('Jede Zeile ist ein Patient. Ein Klick klappt seine Untersuchungen auf; „Open“ oder ein Doppelklick öffnet eine Untersuchung im Viewer.', 'Each row is a patient. A click unfolds the studies; "Open" or a double-click opens a study in the viewer.')),
      row(h('span.guide-pill', 'CT · MRI'), T('Modalität und Körperregion stehen in der Liste; das Suchfeld findet auch „MRI“, „Chest“ oder „Patient 5“.', 'Modality and body region are shown in the list; the search field also finds "MRI", "Chest" or "Patient 5".')),
      row(h('span.guide-pill', 'current / prior'), T('Patienten 1, 5, 6 und 7 haben eine Voruntersuchung.', 'Patients 1, 5, 6 and 7 have a prior study.')),
      row(h('span.guide-pill', '+ Demo'), T('nimmt eine Untersuchung in die Demonstrationsliste auf (siehe „Demonstrationslisten“).', 'adds a study to the demonstration list (see "Demonstration lists").')) ] },
    { title: T('Bilder ansehen', 'Viewing images'), body: [
      row(T('Mausrad', 'Mouse wheel'), T('durch die Serie blättern', 'scroll through the series')),
      row(T('Linke Maustaste', 'Left button'), T('das gewählte Werkzeug aus der Werkzeugleiste', 'the tool selected in the toolbar')),
      row(T('Rechte Maustaste ziehen', 'Right-drag'), 'Zoom'),
      row(T('Mittlere Taste / Umschalt + ziehen', 'Middle button / Shift + drag'), T('Bild verschieben', 'pan')),
      row(T('Strg + ziehen', 'Ctrl + drag'), T('Fensterung', 'window/level')),
      row(T('Doppelklick', 'Double-click'), T('Fenster maximieren', 'maximise a viewport')),
      row([key('1'), '–', key('6')], T('CT-Fenster (Weichteil, Lunge, Knochen …); weitere unter „Window …“', 'CT windows (soft tissue, lung, bone …); more under "Window …"')),
      row([key('I'), ' ', key('0'), ' ', key('Space')], T('Invertieren · Ansicht zurücksetzen · Cine', 'invert · reset view · cine')),
      h('p.muted', T('Serien links anklicken oder in ein Fenster ziehen. Das Fragezeichen in der Werkzeugleiste zeigt alle Tastenkürzel.', 'Click a series on the left or drag it into a viewport. The question mark in the toolbar lists all shortcuts.')) ] },
    { title: T('Messen und Befunden', 'Measuring and reporting'), body: [
      row([icon('length'), ' ', key('L')], T('Länge: ziehen', 'length: drag')),
      row([icon('angle'), ' ', key('A')], T('Winkel: ersten Schenkel ziehen, dann klicken', 'angle: drag the first leg, then click')),
      row([icon('ellipse'), ' ', key('E'), ' ', icon('rect'), ' ', key('R')], T('ROI mit Mittelwert, SD, Min, Max und Fläche', 'ROI with mean, SD, min, max and area')),
      row([icon('probe'), ' ', key('H'), ' ', icon('arrow'), ' ', key('T')], T('Punktwert · Pfeil mit Text', 'point value · arrow with text')),
      h('p', T('Messungen lassen sich an den Griffpunkten ändern und mit Entf löschen. Rechts im Reiter „Report“: Vorlage einfügen, „Insert measurements“, speichern und mit „Finalize“ freigeben.', 'Measurements can be changed at their handles and deleted with Del. In the "Report" tab on the right: insert a template, "Insert measurements", save, and finalize.')),
      row([icon('star'), ' ', key('K')], T('Schlüsselbild markieren', 'flag a key image')) ] },
    { title: T('Vergleich mit der Voruntersuchung', 'Comparing with the prior study'), body: [
      h('p', T('„Compare“ stellt die Voruntersuchung daneben. Sie wird automatisch auf die gleiche Höhe und Vergrößerung gebracht und läuft beim Blättern mit.', '"Compare" places the prior study next to the current one. It is aligned automatically to the same level and magnification and follows while you scroll.')),
      row(icon('sync'), T('Passt die Höhe nicht: Sync aus, beide Bilder passend einstellen, Sync wieder an.', 'If the level is off: sync off, set both images to matching levels, sync on again.')),
      row('REG 0.90', T('zeigt, dass automatisch registriert wurde, und wie gut die Übereinstimmung ist.', 'shows that the prior was registered automatically and how good the agreement is.')) ] },
    { title: 'MPR', body: [
      row(['MPR ', key('M')], T('drei Ebenen mit gemeinsamem Fadenkreuz', 'three planes with a shared crosshair')),
      row(T('Linien in der Mitte ziehen', 'Drag the lines at the centre'), T('Fadenkreuz verschieben', 'move the crosshair')),
      row(T('Linien außen ziehen (an den Punkten)', 'Drag the lines at the outer part (at the dots)'), T('Ebenen kippen – auch doppelt schräg', 'tilt the planes – also double oblique')),
      row('Straighten', T('stellt die Ebenen wieder gerade', 'returns to the straight planes')),
      row('Thin / MIP', T('Schichtdicke und Projektion (MIP, MinIP, Mittel)', 'slab thickness and projection (MIP, MinIP, average)')) ] },
    { title: T('Demonstrationslisten', 'Demonstration lists'), body: [
      h('p', T('Für Konferenzen: Patienten sammeln und zu jedem Patienten mehrere Snapshots (Serie, Bild, Fenster, Zoom) merken.', 'For conferences: collect patients and keep several snapshots (series, image, window, zoom) for each of them.')),
      row([icon('bookmark'), ' ', key('D')], T('Snapshot der aktuellen Ansicht – landet beim jeweiligen Patienten', 'snapshot of the current view – stored under its patient')),
      row('Demo list', T('in der Arbeitsliste: ordnen, Notizen ergänzen, „Start session“', 'in the worklist: arrange, add notes, "Start session"')),
      row([key('N'), ' ', key('B')], T('in der Sitzung: nächste / vorherige Ansicht', 'during the session: next / previous view')) ] },
  ];
  if (!isDemoUser()) p.unshift({ title: T('So läuft die Bewertung ab', 'How the evaluation works'), eval: true, body: [
    h('p', T('Alles Gelbe gehört zur Bewertung. In der Arbeitsliste zeigt der gelbe Kasten „Ihr Weg durch die Bewertung“ immer den nächsten Schritt – folgen Sie einfach dem großen Knopf.', 'Everything in yellow belongs to the evaluation. In the worklist, the yellow box "Your path through the evaluation" always shows the next step – simply follow the large button.')),
    row('1', T('Patient öffnen (Knopf im gelben Kasten). Die Aufgaben dieses Patienten stehen rechts im Reiter „Test tasks“.', 'Open the patient (button in the yellow box). The tasks for this patient are listed on the right in the "Test tasks" tab.')),
    row('2', T('Aufgaben im PACS ausprobieren – so, wie Sie es an Ihrem Arbeitsplatz tun würden.', 'Try the tasks in the PACS – the way you would at your own workstation.')),
    row('3', T('Fall schließen („‹ Worklist“). Es erscheint die gelbe Bewertung zu diesem Fall: gelöst? und Vergleich mit Ihrem klinischen PACS (1–5). „Save and continue“.', 'Close the case ("‹ Worklist"). The yellow rating for this case appears: completed? and comparison with your clinical PACS (1–5). "Save and continue".')),
    row('4', T('Mit dem nächsten Patienten weitermachen (7 Patienten), dann die Demonstrationsliste.', 'Continue with the next patient (7 patients), then the demonstration list.')),
    row('5', T('Zum Schluss den Abschlussfragebogen ausfüllen und abschicken – erst dann zählt die Bewertung.', 'Finally complete and submit the final questionnaire – only then does the evaluation count.')),
    h('p.muted', T('Jeder Zwischenstand wird sofort gespeichert; Sie können jederzeit unterbrechen und später weitermachen. Nach 20 Minuten ohne Eingabe werden Sie abgemeldet. Insgesamt dauert es etwa 30–45 Minuten.', 'Progress is saved immediately; you can stop at any time and continue later. After 20 minutes without input you are signed out. The whole evaluation takes about 30–45 minutes.')) ] });
  return p;
}

export function showGuide() {
  const ps = pages();
  let i = 0;
  const body = h('div.guide');
  let close = () => {};
  const render = () => {
    const pg = ps[i];
    body.className = `guide${pg.eval ? ' eval-note' : ''}`;
    body.replaceChildren(
      h('div.guide-steps', ps.map((x, k) => h(`button.guide-dot${k === i ? '.on' : ''}`, { title: x.title, onclick: () => { i = k; render(); } }, k + 1)),
        h('div.spacer'), h('button.guide-skip', { onclick: () => close() }, T('Überspringen', 'Skip') + ' ✕')),
      h('h3', `${i + 1} · ${pg.title}`), h('div.guide-body', pg.body),
      h('div.row', h('button', { disabled: i === 0, onclick: () => { i--; render(); } }, '‹ ' + T('Zurück', 'Back')), h('div.spacer'),
        i < ps.length - 1 ? h('button.primary', { onclick: () => { i++; render(); } }, T('Weiter', 'Next') + ' ›') : h('button.primary', { onclick: () => close() }, T('Los geht’s', 'Start'))));
  };
  render();
  close = modal(T('Kurzanleitung', 'Quick guide'), body, { wide: true, onClose: () => setPref('guideSeen', true) });
}

let guideAfterRerender = false;

/** Language choice shown before the guide; `rerender` redraws the screen in the chosen language. */
function chooseLanguage(rerender) {
  let done = false;
  const proceed = (l) => {
    if (done) return;
    done = true;
    close();
    if (l && l !== getLang()) { setLang(l); guideAfterRerender = true; rerender(); } else showGuide();
  };
  const btn = (l, label, sub) => h(`button.lang-pick${getLang() === l ? '.primary' : ''}`, { onclick: () => proceed(l) }, h('b', label), h('small', sub));
  const close = modal('Language · Sprache', [
    h('p.muted', 'Please choose the language of the interface. · Bitte wählen Sie die Sprache der Oberfläche.'),
    h('div.lang-picks', btn('en', 'English', 'Interface in English'), btn('de', 'Deutsch', 'Oberfläche auf Deutsch')),
    h('p.muted.small', 'You can change it at any time with the EN / DE button at the top right. · Jederzeit änderbar über den Knopf EN / DE oben rechts.')],
  { onClose: () => proceed(null) });
}

/**
 * Opens language choice and guide automatically: once for a rater, at every sign-in for the
 * public test user (where both can be dismissed with one click, Esc or a click outside).
 */
export function showGuideOnce(rerender) {
  if (guideAfterRerender) { guideAfterRerender = false; showGuide(); return; }
  let due;
  if (isDemoUser()) {
    const stamp = currentUser()?.loginAt || '';
    let seen = null;
    try { seen = sessionStorage.getItem('vp.guide.shown'); sessionStorage.setItem('vp.guide.shown', stamp); } catch { /* ignore */ }
    due = seen !== stamp;
  } else due = !getPrefs().guideSeen;
  if (due) chooseLanguage(rerender);
}
