// Application shell: routing, session guard, error reporting.
import { T, h, toast } from './util.js';
import { currentUser, loadConfig, logout, isDemoUser } from './auth.js';
import { getSite, loadSite } from './site.js';
import { loadIndex } from './archive.js';
import { audit, flushOutbox } from './store.js';
import { loginScreen } from './ui/login.js';
import { worklistScreen } from './ui/worklist.js';
import { viewerScreen } from './ui/viewer.js';
import { evaluationScreen } from './ui/evaluation.js';
import { adminScreen } from './ui/admin.js';

const root = document.getElementById('app');
let cleanup = null;
const nav = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

async function route() {
  cleanup?.(); cleanup = null;
  root.replaceChildren();
  document.documentElement.lang = T('de', 'en');
  const [path, query] = (location.hash.replace(/^#\/?/, '') || 'worklist').split('?');
  const [screen, arg] = path.split('/');
  const params = new URLSearchParams(query || '');
  if (!currentUser()) { cleanup = loginScreen(root, nav, route); return; }
  if (screen === 'login') { nav('#/worklist'); return; }
  try { await loadIndex(); } catch (e) { root.append(h('div.center', T('Studienindex konnte nicht geladen werden: ', 'Study index could not be loaded: ') + e.message)); return; }
  if (screen === 'viewer' && arg) cleanup = viewerScreen(root, decodeURIComponent(arg), params, nav);
  else if (screen === 'evaluation' && !isDemoUser()) cleanup = evaluationScreen(root, nav);
  else if (screen === 'admin') cleanup = adminScreen(root, nav);
  else cleanup = worklistScreen(root, nav, route);
}

// Automatic sign-out after a period without input (default 20 minutes, see config/site.json).
let lastInput = Date.now();
for (const ev of ['pointerdown', 'keydown', 'wheel', 'pointermove']) window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true });
setInterval(() => {
  const limit = (Number(getSite().sessionTimeoutMinutes) || 20) * 60000;
  if (currentUser() && Date.now() - lastInput > limit) {
    audit('session.timeout'); logout(); nav('#/login');
    toast(T('Wegen Inaktivität automatisch abgemeldet.', 'Signed out automatically after inactivity.'), 'warn', 10000);
  }
}, 15000);

window.addEventListener('hashchange', route);
window.addEventListener('error', (e) => { if (e.message && !/ResizeObserver loop/.test(e.message)) toast(T('Fehler: ', 'Error: ') + e.message, 'error', 6000); });
window.addEventListener('unhandledrejection', (e) => toast(T('Fehler: ', 'Error: ') + (e.reason?.message || e.reason), 'error', 6000));
window.addEventListener('online', () => flushOutbox());

await Promise.all([loadConfig(), loadSite()]);
if (currentUser()) { audit('session.resume'); flushOutbox(); }
route();
