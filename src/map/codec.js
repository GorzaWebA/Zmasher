import { b64urlEncode, b64urlDecode } from '../game/save.js';

// Shareable maps live entirely in a string (no server). Procedural cities are just their recipe;
// hand-drawn ones carry the geometry, quantised and deflated where the browser can.
async function deflate(str) {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function inflate(b64) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

const q = pts => pts.map(v => Math.round(v));

export function slimMap(map) {
  return {
    name: map.name,
    seed: map.seed,
    w: map.w,
    h: map.h,
    core: map.core,
    style: map.style || 'custom',
    roads: map.roads.map(r => ({ p: q(r.pts), w: r.w, k: r.kind, n: r.name })),
    rivers: (map.rivers || []).map(r => ({ p: q(r.pts), w: r.w, n: r.name })),
    sea: (map.sea || []).map(s => ({ p: q(s.pts), c: q(s.coast || []) })),
    rails: (map.rails || []).map(r => ({ p: q(r.pts) })),
    parks: (map.parks || []).map(p => ({ p: q(p.pts), z: p.plaza ? 1 : 0, n: p.name })),
    landmarks: (map.landmarks || []).map(l => ({ p: q(l.pts), k: l.kind, x: l.x, y: l.y })),
  };
}
export function fattenMap(s) {
  return {
    v: 1,
    name: s.name,
    seed: s.seed,
    w: s.w,
    h: s.h,
    core: s.core,
    style: s.style,
    roads: s.roads.map(r => ({ pts: r.p, w: r.w, kind: r.k, name: r.n })),
    rivers: s.rivers.map(r => ({ pts: r.p, w: r.w, name: r.n })),
    sea: s.sea.map(x => ({ pts: x.p, coast: x.c })),
    rails: s.rails.map(r => ({ pts: r.p })),
    parks: s.parks.map(p => ({ pts: p.p, plaza: !!p.z, name: p.n })),
    landmarks: s.landmarks.map(l => ({ pts: l.p, kind: l.k, x: l.x, y: l.y })),
    labels: [],
  };
}

// kind 'g' = generated recipe, kind 'm' = full map geometry.
export async function encodeShare(payload) {
  const json = JSON.stringify(payload);
  const z = await deflate(json).catch(() => null);
  return z ? `ZMM1.${z}` : `ZMM0.${b64urlEncode(json)}`;
}
export async function decodeShare(code) {
  code = (code || '').trim().replace(/^.*#/, '').replace(/^map=/, '');
  if (code.startsWith('ZMM1.')) return JSON.parse(await inflate(code.slice(5)));
  if (code.startsWith('ZMM0.')) return JSON.parse(b64urlDecode(code.slice(5)));
  throw new Error('not a map code');
}
