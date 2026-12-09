import * as THREE from 'three';

/**
 * Ảnh 360° dạng khối lập phương 6 mặt (định dạng ô ảnh của tour 3DVista), dựng quanh camera và tải dần
 * từ mờ tới nét: mức 3 (512 px mỗi mặt, đủ 6 mặt) trước; mức 2 (1024 px) và mức 1 (2048 px) chỉ tải
 * những ô đang nằm trong khung nhìn. Camera nhìn về -z là yaw 0 (giữa mặt trước), +x là bên phải.
 */

/** Mặt khối (nửa cạnh = 1): góc trên-trái của ảnh, hướng "sang phải" và "xuống dưới" của ảnh. */
const FACES = [
  { id: 'f', o: [-1, 1, -1], r: [2, 0, 0], d: [0, -2, 0] },
  { id: 'r', o: [1, 1, -1], r: [0, 0, 2], d: [0, -2, 0] },
  { id: 'b', o: [1, 1, 1], r: [-2, 0, 0], d: [0, -2, 0] },
  { id: 'l', o: [-1, 1, 1], r: [0, 0, -2], d: [0, -2, 0] },
  { id: 'u', o: [-1, 1, 1], r: [2, 0, 0], d: [0, 0, -2] },
  { id: 'd', o: [-1, -1, -1], r: [2, 0, 0], d: [0, 0, 2] },
];
/**
 * Các lớp ảnh: lớp nét hơn đặt hơi gần camera hơn để che lớp mờ phía sau (kiểm tra độ sâu) và được vẽ trước
 * (đỡ tô đè). Camera đứng ở tâm khối nên co nhỏ khối không làm ảnh lệch.
 */
const LAYERS = [
  { level: 3, grid: 1, scale: 1, order: -1, priority: 300 },
  { level: 2, grid: 2, scale: 0.992, order: -2, priority: 200 },
  { level: 1, grid: 4, scale: 0.984, order: -3, priority: 100 },
];
/** Thứ tự vẽ của khối ảnh mới khi đang chuyển cảnh: sau khối cũ, trước Kỳ lân. */
const FADE_ORDER = -0.5;
/** Kiểm tra ô nào đang trong khung nhìn mỗi bấy nhiêu giây. */
const VISIBLE_CHECK_SEC = 0.15;
/** Mỗi khung hình chỉ đưa tối đa bấy nhiêu ô ảnh lên GPU (tránh giật). */
const UPLOADS_PER_FRAME = 2;
/** Ô tải lỗi: thử lại sau bấy nhiêu giây. */
const RETRY_SEC = 6;
const TMP_DIR = new THREE.Vector3();

/**
 * Hàng đợi tải ô ảnh dùng chung (giới hạn số ảnh tải cùng lúc, ô quan trọng tải trước, huỷ được ô không còn cần).
 *
 * @param {{ concurrency?: number }} [opts]
 * @returns {{ load: (url: string, priority: number, done: (img: HTMLImageElement | null) => void) => { cancel: () => void },
 *   prefetch: (url: string) => void }}
 */
export function createTileLoader({ concurrency = 6 } = {}) {
  const queue = [];
  let active = 0;

  function finish(job, img) {
    if (job.state !== 'loading') return;
    job.state = 'done';
    active -= 1;
    job.done?.(img);
    pump();
  }

  function pump() {
    if (active >= concurrency || !queue.length) return;
    queue.sort((a, b) => b.priority - a.priority);
    while (active < concurrency && queue.length) {
      const job = queue.shift();
      if (job.state !== 'queued') continue;
      job.state = 'loading';
      active += 1;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      job.img = img;
      img.onload = () => {
        // Giải mã ảnh trước khi đưa lên GPU để khung hình không bị khựng.
        const decoded = typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
        decoded.then(() => finish(job, img));
      };
      img.onerror = () => finish(job, null);
      img.src = job.url;
    }
  }

  function load(url, priority, done) {
    const job = { url, priority, done, state: 'queued', img: null };
    queue.push(job);
    pump();
    return {
      cancel() {
        if (job.state === 'queued') {
          job.state = 'cancelled';
          return;
        }
        if (job.state !== 'loading') return;
        job.state = 'cancelled';
        job.img.onload = null;
        job.img.onerror = null;
        job.img.src = ''; // dừng tải
        active -= 1;
        pump();
      },
    };
  }

  /** Tải trước vào bộ nhớ đệm của trình duyệt (ưu tiên thấp nhất, không giữ ảnh). */
  function prefetch(url) {
    load(url, -1, null);
  }

  return { load, prefetch };
}

