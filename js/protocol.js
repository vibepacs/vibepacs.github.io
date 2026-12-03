// Evaluation protocol: reader profile, task list, System Usability Scale, overall items.
import { T } from './util.js';

export const TASKS = () => [
  { id: 'worklist', cases: ['HCC_015'], title: T('Arbeitsliste', 'Worklist'), text: T('Suchen Sie Patient 1 (CT Abdomen/Leber) in der Arbeitsliste (Suche/Filter) und öffnen Sie die aktuelle Untersuchung.', 'Find patient 1 (CT abdomen/liver) in the worklist (search/filter) and open the current study.') },
  { id: 'scroll', cases: ['HCC_015'], title: T('Blättern und Cine', 'Scrolling and cine'), text: T('Blättern Sie mit Mausrad, Ziehen und Tastatur durch die Serie und starten Sie den Cine-Modus.', 'Scroll through the series with mouse wheel, dragging and keyboard, then start cine mode.') },
  { id: 'window', cases: ['HCC_015'], title: T('Fensterung', 'Windowing'), text: T('Wenden Sie Fenster-Voreinstellungen (z. B. Leber, Lunge, Knochen) an und fenstern Sie manuell.', 'Apply window presets (e.g. liver, lung, bone) and adjust the window manually.') },
  { id: 'zoompan', cases: ['HCC_015'], title: T('Zoom, Verschieben, Drehen', 'Zoom, pan, rotate'), text: T('Vergrößern Sie eine Läsion, verschieben Sie den Ausschnitt, drehen/spiegeln Sie das Bild und setzen Sie die Ansicht zurück.', 'Magnify a lesion, pan, rotate/flip the image and reset the view.') },
  { id: 'length', cases: ['HCC_015'], title: T('Längen- und Winkelmessung', 'Length and angle measurement'), text: T('Messen Sie den Durchmesser der Leberläsion und einen beliebigen Winkel; korrigieren Sie die Messung nachträglich.', 'Measure the diameter of the liver lesion and any angle; adjust the measurement afterwards.') },
  { id: 'roi', cases: ['HCC_015'], title: T('Dichtemessung (ROI)', 'Density measurement (ROI)'), text: T('Bestimmen Sie die mittlere Dichte (HU) in Leber und Aorta mit einer Ellipsen- und einer Freihand-ROI sowie einen Punktwert.', 'Determine mean attenuation (HU) of liver and aorta with an elliptical and a freehand ROI, and a point value.') },
  { id: 'layout', cases: ['HCC_015'], title: T('Layout und Serien anordnen', 'Layout and series arrangement'), text: T('Wählen Sie ein Layout mit zwei Fenstern (Auswahl „Layout“ in der Werkzeugleiste) und legen Sie zwei Serien nebeneinander (Serie links anklicken oder in ein Fenster ziehen).', 'Choose a layout with two viewports ("Layout" selector in the toolbar) and place two series side by side (click a series on the left or drag it into a viewport).') },
  { id: 'mpr', cases: ['LIDC-IDRI-0365'], title: T('Multiplanare Rekonstruktion', 'Multiplanar reformation'), text: T('Öffnen Sie Patient 2 (CT Thorax), aktivieren Sie die MPR, navigieren Sie mit dem Fadenkreuz, kippen Sie die Ebenen und erzeugen Sie eine MIP-Schicht.', 'Open patient 2 (chest CT), activate MPR, navigate with the crosshair, tilt the planes and create a MIP slab.') },
  { id: 'multiseries', cases: ['ReMIND-017'], title: T('Mehrere Serien / MRT', 'Multiple series / MRI'), text: T('Öffnen Sie Patient 3 (MRT Schädel), stellen Sie T2, FLAIR und T1 nach KM nebeneinander dar und blättern Sie synchron durch die Serien.', 'Open patient 3 (brain MRI), display T2, FLAIR and post-contrast T1 side by side and scroll synchronously through the series.') },
  { id: 'radiograph', cases: ['LIDC-IDRI-0219'], title: T('Projektionsradiografie', 'Radiography'), text: T('Öffnen Sie Patient 4 (Röntgen Thorax), invertieren und vergrößern Sie das Bild.', 'Open patient 4 (chest radiograph), invert and magnify the image.') },
  { id: 'compare', cases: ['112329'], title: T('Vergleich mit Voruntersuchung', 'Comparison with prior study'), text: T('Vergleichen Sie bei Patient 5 die aktuelle Untersuchung mit der Voruntersuchung (Knopf „Vergleich“): Links steht die aktuelle Untersuchung, rechts die automatisch registrierte Voruntersuchung. Blättern Sie synchron, öffnen Sie das Fenster „Fusion“, bewegen Sie den Regler zwischen den beiden Untersuchungsdaten, passen Sie die Lage bei Bedarf im kleinen Bild an und übernehmen Sie die Koregistrierung.', 'For patient 5, compare the current study with the prior study ("Compare" button): the current study is on the left, the automatically registered prior on the right. Scroll synchronously, open the "Fusion" window, move the slider between the two study dates, adjust the position in the small image if needed and accept the co-registration.') },
  { id: 'keyimage', cases: ['112329'], title: T('Schlüsselbild und Annotation', 'Key image and annotation'), text: T('Öffnen Sie Patient 5 (CT Thorax), markieren Sie ein Schlüsselbild, setzen Sie einen beschrifteten Pfeil und exportieren Sie das Bild.', 'Open patient 5 (chest CT), flag a key image, place a labelled arrow and export the image.') },
  { id: 'report', cases: ['HCC_015'], title: T('Befundung', 'Reporting'), text: T('Schreiben Sie einen kurzen Befund (Vorlage nutzen, Messwerte übernehmen), speichern Sie ihn und geben Sie ihn frei.', 'Write a short report (use a template, insert measurements), save and finalize it.') },
  { id: 'demolist', cases: [], title: T('Demonstrationsliste', 'Demonstration list'), text: T('Legen Sie eine Demonstrationsliste an (z. B. für eine Tumorkonferenz), fügen Sie zwei Patienten und eine gemerkte Ansicht aus dem Viewer hinzu, ordnen Sie die Fälle, starten Sie die Sitzung und blättern Sie durch die Fälle.', 'Create a demonstration list (e.g. for a tumor board), add two patients and a bookmarked view from the viewer, arrange the cases, start the session and step through the cases.') },
  { id: 'dicom', cases: ['TCGA-B8-5165'], title: T('DICOM-Informationen', 'DICOM information'), text: T('Öffnen Sie Patient 6 (CT Abdomen/Nieren), zeigen Sie die DICOM-Attribute des aktuellen Bildes an und suchen Sie darin die Schichtdicke (Attribut „Slice Thickness“, 0018,0050).', 'Open patient 6 (renal CT), display the DICOM attributes of the current image and look up the slice thickness (attribute "Slice Thickness", 0018,0050).') },
];

