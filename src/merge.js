// Joins simple geometries that carry the same attributes into one.
import * as THREE from 'three';
export function mergeGeometries(L) {
  const g = new THREE.BufferGeometry(), idx = []; let base = 0; for (const n of Object.keys(L[0].attributes)) { const s = L[0].attributes[n].itemSize, a = new Float32Array(L.reduce((t, q) => t + q.attributes[n].count * s, 0)); let o = 0; for (const q of L) { a.set(q.attributes[n].array, o); o += q.attributes[n].count * s; } g.setAttribute(n, new THREE.BufferAttribute(a, s)); }
  for (const q of L) { for (const i of q.index.array) idx.push(base + i); base += q.attributes.position.count; } g.setIndex(idx); return g;
}
