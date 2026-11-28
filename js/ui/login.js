import { T, h, getLang, setLang } from '../util.js';
import { login, loadConfig, lockedSeconds } from '../auth.js';
import { audit } from '../store.js';
import { getSite, loc } from '../site.js';

export function loginScreen(root, nav, rerender) {
  const err = h('div.error');
  const user = h('input', { type: 'text', autocomplete: 'username', placeholder: T('Rater-Kennung', 'Rater ID'), required: true, autocapitalize: 'none' });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: T('Passwort', 'Password'), required: true });
  const submit = h('button.primary.big', { type: 'submit' }, T('Anmelden', 'Sign in'));
  const form = h('form.login-card', { onsubmit: async (e) => {
    e.preventDefault();
    submit.disabled = true; err.textContent = '';
    const s = await login(user.value, pass.value);
    submit.disabled = false;
    if (!s) { const w = lockedSeconds(); err.textContent = w ? T(`Zu viele Fehlversuche. Bitte ${w} s warten.`, `Too many failed attempts. Please wait ${w} s.`) : T('Kennung oder Passwort falsch.', 'Wrong user ID or password.'); pass.value = ''; pass.focus(); return; }
    audit('login');
    nav('#/worklist');
  } },
    h('div.logo', h('span.logo-mark', '◧'), h('div', h('h1', getSite().product), getSite().institution ? h('p.inst', getSite().institution, loc(getSite().department) ? [h('br'), loc(getSite().department)] : null) : null, h('p', T('Vollständig KI-generiertes, browserbasiertes PACS – Machbarkeitsstudie', 'Entirely AI-generated, browser-based PACS – feasibility study')))),
    h('div.login-label', T('Anmeldung für Rater', 'Rater sign-in')),
    user, pass, err, submit,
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
  loadConfig().then((c) => { if (!c.users?.length) err.textContent = T('Keine Zugangsdatei (config/access.json) gefunden.', 'No access file (config/access.json) found.'); });
  setTimeout(() => user.focus(), 30);
  return () => {};
}
