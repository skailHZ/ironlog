// 3D-анатомия: модель Z-Anatomy/BodyParts3D (CC BY-SA), подсветка рабочих мышц и анимации упражнений.
// Модуль грузится лениво — только когда открыт лист упражнения.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BASE = import.meta.env.BASE_URL;

// Группы мышц приложения → объекты модели (по названию)
export const MAP = {
  pec: /pectoralis major/i, lat: /latissimus/i, deltA: /clavicular part of deltoid|acromial part of deltoid/i, deltP: /scapular spinal part of deltoid|teres minor|infraspinatus/i,
  biceps: /biceps brachii/i, brachialis: /^brachialis/i, triceps: /triceps brachii|anconeus/i, brachiorad: /brachioradialis/i,
  pronT: /pronator/i, supin: /^supinator/i,
  flexors: /flexor carpi|flexor digitorum|palmaris longus|flexor pollicis longus/i,
  extensors: /extensor carpi|extensor digitorum|extensor digiti minimi|extensor indicis/i,
  fingers: /lumbrical|interossei|flexor digitorum|opponens|digiti minimi of hand/i,
  thumb: /pollicis/i, traps: /trapezius/i, core: /rectus abdominis|abdominal oblique/i, abs: /rectus abdominis/i, obliques: /abdominal oblique/i,
  rotcuff: /infraspinatus|teres minor/i, calves: /gastrocnemius|soleus/i,
};

// Анимации: клип из glb, мышцы, кривая активности по времени (сек → 0..1), реквизит
const otvAct = (t) => (t < 0.54 ? 0.3 + 0.7 * (t / 0.54) : t < 0.875 ? 1 : Math.max(0.3, 1 - 0.7 * ((t - 0.875) / 0.75)));
const OTV_HOT = ['Brachioradialis muscle.r', 'Extensor carpi radialis longus.r', 'Extensor carpi radialis brevis.r', 'Flexor carpi radialis.r', 'Abductor pollicis longus.r', 'Extensor pollicis brevis.r'];
export const ANIMS = {
  otv: { clip: 'otv', hot: OTV_HOT, act: otvAct, props: 'strap', note: 'Кисть поднимается к большому пальцу (лучевое отведение). Ремень — на костяшках.' },
  luch: { clip: 'otv', hot: OTV_HOT, act: otvAct, props: null, note: 'То же движение, что в отведении: кисть идёт к большому пальцу.' },
};
// русские названия для подписи
const RU = {
  'Brachioradialis muscle.r': 'плечелучевая', 'Extensor carpi radialis longus.r': 'длинный лучевой разгибатель кисти', 'Extensor carpi radialis brevis.r': 'короткий лучевой разгибатель кисти',
  'Flexor carpi radialis.r': 'лучевой сгибатель кисти', 'Abductor pollicis longus.r': 'длинная отводящая большого пальца', 'Extensor pollicis brevis.r': 'короткий разгибатель большого пальца',
};
export const ruName = (n) => RU[n];

let cache = null;
function loadModel() {
  if (!cache) {
    // декодер — своя копия в public/draco (пути по умолчанию ломаются в Vite)
    const draco = new DRACOLoader().setDecoderPath({ js: BASE + 'draco/draco_wasm_wrapper.js', wasm: BASE + 'draco/draco_decoder.wasm' });
    const loader = new GLTFLoader().setDRACOLoader(draco);
    cache = loader.loadAsync(BASE + 'anatomy/arm.glb');
  }
  return cache;
}

// GLTFLoader меняет имена узлов: пробелы → «_», точки и скобки убирает. Приводим к общему виду.
const norm = (n) => String(n).replace(/[\s_]+/g, ' ').replace(/[\[\]\.:\/()]/g, '').trim().toLowerCase();
const C_DIM = new THREE.Color(0x5b3e3a), C_SEC = new THREE.Color(0xc2564a), C_HOT = new THREE.Color(0xff2a1a), C_BONE = new THREE.Color(0xdcd5c6);

