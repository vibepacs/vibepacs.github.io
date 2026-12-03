// Fusion window for a registered pair of studies. Large image: both studies exactly on top of
// each other, cross-faded with a slider between the two dates (a lesion can be compared by moving
// the slider back and forth). Small image: current study in grey with the prior study in orange;
// dragging it shifts the prior study, the slice buttons shift it along the scan axis. "Accept"
// hands the corrected registration back to the viewer.
import { T, h, modal, fmtDate, clamp } from '../util.js';
import { renderFrame } from '../viewer/render.js';

/**
 * opts = { reg, framesA, framesB, index, winA: {wc, ww}, winB: {wc, ww}, dateA, dateB, onAccept }
 * reg  = registration with the base mapping aToB0(i), centroid(zA), zOfA, flipX, flipY and the
 *        corrections so far: dk (slices of the prior study), shift {x, y} (pixels of the current study).
 */
export function fusionDialog(opts) {
  const { reg, framesA, framesB } = opts;
  const st = { i: opts.index, dk: reg.dk || 0, shift: { ...(reg.shift || { x: 0, y: 0 }) }, mix: 0.5, zoom: 1, pan: { x: 0, y: 0 } };
  const big = h('canvas.fu-big', { width: 640, height: 640 }), small = h('canvas.fu-small', { width: 300, height: 300 });
  const cvA = document.createElement('canvas'), cvB = document.createElement('canvas'), cvO = document.createElement('canvas');
  let keyA = null, keyB = null;
  const info = h('span.muted', '');

  const pair = () => {
    const fA = framesA[st.i], kB = clamp(reg.aToB0(st.i) + st.dk, 0, framesB.length - 1), fB = framesB[kB];
    const c = reg.centroid(reg.zOfA.get(st.i)), ok = c.a.x !== null && c.b.x !== null;
    return { fA, fB, kB, at: ok ? c.a : { x: fA.cols / 2, y: fA.rows / 2 }, from: ok ? c.b : { x: fB.cols / 2, y: fB.rows / 2 } };
  };
  /** Canvas transform for the current study; `scaleOut` = canvas pixels per image pixel (x). */
  const base = (cv, fA) => {
    const s = Math.min(cv.width / (fA.cols * fA.colSpacing), cv.height / (fA.rows * fA.rowSpacing)) * st.zoom, k = cv.width / big.width;
    return new DOMMatrix().translate(cv.width / 2 + st.pan.x * k, cv.height / 2 + st.pan.y * k).scale(s * fA.colSpacing, s * fA.rowSpacing).translate(-fA.cols / 2, -fA.rows / 2);
  };
  const prior = (m, p) => m.translate(p.at.x + st.shift.x, p.at.y + st.shift.y)
    .scale((reg.flipX ? -1 : 1) * p.fB.colSpacing / p.fA.colSpacing, (reg.flipY ? -1 : 1) * p.fB.rowSpacing / p.fA.rowSpacing).translate(-p.from.x, -p.from.y);

  function draw() {
    const p = pair();
    if (!p.fA || !p.fB) return;
    if (keyA !== p.fA) { renderFrame(p.fA, opts.winA.wc ?? p.fA.wc, opts.winA.ww ?? p.fA.ww, false, cvA); keyA = p.fA; }
    if (keyB !== p.fB) {
      renderFrame(p.fB, opts.winB.wc ?? p.fB.wc, opts.winB.ww ?? p.fB.ww, false, cvB); keyB = p.fB;
      cvO.width = cvB.width; cvO.height = cvB.height;
      const o = cvO.getContext('2d'); o.globalCompositeOperation = 'source-over'; o.drawImage(cvB, 0, 0);
      o.globalCompositeOperation = 'multiply'; o.fillStyle = '#ff9a1f'; o.fillRect(0, 0, cvO.width, cvO.height);
    }
    // Large image: prior study underneath, current study faded in on top.
    let ctx = big.getContext('2d'), m = base(big, p.fA);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, big.width, big.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(prior(m, p)); ctx.drawImage(cvB, 0, 0);
    ctx.setTransform(m); ctx.globalAlpha = st.mix; ctx.drawImage(cvA, 0, 0); ctx.globalAlpha = 1;
    // Small image: current study grey, prior study orange.
    ctx = small.getContext('2d'); m = base(small, p.fA);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, small.width, small.height);
    ctx.setTransform(m); ctx.drawImage(cvA, 0, 0);
    ctx.setTransform(prior(m, p)); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.75; ctx.drawImage(cvO, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const mmx = st.shift.x * p.fA.colSpacing, mmy = st.shift.y * p.fA.rowSpacing;
    info.textContent = `${T('Aktuell: Bild', 'Current: image')} ${st.i + 1}/${framesA.length} · ${T('Vor: Bild', 'Prior: image')} ${p.kB + 1}/${framesB.length} · ${T('Korrektur', 'Correction')}: ${st.dk > 0 ? '+' : ''}${st.dk} ${T('Schichten', 'slices')}, ${mmx.toFixed(1)} / ${mmy.toFixed(1)} mm · Zoom ${Math.round(st.zoom * 100)} %`;
  }

  // Dragging: `apply(dx, dy)` receives the movement in image pixels of the current study.
  const dragOn = (cv, apply) => {
    let last = null;
    cv.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!last) return; const r = cv.getBoundingClientRect(), k = cv.width / r.width; apply((e.clientX - last.x) * k, (e.clientY - last.y) * k, cv); last = { x: e.clientX, y: e.clientY }; draw(); });
    const end = () => { last = null; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) st.zoom = clamp(st.zoom * Math.exp(-e.deltaY * 0.0015), 0.5, 12);
      else st.i = clamp(st.i + Math.sign(e.deltaY), 0, framesA.length - 1);
      draw();
    }, { passive: false });
  };
  dragOn(big, (dx, dy) => { st.pan.x += dx; st.pan.y += dy; });
  dragOn(small, (dx, dy, cv) => { const m = base(cv, framesA[st.i]); st.shift.x += dx / m.a; st.shift.y += dy / m.d; });

  const mix = h('input.fu-mix', { type: 'range', min: 0, max: 100, value: 50, oninput: (e) => { st.mix = Number(e.target.value) / 100; draw(); } });
  const b = (label, title, fn) => h('button', { title, onclick: () => { fn(); draw(); } }, label);
  let close = () => {};
  const body = h('div.fusion',
    h('div.fu-main', big,
      h('div.fu-slider', h('span', h('b', fmtDate(opts.dateB)), h('small', T('Voruntersuchung', 'Prior study'))), mix, h('span.right', h('b', fmtDate(opts.dateA)), h('small', T('Aktuelle Untersuchung', 'Current study')))),
      h('div.row', h('span', 'Zoom'), b('−', 'Zoom −', () => { st.zoom = clamp(st.zoom / 1.25, 0.5, 12); }), b('+', 'Zoom +', () => { st.zoom = clamp(st.zoom * 1.25, 0.5, 12); }),
        b(T('Ansicht zurück', 'Reset view'), '', () => { st.zoom = 1; st.pan = { x: 0, y: 0 }; })),
      h('p.muted', T('Regler hin und her bewegen: Beide Untersuchungen liegen gleich groß übereinander. Mausrad = blättern, Strg + Mausrad oder +/− = Zoom, Ziehen = Ausschnitt verschieben.', 'Move the slider back and forth: both studies lie on top of each other at the same size. Mouse wheel = scroll, Ctrl + wheel or +/− = zoom, drag = pan.'))),
    h('div.fu-side',
      h('div.row.fu-actions', h('button.primary.big', { onclick: () => { close(); opts.onAccept({ dk: st.dk, shift: st.shift, index: st.i }); } }, T('Übernehmen', 'Accept')),
        h('button', { onclick: () => close() }, T('Abbrechen', 'Cancel'))),
      h('b', T('Anpassen (Voruntersuchung in Orange)', 'Adjust (prior study in orange)')), small,
      h('p.muted', T('Im kleinen Bild ziehen, um die Voruntersuchung zu verschieben, bis sie deckungsgleich liegt.', 'Drag in the small image to shift the prior study until it matches.')),
      h('div.row', h('span', T('Schicht der Voruntersuchung', 'Slice of the prior study')), b('−', T('eine Schicht zurück', 'one slice back'), () => { st.dk--; }), b('+', T('eine Schicht weiter', 'one slice forward'), () => { st.dk++; })),
      h('div.row', b(T('Automatische Registrierung wiederherstellen', 'Restore automatic registration'), '', () => { st.dk = 0; st.shift = { x: 0, y: 0 }; })),
      info));
  close = modal(`${T('Fusion / Koregistrierung', 'Fusion / co-registration')} – ${fmtDate(opts.dateB)} ↔ ${fmtDate(opts.dateA)}`, body, { wide: true, cls: 'fusion-modal' });
  draw();
}