/** Patients with a prior study: the automatic registration is rated for each of them. */
export const REGISTRATION_CASES = () => [
  { id: '112329', label: T('Patient 5 – CT Thorax', 'Patient 5 – chest CT') },
  { id: 'TCGA-B8-5165', label: T('Patient 6 – CT Abdomen (Nieren)', 'Patient 6 – CT abdomen (kidneys)') },
  { id: 'VS-MC-RC-016', label: T('Patient 7 – MRT Schädel', 'Patient 7 – head MRI') },
];
export const REGISTRATION_SCALE = () => [
  ['exact', T('Gleiche anatomische Höhe', 'Same anatomical level')],
  ['minor', T('Geringe Abweichung (bis 1 Schicht)', 'Minor deviation (up to 1 slice)')],
  ['major', T('Deutliche Abweichung', 'Clear deviation')],
  ['failed', T('Nicht registriert / nicht beurteilbar', 'Not registered / not assessable')],
];

/**
 * The order in which a rater works through the study: one step per patient that has tasks or a
 * registration question, then the demonstration list, then the final questionnaire.
 * `patients` = [{ id, no, name }] from the archive.
 */
export function ratingSteps(patients) {
  const tasks = TASKS(), regs = REGISTRATION_CASES().map((c) => c.id);
  const steps = [];
  for (const p of [...patients].sort((a, b) => a.no - b.no)) {
    const t = tasks.filter((x) => x.cases?.includes(p.id)), reg = regs.includes(p.id);
    if (t.length || reg) steps.push({ kind: 'patient', id: p.id, label: p.name, tasks: t, reg });
  }
  steps.push({ kind: 'demo', id: 'demolist', label: T('Demo-Liste', 'Demo list'), tasks: tasks.filter((x) => x.id === 'demolist'), reg: false });
  steps.push({ kind: 'final', id: 'final', label: T('Abschlussbogen', 'Final questionnaire'), tasks: [], reg: false });
  return steps;
}