/** Hình vuông của một ô ảnh trên mặt khối (nửa cạnh = 1). */
function tileGeometry(face, grid, row, col) {
  const corner = (u, v) => [0, 1, 2].map((k) => face.o[k] + face.r[k] * u + face.d[k] * v);
  const u0 = col / grid;
  const u1 = (col + 1) / grid;
  const v0 = row / grid;
  const v1 = (row + 1) / grid;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...corner(u0, v0), ...corner(u1, v0), ...corner(u0, v1), ...corner(u1, v1)], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  geo.setIndex([0, 2, 1, 1, 2, 3]); // mặt trước quay vào trong khối (camera ở tâm)
  return geo;
}

/**
 * Một ảnh 360°.
 *
 * @param {{ loader: ReturnType<typeof createTileLoader>, renderer: THREE.WebGLRenderer,
 *   tileUrl: (face: string, level: number, row: number, col: number) => string,
 *   halfSize: number, maxLevel?: number, maxSharpTiles?: number }} opts
 *   `maxLevel`: mức nét nhất được tải (1 = nét nhất, 3 = chỉ ảnh mờ); `maxSharpTiles`: số ô mức 1 giữ tối đa.
 * @returns {{ object: THREE.Group, ready: Promise<void>, isReady: () => boolean, failed: () => boolean,
 *   setFade: (alpha: number | null) => void, setMaxLevel: (level: number) => void,
 *   update: (delta: number, camera: THREE.Camera) => void, dispose: () => void }}
 */
