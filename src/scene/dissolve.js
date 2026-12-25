import * as THREE from 'three';

/**
 * Hoà hai cảnh như trong phim: vẽ cảnh cũ → chụp lại khung hình (grab) → vẽ cảnh mới → phủ ảnh cảnh cũ lên, mờ dần (cover).
 * Hai cảnh đều đang chuyển động (Kỳ lân vẫn bước đều ở cả hai), không phải ảnh tĩnh.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @returns {{ warm: () => void, grab: () => void, cover: (opacity: number) => void, dispose: () => void }}
 */
export function createDissolve(renderer) {
  const size = new THREE.Vector2();
  /** @type {THREE.FramebufferTexture | null} */
  let shot = null;
  // Tam giác phủ kín màn hình; màu lấy thẳng từ khung hình đã chụp (không đổi màu lần nữa).
  const material = new THREE.ShaderMaterial({
    uniforms: { shot: { value: null }, opacity: { value: 1 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4(position.xy, 0.0, 1.0);\n}',
    fragmentShader: 'uniform sampler2D shot;\nuniform float opacity;\nvarying vec2 vUv;\nvoid main() {\n  gl_FragColor = vec4(texture2D(shot, vUv).rgb, opacity);\n}',
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.Camera();

  /** Chuẩn bị sẵn (biên dịch shader) cho lần chuyển cảnh đầu không bị khựng. */
  function warm() {
    renderer.compile(scene, camera);
  }

  /** Chụp lại khung hình vừa vẽ (gọi ngay sau khi vẽ cảnh cũ, trong cùng khung hình). */
  function grab() {
    renderer.getDrawingBufferSize(size);
    if (shot && (shot.image.width !== size.x || shot.image.height !== size.y)) dispose();
    if (!shot) {
      shot = new THREE.FramebufferTexture(size.x, size.y);
      shot.minFilter = THREE.LinearFilter;
      shot.magFilter = THREE.LinearFilter;
      material.uniforms.shot.value = shot;
    }
    renderer.copyFramebufferToTexture(shot);
  }

  /** Phủ khung hình đã chụp lên khung hình đang có. @param {number} opacity 1 = che hết, 0 = không thấy */
  function cover(opacity) {
    if (!shot || opacity <= 0) return;
    material.uniforms.opacity.value = Math.min(1, opacity);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = autoClear;
  }

  /** Bỏ khung hình đã chụp (xong chuyển cảnh thì trả bộ nhớ). */
  function dispose() {
    shot?.dispose();
    shot = null;
    material.uniforms.shot.value = null;
  }

  return { warm, grab, cover, dispose };
}
