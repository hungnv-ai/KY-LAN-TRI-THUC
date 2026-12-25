import * as THREE from 'three';
import { EXPLORE } from '../config.js';
import { createSpring, resetSpring, turnTo } from './spring.js';

/** Bán kính "thân" Kỳ lân khi va chạm với vật cản (m). */
const BODY_RADIUS = 0.45;
/** Độ nhanh khi xoay người (lò xo): theo hướng chạy; đứng yên quay về camera thì từ tốn hơn. */
const TURN_OMEGA = 14;
const TURN_STILL_OMEGA = 10;
/** Còn lệch dưới mức này (radian) là quay xong. */
const TURN_DONE = 0.01;
/** Gia tốc / hãm (càng lớn càng "dính tay"). */
const ACCEL = 10;

const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpMove = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Điều khiển nhân vật: nhận hướng (x, y) từ bàn phím / cần điều khiển, di chuyển
 * theo hướng nhìn của camera, va chạm vật cản, bám độ cao mặt đất, xoay mặt theo hướng chạy.
 *
 * @param {{ object: THREE.Object3D, setLocomotion: (s: number) => void }} mascot
 * @param {{ groundHeight: (x: number, z: number) => number, resolve: (p: THREE.Vector3, r: number) => void }} island
 * @param {THREE.Camera} camera
 * @returns {{ update: (delta: number, input: { x: number, y: number, run: boolean }, steer?: boolean) => number,
 *   teleport: (x: number, z: number) => void, faceCamera: () => void, setRideSpeed: (speed: number) => void,
 *   setSpeedScale: (k: number) => void, speed: () => number, riding: () => boolean }}
 *   `update` trả về số mét đã đi trong frame; `steer: false` — nơi khác đang tự điều khiển Kỳ lân (vd Kỳ lân tự đi trong
 *   Trường VA): không xoay mặt, bỏ yêu cầu quay về camera. `faceCamera` quay mặt Kỳ lân về phía người chơi.
 */
export function createMovement(mascot, island, camera) {
  const position = mascot.object.position;
  const velocity = new THREE.Vector3();
  let rideSpeed = 0; // > 0 khi đang cưỡi ván trượt / mây (tốc độ cố định, không bước chân)
  let speedScale = 1; // < 1 khi đi trong Trường VA (ảnh thật, phòng nhỏ → đi chậm lại)
  let faceYaw = null; // hướng cần quay khi đứng yên (ví dụ quay mặt về camera, hoặc quay nốt khi vừa dừng)
  const turning = createSpring();
  position.y = island.groundHeight(position.x, position.z);

  function update(delta, input, steer = true) {
    // Hướng camera chiếu xuống mặt đất.
    camera.getWorldDirection(tmpForward);
    tmpForward.y = 0;
    tmpForward.normalize();
    tmpRight.crossVectors(tmpForward, UP);

    const magnitude = Math.min(1, Math.hypot(input.x, input.y));
    const base = rideSpeed > 0 ? rideSpeed : input.run ? EXPLORE.RUN_SPEED : EXPLORE.WALK_SPEED;
    const speed = base * magnitude * speedScale;
    tmpMove.set(0, 0, 0).addScaledVector(tmpForward, input.y).addScaledVector(tmpRight, input.x);
    if (tmpMove.lengthSq() > 0) tmpMove.normalize().multiplyScalar(speed);

    const k = Math.min(1, delta * ACCEL);
    velocity.x += (tmpMove.x - velocity.x) * k;
    velocity.z += (tmpMove.z - velocity.z) * k;

    const before = { x: position.x, z: position.z };
    position.x += velocity.x * delta;
    position.z += velocity.z * delta;
    island.resolve(position, BODY_RADIUS);
    position.y = island.groundHeight(position.x, position.z);

    const moved = Math.hypot(position.x - before.x, position.z - before.z);
    const currentSpeed = delta > 0 ? moved / delta : 0;

    // Xoay mặt theo hướng chạy (hoặc về camera khi được yêu cầu và đang đứng yên). Nơi khác đang tự điều khiển Kỳ lân
    // (steer = false) thì không xoay — không "giành" hướng mặt với nơi đó.
    const facing = mascot.object.rotation;
    if (!steer) {
      faceYaw = null;
      resetSpring(turning, facing.y);
    } else if (currentSpeed > 0.3 && Math.hypot(velocity.x, velocity.z) > 0.3) {
      // (bị đẩy khỏi vật cản khi đang đứng yên thì không quay mặt)
      faceYaw = Math.atan2(velocity.x, velocity.z);
      facing.y = turnTo(turning, facing.y, faceYaw, TURN_OMEGA, delta);
    } else if (facing.y !== turning.value) {
      faceYaw = null; // nơi khác vừa đặt lại hướng mặt (dịch chuyển, vào / rời trường…) → giữ hướng đó
      resetSpring(turning, facing.y);
    } else if (faceYaw !== null) {
      facing.y = turnTo(turning, facing.y, faceYaw, TURN_STILL_OMEGA, delta);
      if (Math.abs(Math.sin((faceYaw - facing.y) / 2)) < TURN_DONE / 2) {
        faceYaw = null;
        resetSpring(turning, facing.y);
      }
    }
    mascot.setLocomotion(rideSpeed > 0 || currentSpeed <= 0.3 ? 0 : currentSpeed / EXPLORE.WALK_SPEED);
    return moved;
  }

  function teleport(x, z) {
    position.set(x, island.groundHeight(x, z), z);
    velocity.set(0, 0, 0);
  }

  function faceCamera() {
    if (turning.value !== mascot.object.rotation.y) resetSpring(turning, mascot.object.rotation.y);
    faceYaw = Math.atan2(camera.position.x - position.x, camera.position.z - position.z);
  }

  /** Đặt tốc độ cưỡi (m/s); 0 = đi bộ bình thường. @param {number} speed */
  function setRideSpeed(speed) {
    rideSpeed = speed;
  }

  /** Nhân tốc độ đi / chạy / cưỡi (1 = bình thường). @param {number} k */
  function setSpeedScale(k) {
    speedScale = k;
  }

  return {
    update, teleport, faceCamera, setRideSpeed, setSpeedScale,
    speed: () => Math.hypot(velocity.x, velocity.z),
    /** Đang cưỡi ván trượt / mây (đứng yên trên đó, không bước chân). */
    riding: () => rideSpeed > 0,
  };
}
