import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BEACH_RADIUS } from './islandLayout.js';

/** Điểm camera nhìn vào (ngực/đầu Kỳ lân trên bục). */
const LOOK_AT = new THREE.Vector3(0, 1.4, 0);
/** Hướng đặt camera (hơi chếch phải, nhìn từ trên xuống — thấy nhiều mặt đảo & bạn bè hơn). */
const VIEW_DIR = new THREE.Vector3(0.22, 0.46, 1).normalize();
/** Khoảng cách camera mặc định (đủ xa để thấy nhiều cảnh vật và người chơi xung quanh). */
const DIST_LANDSCAPE = 15;
const DIST_PORTRAIT = 23;
/** Xa nhất người chơi tự kéo/zoom được khi đi theo Kỳ lân. */
const FOLLOW_MAX_DIST = 32;
/** Chế độ Toàn cảnh: camera bay lên cao nhìn cả hòn đảo (tâm đảo — màn chào cũng lượn quanh điểm này). */
const ISLAND_CENTER = new THREE.Vector3(0, 0, 0);
const OVERVIEW_DIR = new THREE.Vector3(0.18, 1.05, 0.75).normalize();
/** Bán kính cần lọt khung khi xem toàn cảnh (đảo + bờ cát, m). */
const OVERVIEW_FIT_RADIUS = BEACH_RADIUS + 3;
const OVERVIEW_FOV = 48;
/** Góc nhìn dọc của camera trên đảo (độ). */
export const DEFAULT_FOV = 35;
const CAMERA_FLY_SPEED = 2.6;
/** Màn chào: camera lượn nửa vòng quanh đảo rồi đáp xuống Kỳ lân. */
const INTRO_SEC = 5;
const INTRO_START_RADIUS = 115;
const INTRO_START_HEIGHT = 62;
/** Sương mù tối thiểu khi ở gần (m). */
const FOG_NEAR = 55;
const FOG_FAR = 230;
/** Khi mở bảng bên (Tủ đồ, Quiz): desktop dịch nhân vật sang trái nửa bề rộng bảng; mobile dịch lên trên. */
const SIDE_PANEL_PX = 416;
const MOBILE_PANEL_SHIFT_Y = 0.22;
/** Mobile: thu nhỏ khung hình để cả Kỳ lân vừa phần màn hình phía trên bảng. */
const MOBILE_PANEL_ZOOM = 0.55;
const DESKTOP_MIN_WIDTH = 768;
const VIEW_SHIFT_SPEED = 6;
/** Di chuyển chuột/ngón tay dưới ngưỡng này (px) thì coi là "chạm", không phải xoay camera. */
const TAP_THRESHOLD_PX = 6;
/** Độ cao mặt bục lúc khởi động — LOOK_AT tính theo vị trí này. */
const FOLLOW_GROUND_Y = 0.18;
const DEFAULT_NEAR = 0.1;
const NEAR_PER_DISTANCE = 0.02;
const MAX_NEAR = 3;
const DEFAULT_FAR = 900;
/**
 * Chế độ "đứng nhìn quanh" (ảnh 360° Trường VA): camera đứng yên tại chỗ đặt máy chụp, kéo để xoay,
 * cuộn chuột / chụm 2 ngón để phóng to. Góc nhìn dọc rộng hơn khi màn hình dựng đứng.
 */
const LOOK_FOV_LANDSCAPE = 70;
const LOOK_FOV_PORTRAIT = 84;
const LOOK_FOV_MIN = 32;
const LOOK_FOV_MAX = 100;
/** Góc nhìn hẹp nhất khi phóng to tự động (camera dõi theo Kỳ lân đi ra xa) cộng với người chơi tự phóng. */
const LOOK_FOV_AUTO_MIN = 24;
const LOOK_PITCH_MAX = 80;
/** Chỉ vẽ trong bán kính này quanh camera (khối ảnh 360° nằm gọn bên trong; đảo ở rất xa không phải vẽ). */
const LOOK_FAR = 90;
const LOOK_WHEEL_ZOOM = 0.0012;
const DEG = Math.PI / 180;

