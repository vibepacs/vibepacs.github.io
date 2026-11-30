// Volume assembly and orthogonal multiplanar reformation (MPR) with slab projections.
import { T, add, scale, dot } from '../util.js';
import { planeOf } from '../archive.js';

export async function buildVolume(stack, onProgress) {
  const frames = await stack.loadAll(onProgress);
  if (frames.length < 5) throw new Error(T('Zu wenige Schichten für MPR', 'Too few slices for MPR'));
  const f0 = frames[0], p0 = planeOf(f0);
  if (!p0 || f0.color) throw new Error(T('Serie hat keine 3D-Geometrie', 'Series has no 3D geometry'));
  const items = [];
  for (const f of frames) {
    const p = planeOf(f);
    if (!p || f.rows !== f0.rows || f.cols !== f0.cols || Math.abs(dot(p.normal, p0.normal)) < 0.999) {
      throw new Error(T('Schichten sind nicht parallel/gleich groß', 'Slices are not parallel or differ in size'));
    }
    items.push({ f, pos: dot(f.ipp, p0.normal) });
  }
  items.sort((a, b) => a.pos - b.pos);
  const nz = items.length, nx = f0.cols, ny = f0.rows;
  const dz = (items[nz - 1].pos - items[0].pos) / (nz - 1);
  if (!(dz > 0)) throw new Error(T('Schichtpositionen nicht eindeutig', 'Slice positions are not distinct'));
  let uniform = true;
  for (let i = 1; i < nz; i++) if (Math.abs(items[i].pos - items[i - 1].pos - dz) > 0.1 * dz + 0.01) uniform = false;
  const sameScale = items.every((it) => it.f.slope === f0.slope && it.f.intercept === f0.intercept);
  const Arr = sameScale ? f0.pixels.constructor : Float32Array;
  const data = new Arr(nx * ny * nz);
  items.forEach((it, z) => {
    if (sameScale) data.set(it.f.pixels, z * nx * ny);
    else { const o = z * nx * ny, px = it.f.pixels; for (let i = 0; i < px.length; i++) data[o + i] = px[i] * it.f.slope + it.f.intercept; }
  });
  return {
    nx, ny, nz, dx: f0.colSpacing, dy: f0.rowSpacing, dz, data, uniform,
    slope: sameScale ? f0.slope : 1, intercept: sameScale ? f0.intercept : 0,
    row: p0.row, col: p0.col, normal: p0.normal, origin: items[0].f.ipp,
    wc: f0.wc, ww: f0.ww, ref: f0, stack,
  };
}

const AXIS_NAME = () => [T('Sagittal', 'Sagittal'), T('Koronar', 'Coronal'), T('Axial', 'Axial')];
function planeName(normal) {
  const a = normal.map(Math.abs);
  return AXIS_NAME()[a.indexOf(Math.max(...a))];
}

/**
 * Display set for one of the three orthogonal planes of a volume.
 * plane: 0 = acquisition plane, 1 = fixed row (y), 2 = fixed column (x).
 */
