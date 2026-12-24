import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Ghép nhiều khối nhỏ khác màu thành MỘT mesh (màu theo đỉnh) → cảnh trang trí nhiều chi tiết mà ít lần vẽ.
 */

/**
 * Chuẩn bị một khối để ghép: bỏ chỉ số, tô màu theo đỉnh, dời tới (x, y, z).
 *
 * @param {THREE.BufferGeometry} geometry
 * @param {string} color
 * @param {number} [x]
 * @param {number} [y]
 * @param {number} [z]
 * @returns {THREE.BufferGeometry}
 */
export function part(geometry, color, x = 0, y = 0, z = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/**
 * @param {THREE.BufferGeometry[]} parts các khối từ `part`
 * @param {{ roughness?: number, metalness?: number }} [material]
 * @returns {THREE.Mesh} một mesh có đổ bóng
 */
export function mergedMesh(parts, { roughness = 0.75, metalness = 0 } = {}) {
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
  parts.forEach((g) => g.dispose());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