// Показать модель в контейнере. opts: { exId, prim:[], sec:[] }. Возвращает функцию остановки.
export async function mount(box, opts) {
  const gltf = await loadModel();
  if (!box.isConnected) return () => {};
  const anim = ANIMS[opts.exId] || null;
  // своя копия сцены со скелетом
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const root = clone(gltf.scene);

  const W = box.clientWidth, H = box.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x302a28, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2, 1.5); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6); fill.position.set(1, 0.5, -1); scene.add(fill);
  scene.add(root);

  // материалы: у каждой мышцы свой — для подсветки и «утолщения»
  const hotSet = new Set((anim ? anim.hot : []).map(norm));
  const match = (name, keys) => keys.some((k) => MAP[k] && MAP[k].test(name.replace(/^\(|\)/g, '')));
  const hot = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (/skeleton/i.test(o.name)) { o.material = new THREE.MeshStandardMaterial({ color: C_BONE, roughness: 0.7 }); return; }
    const nm = norm(o.name);
    const isHot = anim ? hotSet.has(nm) : match(nm, opts.prim || []);
    const isSec = !isHot && !anim && match(nm, opts.sec || []);
    const m = new THREE.MeshStandardMaterial({ color: isHot ? C_HOT : isSec ? C_SEC : C_DIM, roughness: 0.55 });
    if (isHot) {
      m.emissive = new THREE.Color(0x550500);
      m.userData.u = { uThick: { value: 0 } };
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uThick = m.userData.u.uThick;
        sh.vertexShader = 'uniform float uThick;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += objectNormal * uThick;');
      };
      hot.push(m);
    }
    o.material = m;
  });

  // анимация
  let mixer = null, action = null;
  if (anim) {
    const clip = gltf.animations.find((a) => a.name === anim.clip);
    if (clip) { mixer = new THREE.AnimationMixer(root); action = mixer.clipAction(clip); action.play(); action.timeScale = 0.6; }
  }
  // реквизит: ремень на костяшках и груз
  const bone = (n) => { let b = null; root.traverse((o) => { if (o.isBone && o.name === n) b = o; }); return b; };
  let props = null;
  if (anim && anim.props === 'strap') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.8, roughness: 0.35 });
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 24), mat);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6), mat);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 28), metal);
    scene.add(loop, rope, plate);
    props = { loop, rope, plate, k: ['f2_1', 'f3_1', 'f4_1', 'f5_1'].map(bone).filter(Boolean) };
  }

  // камера
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.01, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  root.updateMatrixWorld(true);
  if (mixer) mixer.update(0);
  root.updateMatrixWorld(true);
  const box3 = new THREE.Box3();
  if (anim) { for (const n of ['ulna', 'hand', 'radius']) { const b = bone(n); if (b) box3.expandByPoint(b.getWorldPosition(new THREE.Vector3())); } box3.expandByScalar(0.06); }
  else box3.setFromObject(root);
  const c = box3.getCenter(new THREE.Vector3()), size = box3.getSize(new THREE.Vector3()).length();
  controls.target.copy(c);
  const dir = anim ? new THREE.Vector3(-0.7, 1.1, 0.55) : new THREE.Vector3(-0.35, 0.1, 1);
  camera.position.copy(c).add(dir.normalize().multiplyScalar(size * (anim ? 1.9 : 1.25)));
  controls.minDistance = size * 0.3; controls.maxDistance = size * 4;

  const clock = new THREE.Clock();
  let raf = 0, paused = false, stopped = false;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const tick = () => {
    if (stopped) return;
    if (!renderer.domElement.isConnected) return stop();
    raf = requestAnimationFrame(tick);
    const dt = clock.getDelta();
    if (mixer && !paused) mixer.update(dt);
    if (anim && action) {
      const a = anim.act(action.time);
      for (const m of hot) { m.color.copy(C_DIM).lerp(C_HOT, a); m.emissive.setRGB(0.55 * a, 0.04 * a, 0); m.userData.u.uThick.value = 0.0035 * a; }
    }
    if (props && props.k.length) {
      root.updateMatrixWorld(true);
      v.set(0, 0, 0); for (const b of props.k) v.add(b.getWorldPosition(v2)); v.multiplyScalar(1 / props.k.length);
      props.k[0].getWorldPosition(v2); const k2 = props.k[props.k.length - 1].getWorldPosition(new THREE.Vector3());
      props.loop.position.copy(v); props.loop.lookAt(v.clone().add(k2.sub(v2)));
      const top = v.y - 0.03, low = top - 0.26;
      props.rope.position.set(v.x, (top + low) / 2, v.z); props.rope.scale.set(1, top - low, 1);
      props.plate.position.set(v.x, low - 0.017, v.z);
    }
    controls.update();
    renderer.render(scene, camera);
  };
  tick();
  function stop() {
    if (stopped) return; stopped = true;
    cancelAnimationFrame(raf); controls.dispose();
    root.traverse((o) => { if (o.isMesh) o.material.dispose(); });
    if (props) for (const p of [props.loop, props.rope, props.plate]) { p.geometry.dispose(); p.material.dispose(); }
    renderer.dispose(); renderer.domElement.remove();
  }
  let nHot = 0, nSec = 0; root.traverse((o) => { if (o.isMesh && o.material.color) { if (o.material.color.r > 0.9) nHot++; else if (o.material.color.equals(C_SEC)) nSec++; } });
  return {
    info: { hot: hot.length, nHot, nSec },
    stop,
    toggle: () => { paused = !paused; return paused; },
    speed: (s) => { if (action) action.timeScale = s; },
  };
}