export function mprSet(vol, plane) {
  const { nx, ny, nz, dx, dy, dz, data } = vol;
  const negN = scale(vol.normal, -1);
  const geo = [
    { length: nz, cols: nx, rows: ny, colSpacing: dx, rowSpacing: dy, step: dz, iop: [...vol.row, ...vol.col], n: vol.normal },
    { length: ny, cols: nx, rows: nz, colSpacing: dx, rowSpacing: dz, step: dy, iop: [...vol.row, ...negN], n: vol.col },
    { length: nx, cols: ny, rows: nz, colSpacing: dy, rowSpacing: dz, step: dx, iop: [...vol.col, ...negN], n: vol.row },
  ][plane];
  const set = {
    kind: 'mpr', plane, vol, uid: `${vol.stack.uid}/mpr${plane}`, study: vol.stack.study, series: vol.stack.series,
    length: geo.length, label: `MPR ${planeName(geo.n)}`, slab: 1, slabMode: 'mip', step: geo.step,
    sopAt: (i) => `mpr${plane}:${i}`,
    /** Index of the reformatted image that contains world point P. */
    indexOfWorld(P) {
      const d = [P[0] - vol.origin[0], P[1] - vol.origin[1], P[2] - vol.origin[2]];
      if (plane === 0) return Math.round(nz - 1 - dot(d, vol.normal) / dz);
      if (plane === 1) return Math.round(dot(d, vol.col) / dy);
      return Math.round(dot(d, vol.row) / dx);
    },
    ippOf(i) {
      const top = add(vol.origin, scale(vol.normal, (nz - 1) * dz));
      if (plane === 0) return add(vol.origin, scale(vol.normal, (nz - 1 - i) * dz));
      if (plane === 1) return add(top, scale(vol.col, i * dy));
      return add(top, scale(vol.row, i * dx));
    },
    getFrame(i) {
      const half = Math.floor((set.slab - 1) / 2);
      const lo = Math.max(0, i - half), hi = Math.min(geo.length - 1, i + half);
      const n = geo.cols * geo.rows;
      let px;
      const extract = (k, out) => {
        if (plane === 0) { const z = nz - 1 - k; return data.subarray(z * nx * ny, (z + 1) * nx * ny); }
        if (plane === 1) {
          for (let r = 0; r < nz; r++) { const src = (nz - 1 - r) * nx * ny + k * nx; out.set(data.subarray(src, src + nx), r * nx); }
        } else {
          for (let r = 0; r < nz; r++) { let src = (nz - 1 - r) * nx * ny + k; const o = r * ny; for (let c = 0; c < ny; c++, src += nx) out[o + c] = data[src]; }
        }
        return out;
      };
      if (lo === hi) { px = extract(i, plane === 0 ? null : new data.constructor(n)); }
      else {
        const mode = set.slabMode;
        const acc = mode === 'avg' ? new Float32Array(n) : new data.constructor(n);
        const tmp = new data.constructor(n);
        for (let k = lo; k <= hi; k++) {
          const cur = extract(k, tmp);
          if (k === lo && mode !== 'avg') { acc.set(cur); continue; }
          if (mode === 'mip') for (let j = 0; j < n; j++) { if (cur[j] > acc[j]) acc[j] = cur[j]; }
          else if (mode === 'minip') for (let j = 0; j < n; j++) { if (cur[j] < acc[j]) acc[j] = cur[j]; }
          else for (let j = 0; j < n; j++) acc[j] += cur[j];
        }
        if (mode === 'avg') { const c = hi - lo + 1; for (let j = 0; j < n; j++) acc[j] /= c; }
        px = acc;
      }
      const ref = vol.ref;
      return Promise.resolve({
        pixels: px, rows: geo.rows, cols: geo.cols, samples: 1, color: false, slope: vol.slope, intercept: vol.intercept,
        photometric: 'MONOCHROME2', invertDefault: false, min: 0, max: 0,
        rowSpacing: geo.rowSpacing, colSpacing: geo.colSpacing, calibrated: true, spacingSource: 'MPR',
        iop: geo.iop, ipp: set.ippOf(i), wc: vol.wc, ww: vol.ww, ds: ref.ds, sop: set.sopAt(i),
        modality: ref.modality, units: ref.units, instanceNumber: i + 1, sliceThickness: geo.step * (hi - lo + 1),
        derived: true, slabCount: hi - lo + 1, slabMode: set.slabMode,
      });
    },
  };
  return set;
}

// ----- oblique reformation ----------------------------------------------------------------
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Rotates vector v about the unit axis k by angle t (Rodrigues). */
export function rotateAbout(v, k, t) {
  const c = Math.cos(t), s = Math.sin(t), d = dot(k, v), x = cross3(k, v);
  return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)];
}

/** Image axes (u = to the right, v = down) of the three standard views of a volume. */
export function standardViews(vol) {
  const negN = scale(vol.normal, -1);
  return [{ u: [...vol.row], v: [...vol.col] }, { u: [...vol.row], v: negN }, { u: [...vol.col], v: [...negN] }];
}

/**
 * Display set for an arbitrarily oriented plane through the volume (tilted MPR).
 * `view` = { u, v } unit vectors of the image axes in patient space; it may be changed at any
 * time, the next frame request uses the new orientation. Sampling is trilinear.
 */
