import * as THREE from 'three';

/** Pháo hoa đêm Tết: vài chùm hạt sáng nở trên trời phía trước camera (dùng lại một bể hạt cố định). */

const BURSTS = 5;
const SPARKS = 150;
const LIFE_SEC = 2.6;
const GAP_SEC = [0.5, 1.6];
const DISTANCE = [45, 80];
const HEIGHT = [11, 20];
/** Nở lệch tối đa bao nhiêu (rad) so với hướng camera đang nhìn → người chơi luôn thấy. */
const SPREAD = 0.55;
const SPEED = [6, 10];
const GRAVITY = 2.2;
const DRAG = 0.9;
const COLORS = ['#FF5252', '#FFD54F', '#69F0AE', '#40C4FF', '#FF80AB', '#FFFFFF', '#FFAB40'];

const between = ([a, b]) => a + Math.random() * (b - a);

function sparkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/**
 * @returns {{ object: THREE.Points, update: (delta: number, active: boolean, camera: THREE.Camera) => void }}
 *   `active` = đang bắn (ban đêm); `camera` để nở ở phía đang nhìn
 */
export function createFireworks() {
  const count = BURSTS * SPARKS;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocity = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ map: sparkTexture(), size: 1.6, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  points.frustumCulled = false;
  points.visible = false;

  const bursts = Array.from({ length: BURSTS }, () => ({ age: Infinity, color: new THREE.Color() }));
  let wait = 0;

  const look = new THREE.Vector3();

  function launch(b, index, camera) {
    b.age = 0;
    b.color.set(COLORS[Math.floor(Math.random() * COLORS.length)]);
    camera.getWorldDirection(look);
    const a = Math.atan2(look.x, look.z) + (Math.random() * 2 - 1) * SPREAD;
    const r = between(DISTANCE);
    const y = between(HEIGHT);
    const speed = between(SPEED);
    for (let i = index * SPARKS; i < (index + 1) * SPARKS; i++) {
      positions.set([camera.position.x + Math.sin(a) * r, y, camera.position.z + Math.cos(a) * r], i * 3);
      // Hướng đều trên mặt cầu.
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const v = speed * (0.75 + Math.random() * 0.25);
      velocity.set([Math.cos(t) * s * v, u * v, Math.sin(t) * s * v], i * 3);
    }
  }

  function update(delta, active, camera) {
    wait -= delta;
    if (active && wait <= 0) {
      const index = bursts.findIndex((b) => b.age > LIFE_SEC);
      if (index >= 0) launch(bursts[index], index, camera);
      wait = between(GAP_SEC);
    }
    let alive = false;
    const slow = Math.exp(-DRAG * delta);
    bursts.forEach((b, index) => {
      if (b.age > LIFE_SEC) return;
      b.age += delta;
      alive = true;
      const fade = Math.max(0, 1 - b.age / LIFE_SEC) ** 1.1;
      for (let i = index * SPARKS; i < (index + 1) * SPARKS; i++) {
        const k = i * 3;
        velocity[k] *= slow;
        velocity[k + 1] = velocity[k + 1] * slow - GRAVITY * delta;
        velocity[k + 2] *= slow;
        positions[k] += velocity[k] * delta;
        positions[k + 1] += velocity[k + 1] * delta;
        positions[k + 2] += velocity[k + 2] * delta;
        // Lập loè nhẹ khi sắp tắt.
        const f = fade * (b.age > LIFE_SEC * 0.55 && i % 3 === 0 ? 0.4 + Math.random() * 0.6 : 1);
        colors[k] = b.color.r * f;
        colors[k + 1] = b.color.g * f;
        colors[k + 2] = b.color.b * f;
      }
    });
    points.visible = alive;
    if (alive) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
  }

  return { object: points, update };
}
