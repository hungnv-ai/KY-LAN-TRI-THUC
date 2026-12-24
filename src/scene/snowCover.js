import * as THREE from 'three';

/**
 * Tuyết phủ dịp Noel: mặt nào ngửa lên trời (cỏ, tán cây, mái nhà, tảng đá) thì trắng dần, còn vài mảng
 * cỏ xanh lộ ra. Chỉ thêm vài dòng vào shader của vật liệu có sẵn → không tốn thêm lần vẽ nào.
 */

const SNOW_COLOR = new THREE.Color('#EDF4FC');
const SNOW_CACHE_KEY = 'snow-cover';

function addSnow(shader) {
  shader.uniforms.uSnowColor = { value: SNOW_COLOR };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSnowPos;').replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    vec4 snowPos = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      snowPos = instanceMatrix * snowPos;
    #endif
    vSnowPos = (modelMatrix * snowPos).xz;`,
  );
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSnowPos;\nuniform vec3 uSnowColor;').replace(
    '#include <normal_fragment_maps>',
    `#include <normal_fragment_maps>
    {
      float facingUp = inverseTransformDirection(normal, viewMatrix).y;
      vec2 s = vSnowPos;
      float patches = sin(s.x * 0.42 + 1.7 * sin(s.y * 0.23)) * sin(s.y * 0.37 + 1.3 * sin(s.x * 0.19)) + 0.35 * sin(s.x * 1.7 + s.y * 1.1) * sin(s.y * 1.9 - s.x * 0.6);
      float snow = smoothstep(0.32, 0.6, facingUp) * (0.3 + 0.7 * smoothstep(-0.75, -0.35, patches));
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, snow * 0.94);
    }`,
  );
}

/**
 * Phủ tuyết lên cỏ và mọi cây cối, điểm nhấn trong nhóm "nature".
 *
 * @param {THREE.Scene} scene
 * @returns {() => void} hàm làm tan tuyết (trả vật liệu về như cũ)
 */
export function coverWithSnow(scene) {
  const materials = new Set();
  for (const root of [scene.getObjectByName('grass'), scene.getObjectByName('nature')]) {
    root?.traverse((o) => {
      if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent) materials.add(o.material);
    });
  }
  for (const m of materials) {
    m.onBeforeCompile = addSnow;
    m.customProgramCacheKey = () => SNOW_CACHE_KEY;
    m.needsUpdate = true;
  }
  return () => {
    for (const m of materials) {
      delete m.onBeforeCompile; // trở về hàm mặc định của THREE.Material
      delete m.customProgramCacheKey;
      m.needsUpdate = true;
    }
  };
}