export function createPanorama({ loader, renderer, tileUrl, halfSize, maxLevel = 1, maxSharpTiles = 40 }) {
  const object = new THREE.Group();
  object.name = 'panorama';
  let level = maxLevel;
  let fade = null;
  let disposed = false;
  let visibleTimer = 0;
  let readyCount = 0;
  let resolveReady;
  const ready = new Promise((resolve) => (resolveReady = resolve));
  const uploads = [];
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const viewDir = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  const layers = LAYERS.map((spec) => {
    const group = new THREE.Group();
    group.scale.setScalar(halfSize * spec.scale);
    object.add(group);
    const tiles = [];
    for (const face of FACES) {
      for (let row = 0; row < spec.grid; row++) {
        for (let col = 0; col < spec.grid; col++) {
          const u = (col + 0.5) / spec.grid;
          const v = (row + 0.5) / spec.grid;
          const center = new THREE.Vector3(...[0, 1, 2].map((k) => face.o[k] + face.r[k] * u + face.d[k] * v));
          tiles.push({ spec, face, row, col, center, radius: Math.SQRT2 / spec.grid, mesh: null, job: null, state: 'idle', seen: 0, retryAt: 0 });
        }
      }
    }
    return { spec, group, tiles };
  });

  function request(tile, priority) {
    tile.state = 'loading';
    tile.job = loader.load(tileUrl(tile.face.id, tile.spec.level, tile.row, tile.col), priority, (img) => {
      tile.job = null;
      if (disposed) return;
      if (!img) {
        tile.state = 'failed';
        tile.retryAt = performance.now() + RETRY_SEC * 1000;
        return;
      }
      tile.state = 'decoded'; // tải xong, chờ lượt đưa lên GPU
      uploads.push({ tile, img });
    });
  }

  function cancel(tile) {
    tile.job?.cancel();
    tile.job = null;
    if (tile.state === 'loading') tile.state = 'idle';
  }

  function applyMaterial(tile) {
    const m = tile.mesh.material;
    const fading = fade !== null;
    m.transparent = false;
    m.blending = fading ? THREE.CustomBlending : THREE.NormalBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.opacity = fading ? fade : 1;
    m.depthTest = !fading;
    m.depthWrite = !fading;
    m.needsUpdate = true;
    tile.mesh.renderOrder = fading ? FADE_ORDER : tile.spec.order;
    tile.mesh.visible = !fading || tile.spec.level === 3;
  }

  function upload({ tile, img }) {
    if (tile.state !== 'decoded') return;
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false; // ảnh luôn được xem gần cỡ thật — bỏ mipmap cho đỡ tốn bộ nhớ
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    renderer.initTexture(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
    tile.mesh = new THREE.Mesh(tileGeometry(tile.face, tile.spec.grid, tile.row, tile.col), mat);
    tile.mesh.matrixAutoUpdate = false;
    tile.state = 'ready';
    tile.seen = performance.now();
    applyMaterial(tile);
    layers.find((l) => l.spec === tile.spec).group.add(tile.mesh);
    if (tile.spec.level === 3) {
      readyCount += 1;
      if (readyCount === FACES.length) resolveReady();
    }
  }

  function drop(tile) {
    cancel(tile);
    if (tile.state === 'decoded') {
      const i = uploads.findIndex((u) => u.tile === tile);
      if (i >= 0) uploads.splice(i, 1);
      tile.state = 'idle';
    }
    if (!tile.mesh) return;
    tile.mesh.removeFromParent();
    tile.mesh.geometry.dispose();
    tile.mesh.material.map.dispose();
    tile.mesh.material.dispose();
    tile.mesh = null;
    tile.state = 'idle';
  }

  // Mức 3 (ảnh mờ cả 6 mặt) tải ngay.
  for (const tile of layers[0].tiles) request(tile, layers[0].spec.priority);

  /** Ô nào đang nằm trong khung nhìn → tải ô nét còn thiếu, huỷ ô không còn cần, bỏ bớt ô nét cũ. */
  function checkVisible(camera) {
    object.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    camera.getWorldDirection(viewDir);
    camera.getWorldPosition(camPos);
    const now = performance.now();
    for (const layer of layers) {
      if (layer.spec.level === 3) continue;
      const allowed = layer.spec.level >= level && readyCount === FACES.length;
      for (const tile of layer.tiles) {
        sphere.center.copy(tile.center).applyMatrix4(layer.group.matrixWorld);
        sphere.radius = tile.radius * halfSize * layer.spec.scale;
        const visible = allowed && frustum.intersectsSphere(sphere);
        if (visible) tile.seen = now;
        if (!visible) {
          if (tile.state === 'loading') cancel(tile);
          continue;
        }
        if (tile.state === 'idle' || (tile.state === 'failed' && now >= tile.retryAt)) {
          // Ô gần giữa khung nhìn tải trước.
          const facing = TMP_DIR.copy(sphere.center).sub(camPos).normalize().dot(viewDir);
          request(tile, layer.spec.priority + facing * 50);
        }
      }
      if (layer.spec.level === 1) trim(layer, now);
    }
  }

  /** Giữ tối đa `maxSharpTiles` ô nét: bỏ những ô lâu không nhìn tới. */
  function trim(layer, now) {
    const ready = layer.tiles.filter((t) => t.state === 'ready');
    if (ready.length <= maxSharpTiles) return;
    ready
      .filter((t) => t.seen < now)
      .sort((a, b) => a.seen - b.seen)
      .slice(0, ready.length - maxSharpTiles)
      .forEach(drop);
  }

  function update(delta, camera) {
    if (disposed) return;
    for (let i = 0; i < UPLOADS_PER_FRAME && uploads.length; i++) upload(uploads.shift());
    if (readyCount < FACES.length) {
      const now = performance.now();
      for (const tile of layers[0].tiles) if (tile.state === 'failed' && now >= tile.retryAt) request(tile, layers[0].spec.priority);
    }
    if (fade !== null) return;
    visibleTimer -= delta;
    if (visibleTimer > 0) return;
    visibleTimer = VISIBLE_CHECK_SEC;
    checkVisible(camera);
  }

  /**
   * Chế độ hoà dần khi chuyển cảnh: `alpha` 0→1 vẽ đè lên khối ảnh cũ (chỉ lớp mờ); `null` = bình thường.
   * @param {number | null} alpha
   */
  function setFade(alpha) {
    const was = fade;
    fade = alpha;
    if (alpha !== null && was !== null) {
      for (const tile of layers[0].tiles) if (tile.mesh) tile.mesh.material.opacity = alpha;
      return;
    }
    for (const layer of layers) for (const tile of layer.tiles) if (tile.mesh) applyMaterial(tile);
    visibleTimer = 0;
  }

  /** @param {number} next mức nét nhất được tải (1–3) */
  function setMaxLevel(next) {
    level = Math.max(1, Math.min(3, next));
    visibleTimer = 0;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const layer of layers) layer.tiles.forEach(drop);
    uploads.length = 0;
    object.removeFromParent();
  }

  return {
    object,
    ready,
    isReady: () => readyCount === FACES.length,
    /** Có mặt ảnh mờ (mức 3) đang tải lỗi (mạng chập chờn / không tới được trang tour). */
    failed: () => layers[0].tiles.some((t) => t.state === 'failed'),
    setFade,
    setMaxLevel,
    update,
    dispose,
  };
}