/**
 * Renderer, Scene, Camera, OrbitControls và xử lý resize.
 *
 * @param {HTMLElement} container
 * @returns {{ scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer,
 *   controls: OrbitControls, onTap: (object: THREE.Object3D, handler: () => void) => () => void,
 *   toScreen: (world: THREE.Vector3) => { x: number, y: number },
 *   setPanelFocus: (open: boolean) => void, update: (delta: number) => void,
 *   follow: (position: THREE.Vector3) => void, setOverview: (on: boolean) => void, isOverview: () => boolean,
 *   playIntro: () => Promise<void>,
 *   setLookAround: (opts: { eye: THREE.Vector3, yaw?: number, pitch?: number } | null) => void,
 *   setLookEye: (eye: THREE.Vector3) => void, setLook: (yaw: number, pitch?: number) => void,
 *   setLookAutoZoom: (k: number) => void,
 *   getLook: () => { yaw: number, pitch: number, fov: number, autoZoom: number } | null, lookFov: () => number,
 *   lookInputAt: () => number }}
 *   Chế độ nhìn quanh: yaw/pitch tính bằng độ — yaw 0 nhìn về -z, dương = quay sang phải; pitch dương = ngẩng lên.
 */
export function createWorld(container) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(DEFAULT_FOV, window.innerWidth / window.innerHeight, DEFAULT_NEAR, DEFAULT_FAR);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(LOOK_AT);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = FOLLOW_MAX_DIST;
  controls.minPolarAngle = 0.5;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // không cho camera chui xuống dưới mặt đất

  /** Đặt camera phía sau-trên điểm đang nhìn theo hướng mặc định (xa hơn khi màn hình dựng đứng). */
  function frameCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    const dist = aspect < 0.8 ? DIST_PORTRAIT : DIST_LANDSCAPE;
    camera.aspect = aspect;
    camera.position.copy(controls.target).addScaledVector(VIEW_DIR, dist);
    camera.updateProjectionMatrix();
    controls.update();
  }
  frameCamera();

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (look) {
      camera.aspect = window.innerWidth / window.innerHeight;
      applyLook();
      camera.updateProjectionMatrix();
    } else if (overview || flying) {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    } else {
      frameCamera();
    }
  });

  // ── Chạm vào object (phân biệt với kéo xoay camera) ──────────────────
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tapTargets = [];
  let downPos = null;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (moved > TAP_THRESHOLD_PX) return;

    pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Chọn vật nằm trên cùng ở chỗ chạm (cái người chơi đang thấy), vd huy hiệu mũi tên vẽ đè lên bảng tên Kỳ lân.
    let best = null;
    for (const entry of tapTargets) {
      for (const hit of raycaster.intersectObject(entry.object, true)) {
        if (isShown(hit.object) && (!best || drawnAbove(hit, best.hit))) best = { hit, entry };
      }
    }
    best?.entry.handler();
  });

  /**
   * Vật đang hiện thật (nó và mọi lớp cha đều hiện). Tia chạm của three.js trúng cả vật đang ẩn — vd bong bóng sticker
   * ẩn cạnh đầu Kỳ lân — nên phải tự bỏ qua, kẻo vật ẩn "nuốt" mất cú chạm vào mũi tên / bạn bè phía sau.
   * @param {THREE.Object3D} object
   */
  function isShown(object) {
    for (let o = object; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  /**
   * Chỗ chạm `a` nằm trên chỗ chạm `b` trên màn hình: vật vẽ đè lên mọi thứ (không so độ sâu — huy hiệu mũi tên, bảng tên)
   * nằm trên vật thường; giữa các vật đó, vật vẽ sau (renderOrder lớn hơn) nằm trên; còn lại vật gần camera hơn nằm trên
   * (khi nhiều Kỳ lân đứng chồng nhau).
   * @param {THREE.Intersection} a
   * @param {THREE.Intersection} b
   */
  function drawnAbove(a, b) {
    const overA = a.object.material?.depthTest === false;
    const overB = b.object.material?.depthTest === false;
    if (overA !== overB) return overA;
    if (overA && a.object.renderOrder !== b.object.renderOrder) return a.object.renderOrder > b.object.renderOrder;
    return a.distance < b.distance;
  }

  /** @returns {() => void} huỷ đăng ký */
  function onTap(object, handler) {
    const entry = { object, handler };
    tapTargets.push(entry);
    return () => {
      const i = tapTargets.indexOf(entry);
      if (i >= 0) tapTargets.splice(i, 1);
    };
  }

  const projected = new THREE.Vector3();
  function toScreen(world) {
    projected.copy(world).project(camera);
    return {
      x: (projected.x * 0.5 + 0.5) * window.innerWidth,
      y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  // ── Dịch khung hình khi mở bảng bên (camera.setViewOffset) ───────────
  let panelOpen = false;
  const shift = { x: 0, y: 0, zoom: 1 };

  function setPanelFocus(open) {
    panelOpen = open;
  }

  /** Sương mù lùi xa theo khoảng cách camera (toàn cảnh vẫn rõ, cận cảnh vẫn có chiều sâu). */
  function updateFog() {
    if (!scene.fog) return;
    const d = camera.position.distanceTo(controls.target);
    scene.fog.near = Math.max(FOG_NEAR, d + 18);
    scene.fog.far = Math.max(FOG_FAR, d + 95);
  }

  /**
   * Camera càng xa càng đẩy mặt cắt gần ra: bộ đệm chiều sâu đủ mịn để cỏ, cát, đường đi (cách nhau vài mm)
   * không nhấp nháy lẫn vào nhau khi nhìn toàn cảnh đảo.
   */
  function updateNear() {
    const d = look ? 0 : camera.position.distanceTo(controls.target);
    const near = THREE.MathUtils.clamp(d * NEAR_PER_DISTANCE, DEFAULT_NEAR, MAX_NEAR);
    if (Math.abs(near - camera.near) < camera.near * 0.15) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  // ── Màn chào khi mở game ──────────────────────────────────────────────
  let intro = null;
  function playIntro() {
    return new Promise((resolve) => {
      const endT = controls.target.clone();
      const endP = camera.position.clone();
      const off = endP.clone().sub(endT);
      const endAngle = Math.atan2(off.x, off.z);
      intro = {
        t: 0,
        endT,
        endP,
        endAngle,
        endRadius: Math.hypot(off.x, off.z),
        endHeight: off.y,
        resolve,
      };
      flying = true;
      controls.enabled = false;
      const skip = () => finishIntro();
      intro.skip = skip;
      window.addEventListener('pointerdown', skip, { once: true });
      window.addEventListener('keydown', skip, { once: true });
    });
  }

  function finishIntro() {
    if (!intro) return;
    controls.target.copy(intro.endT);
    camera.position.copy(intro.endP);
    window.removeEventListener('pointerdown', intro.skip);
    window.removeEventListener('keydown', intro.skip);
    const done = intro.resolve;
    intro = null;
    flying = false;
    controls.enabled = true;
    done();
  }

  function updateIntro(delta) {
    if (!intro) return;
    intro.t = Math.min(1, intro.t + delta / INTRO_SEC);
    const e = 1 - (1 - intro.t) ** 3; // chậm dần khi đáp xuống
    const angle = intro.endAngle + Math.PI * (1 - e);
    const radius = THREE.MathUtils.lerp(INTRO_START_RADIUS, intro.endRadius, e);
    const height = THREE.MathUtils.lerp(INTRO_START_HEIGHT, intro.endHeight, e);
    controls.target.lerpVectors(ISLAND_CENTER, intro.endT, e);
    camera.position.set(controls.target.x + Math.sin(angle) * radius, controls.target.y + height, controls.target.z + Math.cos(angle) * radius);
    camera.lookAt(controls.target);
    if (intro.t >= 1) finishIntro();
  }

  function update(delta) {
    if (look) {
      applyLook();
    } else {
      controls.update();
      updateIntro(delta);
      updateFly(delta);
    }
    updateFog();
    updateNear();
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    const desktop = w >= DESKTOP_MIN_WIDTH;
    const targetX = panelOpen && desktop ? SIDE_PANEL_PX / 2 / w : 0;
    const targetY = panelOpen && !desktop ? MOBILE_PANEL_SHIFT_Y : 0;
    const targetZoom = panelOpen && !desktop ? MOBILE_PANEL_ZOOM : 1;
    const k = Math.min(1, delta * VIEW_SHIFT_SPEED);
    shift.x += (targetX - shift.x) * k;
    shift.y += (targetY - shift.y) * k;
    shift.zoom += (targetZoom - shift.zoom) * k;

    const settled = Math.abs(shift.x) < 1e-4 && Math.abs(shift.y) < 1e-4 && Math.abs(shift.zoom - 1) < 1e-4;
    if (settled) {
      if (camera.view?.enabled || camera.zoom !== 1) {
        camera.zoom = 1;
        camera.clearViewOffset(); // gọi luôn updateProjectionMatrix
      }
      return;
    }
    camera.zoom = shift.zoom;
    camera.setViewOffset(w, hgt, shift.x * w, shift.y * hgt, w, hgt);
  }

  // ── Camera bám theo Kỳ lân (giữ nguyên góc xoay người chơi đã chọn) ──
  const followTarget = new THREE.Vector3();
  const followDelta = new THREE.Vector3();
  let hasFollow = false;
  function follow(position) {
    followTarget.set(position.x, position.y + LOOK_AT.y - FOLLOW_GROUND_Y, position.z);
    hasFollow = true;
    if (overview || flying || look) return; // đang xem toàn cảnh / nhìn quanh ảnh 360° → không kéo camera theo
    followDelta.subVectors(followTarget, controls.target);
    controls.target.add(followDelta);
    camera.position.add(followDelta);
  }

  // ── Toàn cảnh đảo: bay lên cao rồi bay về đúng chỗ cũ ─────────────────
  let overview = false;
  let flying = false;
  const saved = { target: new THREE.Vector3(), position: new THREE.Vector3() };
  const fly = { fromT: new THREE.Vector3(), fromP: new THREE.Vector3(), toT: new THREE.Vector3(), toP: new THREE.Vector3(), t: 1 };

  function startFly(toTarget, toPosition) {
    fly.fromT.copy(controls.target);
    fly.fromP.copy(camera.position);
    fly.toT.copy(toTarget);
    fly.toP.copy(toPosition);
    fly.t = 0;
    flying = true;
    controls.enabled = false;
  }

  let targetFov = DEFAULT_FOV;
  function updateFly(delta) {
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, delta * CAMERA_FLY_SPEED);
      camera.updateProjectionMatrix();
    }
    if (!flying) return;
    fly.t = Math.min(1, fly.t + delta * CAMERA_FLY_SPEED * 0.5);
    const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2; // easeInOutCubic
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    camera.position.lerpVectors(fly.fromP, fly.toP, e);
    if (fly.t >= 1) {
      flying = false;
      controls.enabled = true;
    }
  }

  function setOverview(on) {
    if (on === overview) return;
    overview = on;
    if (on) {
      saved.target.copy(controls.target);
      saved.position.copy(camera.position);
      // Khoảng cách vừa đủ để cả đảo lọt khung theo chiều hẹp hơn của màn hình (điện thoại dựng đứng).
      targetFov = OVERVIEW_FOV;
      const halfV = THREE.MathUtils.degToRad(OVERVIEW_FOV / 2);
      const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
      const dist = THREE.MathUtils.clamp(OVERVIEW_FIT_RADIUS / Math.tan(Math.min(halfV, halfH)), 80, 340);
      controls.maxDistance = dist * 1.3;
      controls.minPolarAngle = 0.05;
      startFly(ISLAND_CENTER, ISLAND_CENTER.clone().addScaledVector(OVERVIEW_DIR, dist));
    } else {
      controls.maxDistance = FOLLOW_MAX_DIST;
      controls.minPolarAngle = 0.5;
      targetFov = DEFAULT_FOV;
      // Bay về chỗ Kỳ lân đang đứng (có thể đã chạy đi trong lúc xem toàn cảnh), giữ góc nhìn cũ.
      const target = hasFollow ? followTarget.clone() : saved.target.clone();
      startFly(target, target.clone().add(saved.position.sub(saved.target)));
    }
  }

  // ── Đứng nhìn quanh ảnh 360° (Trường VA) ──────────────────────────────
  /**
   * `zoom`: người chơi tự phóng (cuộn chuột / chụm ngón); `autoZoom`: phóng tự động (setLookAutoZoom).
   * @type {{ eye: THREE.Vector3, yaw: number, pitch: number, zoom: number, autoZoom: number, inputAt: number } | null}
   */
  let look = null;
  const lookTarget = new THREE.Vector3();
  const lookPointers = new Map();
  let pinch = null;

  const lookBaseFov = () => (camera.aspect < 0.8 ? LOOK_FOV_PORTRAIT : LOOK_FOV_LANDSCAPE);
  const clampPitch = (p) => THREE.MathUtils.clamp(p, -LOOK_PITCH_MAX, LOOK_PITCH_MAX);
  const clampZoom = (z) => THREE.MathUtils.clamp(z, LOOK_FOV_MIN / lookBaseFov(), LOOK_FOV_MAX / lookBaseFov());

  /**
   * Đặt camera theo hướng nhìn `view` (mặc định: hướng đang nhìn). Phóng = mức người chơi tự phóng × `autoZoom` của `view`.
   * @param {{ eye: THREE.Vector3, yaw: number, pitch: number, autoZoom: number }} [view]
   */
  function applyLook(view = look) {
    const fov = Math.max(LOOK_FOV_AUTO_MIN, lookBaseFov() * look.zoom * view.autoZoom);
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const yaw = view.yaw * DEG;
    const pitch = view.pitch * DEG;
    camera.position.copy(view.eye);
    lookTarget.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(view.eye);
    camera.lookAt(lookTarget);
  }

  const pinchDist = () => {
    const [a, b] = [...lookPointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!look) return;
    lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    renderer.domElement.setPointerCapture?.(e.pointerId);
    if (lookPointers.size === 2) pinch = { dist: pinchDist(), zoom: look.zoom };
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    const p = look && lookPointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    look.inputAt = performance.now();
    if (lookPointers.size >= 2) {
      if (pinch) look.zoom = clampZoom((pinch.zoom * pinch.dist) / pinchDist());
      return;
    }
    // Kéo ảnh đi theo ngón tay: mỗi px ứng với (góc nhìn dọc / chiều cao màn hình) độ.
    const degPerPx = camera.fov / window.innerHeight;
    look.yaw -= dx * degPerPx;
    look.pitch = clampPitch(look.pitch + dy * degPerPx);
  });
  const releaseLookPointer = (e) => {
    lookPointers.delete(e.pointerId);
    if (lookPointers.size < 2) pinch = null;
  };
  renderer.domElement.addEventListener('pointerup', releaseLookPointer);
  renderer.domElement.addEventListener('pointercancel', releaseLookPointer);
  renderer.domElement.addEventListener(
    'wheel',
    (e) => {
      if (!look) return;
      e.preventDefault();
      look.zoom = clampZoom(look.zoom * Math.exp(e.deltaY * LOOK_WHEEL_ZOOM));
      look.inputAt = performance.now();
    },
    { passive: false },
  );

  /**
   * Bật chế độ nhìn quanh tại `eye` (null = tắt, camera bay về sau lưng Kỳ lân như bình thường).
   * @param {{ eye: THREE.Vector3, yaw?: number, pitch?: number } | null} opts
   */
  function setLookAround(opts) {
    if (opts) {
      if (!look) {
        if (overview) {
          overview = false;
          controls.maxDistance = FOLLOW_MAX_DIST;
          controls.minPolarAngle = 0.5;
        }
        flying = false;
        targetFov = DEFAULT_FOV;
        controls.enabled = false;
        camera.far = LOOK_FAR;
      }
      look = { eye: new THREE.Vector3().copy(opts.eye), yaw: opts.yaw ?? 0, pitch: clampPitch(opts.pitch ?? 0), zoom: 1, autoZoom: 1, inputAt: 0 };
      controls.target.copy(look.eye); // "điểm đang nhìn" cho phần vẽ chi tiết bạn bè gần đó
      applyLook();
      camera.updateProjectionMatrix();
      return;
    }
    if (!look) return;
    look = null;
    lookPointers.clear();
    pinch = null;
    camera.far = DEFAULT_FAR;
    camera.fov = DEFAULT_FOV;
    targetFov = DEFAULT_FOV;
    controls.enabled = true;
    controls.target.copy(hasFollow ? followTarget : LOOK_AT);
    frameCamera();
  }

  return {
    scene, camera, renderer, controls, onTap, toScreen, setPanelFocus, update, follow, setOverview, playIntro,
    isOverview: () => overview,
    setLookAround,
    /** Dời chỗ đứng nhìn (sang điểm chụp khác), giữ hướng nhìn. @param {THREE.Vector3} eye */
    setLookEye(eye) {
      if (!look) return;
      look.eye.copy(eye);
      controls.target.copy(eye);
    },
    /** Quay hướng nhìn (độ). @param {number} yaw @param {number} [pitch] */
    setLook(yaw, pitch) {
      if (!look) return;
      look.yaw = yaw;
      if (pitch !== undefined) look.pitch = clampPitch(pitch);
    },
    /**
     * Phóng to tự động khi đang nhìn quanh (1 = bình thường, nhỏ hơn = hẹp lại), nhân thêm với mức người chơi tự phóng.
     * @param {number} k
     */
    setLookAutoZoom(k) {
      if (look) look.autoZoom = k;
    },
    /**
     * Đặt tạm camera theo một hướng nhìn khác để vẽ cảnh đó (vd cảnh cũ đang mờ dần khi chuyển điểm trong Trường VA); null = về
     * hướng đang nhìn. Không đổi hướng đang nhìn.
     * @param {{ eye: THREE.Vector3, yaw: number, pitch: number, autoZoom: number } | null} view
     */
    poseLook(view) {
      if (look) applyLook(view ?? look);
    },
    getLook: () => (look ? { yaw: look.yaw, pitch: look.pitch, fov: camera.fov, autoZoom: look.autoZoom } : null),
    /** Góc nhìn dọc (độ) khi nhìn quanh ảnh 360° chưa kể phóng tự động — gồm mức người chơi tự phóng (chưa nhìn quanh: 1). */
    lookFov: () => lookBaseFov() * (look?.zoom ?? 1),
    /** Lần cuối người chơi tự kéo / phóng ảnh (performance.now(), 0 = chưa). */
    lookInputAt: () => look?.inputAt ?? 0,
  };
}