export const COMPLETION = () => [
  ['yes', T('Ohne Probleme gelöst', 'Completed without problems')],
  ['partly', T('Mit Schwierigkeiten gelöst', 'Completed with difficulty')],
  ['no', T('Nicht lösbar', 'Could not be completed')],
];

export const COMPARISON_SCALE = () => [
  T('deutlich schlechter', 'much worse'), T('schlechter', 'worse'), T('gleichwertig', 'equivalent'),
  T('besser', 'better'), T('deutlich besser', 'much better'),
];

export const SUS = () => [
  T('Ich kann mir sehr gut vorstellen, das System regelmäßig zu nutzen.', 'I think that I would like to use this system frequently.'),
  T('Ich empfinde das System als unnötig komplex.', 'I found the system unnecessarily complex.'),
  T('Ich empfinde das System als einfach zu nutzen.', 'I thought the system was easy to use.'),
  T('Ich denke, dass ich technischen Support brauchen würde, um das System zu nutzen.', 'I think that I would need the support of a technical person to be able to use this system.'),
  T('Ich finde, dass die verschiedenen Funktionen des Systems gut integriert sind.', 'I found the various functions in this system were well integrated.'),
  T('Ich finde, dass es im System zu viele Inkonsistenzen gibt.', 'I thought there was too much inconsistency in this system.'),
  T('Ich kann mir vorstellen, dass die meisten Leute das System schnell zu beherrschen lernen.', 'I would imagine that most people would learn to use this system very quickly.'),
  T('Ich empfinde die Bedienung als sehr umständlich.', 'I found the system very cumbersome to use.'),
  T('Ich habe mich bei der Nutzung des Systems sehr sicher gefühlt.', 'I felt very confident using the system.'),
  T('Ich musste eine Menge Dinge lernen, bevor ich mit dem System arbeiten konnte.', 'I needed to learn a lot of things before I could get going with this system.'),
];

export const AGREE_SCALE = () => [
  T('stimme gar nicht zu', 'strongly disagree'), T('stimme nicht zu', 'disagree'), T('neutral', 'neutral'),
  T('stimme zu', 'agree'), T('stimme voll zu', 'strongly agree'),
];

export const OVERALL = () => [
  ['imageQuality', T('Die Bildqualität ist für die diagnostische Betrachtung ausreichend.', 'Image quality is adequate for diagnostic viewing.')],
  ['speed', T('Lade- und Reaktionszeiten sind für die Routinebefundung akzeptabel.', 'Loading and response times are acceptable for routine reading.')],
  ['completeness', T('Der Funktionsumfang deckt die Kernfunktionen eines PACS-Arbeitsplatzes ab.', 'The feature set covers the core functions of a PACS workstation.')],
  ['reliability', T('Das System lief stabil und ohne Fehler.', 'The system ran reliably and without errors.')],
  ['teaching', T('Ich würde das System für Lehre oder Forschung einsetzen.', 'I would use the system for teaching or research.')],
  ['clinical', T('Mit entsprechender Zulassung könnte ich mir den Einsatz in der klinischen Routine vorstellen.', 'Given regulatory clearance, I could imagine using it in clinical routine.')],
];

