// Persistence for user-generated data (reports, annotations, key images, ratings,
// audit trail). Everything is kept in the browser (localStorage, per user) and, if a
// result server is configured, evaluations and finalized reports are also stored centrally.
import { currentUser } from './auth.js';

const mem = {};
function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return mem[key] ?? fallback; }
}
function write(key, value) {
  mem[key] = value;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota or private mode */ }
}
const ns = (name) => `vp.${currentUser()?.id || 'anon'}.${name}`;

// --- central result store (Cloudflare Worker, see worker/) --------------------------------
export function remoteConfigured() { const u = currentUser(); return !!(u?.token && u?.endpoint); }

async function api(path, opts = {}) {
  const u = currentUser();
  const r = await fetch(u.endpoint.replace(/\/+$/, '') + path, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-user': u.id, 'x-role': u.role, 'x-token': u.token, ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`Server ${r.status}`);
  return r.json();
}

/** Stores one record centrally. Returns true on success. */
export async function pushRemote(kind, data) {
  if (!remoteConfigured()) return false;
  await api('/submit', { method: 'POST', body: JSON.stringify({ kind, data }) });
  return true;
}

/** Deletes one stored record (admin). */
export async function deleteRemote(key) { await api('/admin/results', { method: 'PUT', body: JSON.stringify({ remove: key }) }); }

/** Reads every stored record (admin evaluation). */
export async function fetchAllRemote() {
  return (await api('/admin/results')).rows;
}

// Outbox: uploads that failed (offline, rate limit) are retried on the next occasion.
export async function flushOutbox() {
  if (!remoteConfigured()) return;
  const box = read(ns('outbox'), []);
  const rest = [];
  for (const item of box) {
    try { await pushRemote(item.kind, item.data); } catch { rest.push(item); }
  }
  write(ns('outbox'), rest);
}
async function pushOrQueue(kind, data) {
  if (!remoteConfigured()) return false;
  try { await pushRemote(kind, data); return true; } catch {
    write(ns('outbox'), [...read(ns('outbox'), []), { kind, data }]);
    return false;
  }
}

// --- audit trail ---------------------------------------------------------------
export function audit(action, detail = {}) {
  const log = read(ns('audit'), []);
  log.push({ t: new Date().toISOString(), action, ...detail });
  if (log.length > 2000) log.splice(0, log.length - 2000);
  write(ns('audit'), log);
}
export const getAudit = () => read(ns('audit'), []);

// --- usage telemetry (objective study data) ----------------------------------------
export function countUse(feature) {
  const u = read(ns('usage'), {});
  u[feature] = (u[feature] || 0) + 1;
  write(ns('usage'), u);
}
export const getUsage = () => read(ns('usage'), {});
export function recordTiming(name, ms, extra = {}) {
  const t = read(ns('timings'), []);
  t.push({ name, ms: Math.round(ms), ...extra });
  if (t.length > 500) t.shift();
  write(ns('timings'), t);
}
export const getTimings = () => read(ns('timings'), []);

// Outcome of the automatic prior-study registration per patient pair (study data).
export function noteRegistration(pair, patch) {
  const r = read(ns('registration'), {});
  r[pair] = { ...(r[pair] || {}), ...patch, t: new Date().toISOString() };
  write(ns('registration'), r);
}
export const getRegistrations = () => read(ns('registration'), {});

// --- reports -------------------------------------------------------------------
export const getReports = () => read(ns('reports'), {});
export const getReport = (studyUid) => getReports()[studyUid] || null;
export async function saveReport(studyUid, report) {
  const all = getReports();
  all[studyUid] = { ...report, studyUid, author: currentUser()?.id, authorName: currentUser()?.name, updated: new Date().toISOString() };
  write(ns('reports'), all);
  audit(report.status === 'final' ? 'report.finalize' : 'report.save', { studyUid });
  if (report.status === 'final') return pushOrQueue('report', all[studyUid]);
  return false;
}

// --- annotations & key images -------------------------------------------------------
export const getAnnotations = (seriesUid) => read(ns('ann.' + seriesUid), {});
export function saveAnnotations(seriesUid, bySop) {
  const clean = Object.fromEntries(Object.entries(bySop).filter(([, list]) => list.length));
  write(ns('ann.' + seriesUid), clean);
}
export const getKeyImages = () => read(ns('keys'), {});
export function toggleKeyImage(studyUid, seriesUid, sop, index) {
  const all = getKeyImages();
  const list = all[studyUid] || [];
  const i = list.findIndex((k) => k.sop === sop);
  if (i >= 0) list.splice(i, 1); else list.push({ seriesUid, sop, index });
  all[studyUid] = list;
  write(ns('keys'), all);
  audit('keyimage.toggle', { studyUid, sop });
  return i < 0;
}

// --- evaluation ---------------------------------------------------------------------
export const getEvaluation = () => ({ profile: {}, tasks: {}, sus: {}, overall: {}, registration: {}, submitted: null, ...read(ns('evaluation'), {}) });
export const saveEvaluation = (e) => write(ns('evaluation'), e);

function evaluationRecord(e, partial) {
  const u = currentUser();
  return { ...e, schema: 'vibepacs-evaluation/2', reader: u.id, readerName: u.name, test: !!u.test, partial, saved: new Date().toISOString(),
    usage: getUsage(), timings: getTimings(), autoRegistration: getRegistrations(), audit: getAudit().slice(-400),
    client: { ua: navigator.userAgent, screen: `${screen.width}x${screen.height}`, dpr: devicePixelRatio, lang: navigator.language } };
}

/** Uploads the current state of the evaluation (called after every case). */
export async function pushProgress() {
  const e = getEvaluation();
  if (e.submitted) return pushOrQueue('evaluation', evaluationRecord(e, false));
  return pushOrQueue('evaluation', evaluationRecord(e, true));
}

export async function submitEvaluation(e) {
  const record = evaluationRecord({ ...e, submitted: new Date().toISOString() }, false);
  saveEvaluation(record);
  audit('evaluation.submit');
  const remote = await pushOrQueue('evaluation', record);
  return { record, remote };
}

// --- demonstration lists (conference / tumour-board sessions) -----------------------------
// list = { id, name, created, cases: [{ id, patientId, note, views: [{ id, studyUid, seriesUid?, index?, wc?, ww?, zoom?, panX?, panY?, note }] }] }
// Every patient appears once; snapshots of that patient are collected under it.
const newId = () => String(Date.now()) + Math.random().toString(16).slice(2, 6);
export function getDemoLists() {
  const lists = read(ns('demolists'), []);
  for (const l of lists) {                              // older format: flat list of items
    if (!l.cases) { l.cases = []; for (const it of l.items || []) placeView(l, it.patientId || it.studyUid, it); delete l.items; }
  }
  return lists;
}
export const saveDemoLists = (lists) => write(ns('demolists'), lists);
export const getActiveDemoList = () => { const lists = getDemoLists(), id = getPrefs().demoList; return lists.find((l) => l.id === id) || lists[0] || null; };
function placeView(list, patientId, view) {
  let c = list.cases.find((x) => x.patientId === patientId);
  if (!c) { c = { id: newId(), patientId, note: '', views: [] }; list.cases.push(c); }
  // A plain "whole study" entry is not repeated.
  if (!view.seriesUid && c.views.some((v) => v.studyUid === view.studyUid && !v.seriesUid)) return false;
  c.views.push({ id: newId(), note: '', ...view });
  return true;
}
/** Adds a study or a snapshot to a list, under the entry of its patient. */
export function addToDemoList(listId, patientId, view) {
  const lists = getDemoLists();
  const list = lists.find((l) => l.id === listId);
  if (!list) return null;
  const added = placeView(list, patientId, view);
  saveDemoLists(lists);
  if (added) audit('demolist.add', { list: list.name, studyUid: view.studyUid, snapshot: !!view.seriesUid });
  return { list, added };
}
export const countViews = (list) => list.cases.reduce((a, c) => a + c.views.length, 0);

// --- user preferences ---------------------------------------------------------------
export const getPrefs = () => read(ns('prefs'), {});
export const setPref = (k, v) => write(ns('prefs'), { ...getPrefs(), [k]: v });

// --- reader-defined series names ----------------------------------------------------------
/** Name of a series: the reader's own label if set, otherwise the DICOM series description. */
export const seriesName = (se) => getPrefs().seriesNames?.[se.uid] || se.description || '';
export function setSeriesName(se, name) {
  const all = { ...(getPrefs().seriesNames || {}) }, n = (name || '').trim().slice(0, 60);
  if (n && n !== se.description) all[se.uid] = n; else delete all[se.uid];
  setPref('seriesNames', all);
}