export function obliqueSet(vol, view, name) {
  const { nx, ny, nz, dx, dy, dz, data } = vol;
  const ext = [nx * dx, ny * dy, nz * dz], diag = Math.hypot(...ext);
  const s = Math.max(Math.min(dx, dy), diag / 640);                 // pixel size (mm)
  const W = Math.ceil(diag / s), H = W;
  const step = Math.max(s, 1);
  const N = Math.max(1, Math.ceil(diag / step));
  const centre = add(vol.origin, add(scale(vol.row, ext[0] / 2 - dx / 2), add(scale(vol.col, ext[1] / 2 - dy / 2), scale(vol.normal, ext[2] / 2 - dz / 2))));
  const pad = vol.ref.modality === 'CT' ? Math.round((-2000 - vol.intercept) / (vol.slope || 1)) : 0;   // outside the volume: black
  const normal = () => norm3(cross3(view.u, view.v));
  const set = {
    kind: 'mpr', oblique: true, vol, view, uid: `${vol.stack.uid}/oblique-${name}`, study: vol.stack.study, series: vol.stack.series,
    length: N, label: `MPR ${name}`, slab: 1, slabMode: 'mip', step,
    sopAt: (i) => `oblique-${name}:${i}`,
    indexOfWorld(P) { return Math.round(dot(sub3(P, centre), normal()) / step + (N - 1) / 2); },
    getFrame(i) {
      const n = normal(), u = view.u, v = view.v;
      const half = Math.floor((set.slab - 1) / 2), mode = set.slabMode;
      const count = 2 * half + 1;
      const out = new Float32Array(W * H);
      // Voxel-space increments for one pixel step along u and v.
      const toVox = (p) => [dot(p, vol.row) / dx, dot(p, vol.col) / dy, dot(p, vol.normal) / dz];
      const du = toVox(scale(u, s)), dv = toVox(scale(v, s));
      const nxy = nx * ny;
      for (let k = -half; k <= half; k++) {
        const pc = add(centre, scale(n, (i - (N - 1) / 2 + k) * step));
        const p0 = sub3(add(pc, add(scale(u, -(W - 1) / 2 * s), scale(v, -(H - 1) / 2 * s))), vol.origin);
        const o = toVox(p0);
        for (let y = 0; y < H; y++) {
          let fx = o[0] + dv[0] * y, fy = o[1] + dv[1] * y, fz = o[2] + dv[2] * y;
          const row = y * W;
          for (let x = 0; x < W; x++, fx += du[0], fy += du[1], fz += du[2]) {
            let val = pad;
            if (fx >= 0 && fy >= 0 && fz >= 0 && fx <= nx - 1 && fy <= ny - 1 && fz <= nz - 1) {
              const x0 = fx | 0, y0 = fy | 0, z0 = fz | 0;
              const x1 = x0 < nx - 1 ? x0 + 1 : x0, y1 = y0 < ny - 1 ? y0 + 1 : y0, z1 = z0 < nz - 1 ? z0 + 1 : z0;
              const ax = fx - x0, ay = fy - y0, az = fz - z0;
              const a = z0 * nxy, b = z1 * nxy, r0 = y0 * nx, r1 = y1 * nx;
              const c00 = data[a + r0 + x0] * (1 - ax) + data[a + r0 + x1] * ax, c10 = data[a + r1 + x0] * (1 - ax) + data[a + r1 + x1] * ax;
              const c01 = data[b + r0 + x0] * (1 - ax) + data[b + r0 + x1] * ax, c11 = data[b + r1 + x0] * (1 - ax) + data[b + r1 + x1] * ax;
              val = (c00 * (1 - ay) + c10 * ay) * (1 - az) + (c01 * (1 - ay) + c11 * ay) * az;
            }
            const j = row + x;
            if (k === -half) out[j] = val;
            else if (mode === 'mip') { if (val > out[j]) out[j] = val; } else if (mode === 'minip') { if (val < out[j]) out[j] = val; } else out[j] += val;
          }
        }
      }
      if (mode === 'avg' && count > 1) for (let j = 0; j < out.length; j++) out[j] /= count;
      const pc = add(centre, scale(n, (i - (N - 1) / 2) * step));
      const ref = vol.ref;
      return Promise.resolve({
        pixels: out, rows: H, cols: W, samples: 1, color: false, slope: vol.slope, intercept: vol.intercept,
        photometric: 'MONOCHROME2', invertDefault: false, min: 0, max: 0, rowSpacing: s, colSpacing: s, calibrated: true, spacingSource: 'MPR',
        iop: [...u, ...v], ipp: add(pc, add(scale(u, -(W - 1) / 2 * s), scale(v, -(H - 1) / 2 * s))), wc: vol.wc, ww: vol.ww, ds: ref.ds,
        sop: `${set.sopAt(i)}@${u.map((q) => q.toFixed(4)).join(',')}|${v.map((q) => q.toFixed(4)).join(',')}`,
        modality: ref.modality, units: ref.units, instanceNumber: i + 1, sliceThickness: step * count, derived: true, slabCount: count, slabMode: mode,
      });
    },
  };
  return set;
}
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
