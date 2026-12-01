import { T, h, getLang, setLang } from '../util.js';
import { login, loadConfig, lockedSeconds } from '../auth.js';
import { audit } from '../store.js';
import { getSite, loc } from '../site.js';

export function loginScreen(root, nav, rerender) {
  const err = h('div.error');
  let chosen = null;
  const names = h('div.name-list');
  const pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: T('Passwort', 'Password'), required: true });
  const submit = h('button.primary.big', { type: 'submit' }, T('Anmelden', 'Sign in'));
  const fail = () => { const w = lockedSeconds(); err.textContent = w ? T(`Zu viele Fehlversuche. Bitte ${w} s warten.`, `Too many failed attempts. Please wait ${w} s.`) : T('Passwort falsch.', 'Wrong password.'); pass.value = ''; pass.focus(); };
  const form = h('form.login-card', { onsubmit: async (e) => {
    e.preventDefault();
    if (!chosen) { err.textContent = T('Bitte zuerst Ihren Namen auswählen.', 'Please choose your name first.'); return; }
    submit.disabled = true; err.textContent = '';
    const s = await login(chosen, pass.value);
    submit.disabled = false;
    if (!s) { fail(); return; }
    audit('login');
    nav('#/worklist');
  } },
    h('div.logo', h('span.logo-mark', '◧'), h('div', h('h1', getSite().product), getSite().institution ? h('p.inst', getSite().institution, loc(getSite().department) ? [h('br'), loc(getSite().department)] : null) : null, h('p', T('Vollständig KI-generiertes, browserbasiertes PACS – Machbarkeitsstudie', 'Entirely AI-generated, browser-based PACS – feasibility study')))),
    h('div.login-label', T('Anmeldung für Rater – bitte Namen wählen', 'Rater sign-in – please choose your name')),
    names, pass, err, submit,
    getSite().demoLogin ? h('div.demo-box',
      h('div.or', T('oder', 'or')),
      h('button.big.demo-btn', { type: 'button', onclick: async (e) => {
        e.target.disabled = true; err.textContent = '';
        const s = await login(getSite().demoLogin.user, getSite().demoLogin.password);
        e.target.disabled = false;
        if (!s) { err.textContent = T('Testzugang nicht verfügbar.', 'Test account not available.'); return; }
        audit('login');
        nav('#/worklist');
      } }, T('Als Testnutzer starten', 'Start as test user')),
      h('p.muted.small', T('Ohne Anmeldung ausprobieren. Bewertungen des Testnutzers werden nicht zentral gespeichert.', 'Try it without signing in. Ratings by the test user are not stored centrally.'))) : null,
    getSite().fictitious ? h('p.muted.small', T('Die genannte Einrichtung ist fiktiv und dient der Demonstration der Anpassbarkeit.', 'The institution named here is fictitious and demonstrates site customisation.')) : null,
    h('p.muted.small', T('Forschungsprototyp mit öffentlich verfügbaren, anonymisierten Bilddaten. Kein Medizinprodukt – nicht für die klinische Diagnostik. Bitte keine Patientendaten hochladen.', 'Research prototype with publicly available, de-identified image data. Not a medical device – not for clinical use. Do not upload patient data.')),
    h('button.link', { type: 'button', onclick: () => { setLang(getLang() === 'de' ? 'en' : 'de'); rerender(); } }, getLang() === 'de' ? 'English' : 'Deutsch'));
  root.append(h('div.login', form));
  loadConfig().then((c) => {
    if (!c.users?.length) { err.textContent = T('Keine Zugangsdatei (config/access.json) gefunden.', 'No access file (config/access.json) found.'); return; }
    const demo = getSite().demoLogin?.user;
    const list = c.users.filter((u) => u.id !== demo);
    const order = (u) => (u.role === 'admin' ? 2 : u.test ? 1 : 0);
    list.sort((x, y) => order(x) - order(y));
    names.replaceChildren(...list.map((u) => h(`button.name${u.test ? '.test' : ''}${u.role === 'admin' ? '.admin' : ''}`, { type: 'button', onclick: (e) => {
      chosen = u.id; err.textContent = '';
      names.querySelectorAll('.name').forEach((x) => x.classList.toggle('on', x === e.currentTarget));
      pass.focus();
    } }, u.name)));
  });
  return () => {};
}