export const PROFILE = () => [
  { id: 'role', label: T('Position', 'Position'), options: [['resident', T('Assistenzarzt/-ärztin', 'Resident')], ['board', T('Facharzt/-ärztin', 'Board-certified radiologist')], ['senior', T('Oberarzt/-ärztin oder leitend', 'Senior/attending or chief')], ['other', T('Andere', 'Other')]] },
  { id: 'years', label: T('Jahre radiologische Berufserfahrung', 'Years of experience in radiology'), type: 'number' },
  { id: 'pacs', label: T('Klinisch genutztes PACS (Produkt)', 'PACS used clinically (product)'), type: 'text' },
  { id: 'input', label: T('Eingabegerät im Test', 'Input device during test'), options: [['mouse', T('Maus', 'Mouse')], ['trackpad', 'Trackpad'], ['touch', 'Touch']] },
];

/** SUS score 0–100, or null if incomplete. Answers are 1..5 keyed by item index. */
export function susScore(answers) {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const a = Number(answers?.[i]);
    if (!(a >= 1 && a <= 5)) return null;
    sum += i % 2 === 0 ? a - 1 : 5 - a;
  }
  return sum * 2.5;
}

export const REPORT_TEMPLATES = () => ({
  CT: [
    { name: T('CT Abdomen (Leber)', 'CT abdomen (liver)'), technique: T('Mehrphasige CT des Abdomens nach i.v. Kontrastmittelgabe.', 'Multiphase contrast-enhanced CT of the abdomen.'),
      findings: T('Leber: \nGallenwege/Gallenblase: \nPankreas, Milz, Nebennieren: \nNieren: \nLymphknoten: \nGefäße: \nSkelett: ', 'Liver: \nBiliary system/gallbladder: \nPancreas, spleen, adrenals: \nKidneys: \nLymph nodes: \nVessels: \nSkeleton: ') },
    { name: T('CT Thorax', 'CT chest'), technique: T('CT des Thorax.', 'CT of the chest.'),
      findings: T('Lungenparenchym: \nPleura: \nMediastinum/Hili: \nHerz/große Gefäße: \nMiterfasster Oberbauch: \nSkelett: ', 'Lung parenchyma: \nPleura: \nMediastinum/hila: \nHeart/great vessels: \nUpper abdomen: \nSkeleton: ') },
  ],
  MR: [
    { name: T('MRT Schädel', 'MRI brain'), technique: T('MRT des Schädels nativ und nach i.v. Kontrastmittelgabe.', 'MRI of the brain without and with contrast.'),
      findings: T('Hirnparenchym: \nRaumforderung/KM-Aufnahme: \nLiquorräume: \nMittellinie: \nOrbitae/NNH: ', 'Brain parenchyma: \nMass/enhancement: \nCSF spaces: \nMidline: \nOrbits/sinuses: ') },
    { name: T('MRT Prostata', 'MRI prostate'), technique: T('Multiparametrische MRT der Prostata.', 'Multiparametric MRI of the prostate.'),
      findings: T('Prostatavolumen: \nPeriphere Zone: \nTransitionszone: \nSamenblasen: \nLymphknoten/Skelett: ', 'Prostate volume: \nPeripheral zone: \nTransition zone: \nSeminal vesicles: \nLymph nodes/skeleton: ') },
  ],
  DX: [
    { name: T('Röntgen Thorax', 'Chest radiograph'), technique: T('Röntgen Thorax.', 'Chest radiograph.'),
      findings: T('Herz/Mediastinum: \nLunge: \nPleura: \nSkelett/Weichteile: \nFremdmaterial: ', 'Heart/mediastinum: \nLungs: \nPleura: \nSkeleton/soft tissues: \nDevices: ') },
  ],
});
