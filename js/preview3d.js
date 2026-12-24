import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let scene, camera, renderer, controls, material, geometry;
let pmremGenerator, envTexture;

function initThree(container) {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 100);
  camera.position.set(2.4, 1.8, 3.2);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', resize);
  resize();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.5;
  controls.maxDistance = 8;
  controls.target.set(0, 0, 0);

  pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  envTexture = pmremGenerator.fromScene(envScene).texture;
  envTexture.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = envTexture;

  geometry = new THREE.SphereGeometry(1, 64, 64);
  material = new THREE.MeshStandardMaterial({
    color: 0x888888,
    roughness: 1,
    metalness: 0,
    aoMapIntensity: 1,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShadowMaterial({ opacity: 0.25 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.05;
  ground.receiveShadow = true;
  scene.add(ground);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 0.6);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.2);
  dir.position.set(2, 3, 2);
  dir.castShadow = true;
  scene.add(dir);

  animate();

  return { mesh, resize };
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

export function attach3D(container) {
  const { mesh, resize } = initThree(container);
  return {
    scene,
    setGeometry,
    setMaterialTexture,
    setAlbedo,
    updatePlaneUV: () => updatePlaneUVImpl(),
    dispose: () => {
      window.removeEventListener('resize', resize);
      renderer.dispose();
      pmremGenerator.dispose();
      if (envTexture) envTexture.dispose();
      geometry.dispose();
      material.dispose();
      container.innerHTML = '';
      scene = null;
    }
  };
}

export function setGeometry(type) {
  let newGeo;
  if (type === 'sphere') {
    newGeo = new THREE.SphereGeometry(1, 64, 64);
  } else if (type === 'box') {
    newGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
  } else {
    newGeo = new THREE.PlaneGeometry(2.2, 2.2);
  }
  geometry.dispose();
  geometry = newGeo;
  const mesh = scene.children.find(c => c.isMesh && c.geometry.type !== 'PlaneGeometry' || (c.isMesh && c.geometry.type === 'PlaneGeometry' && c !== geometry));
  // find the main mesh
  const mainMesh = scene.children.find(c => c.isMesh && !c.material?.opacity);
  if (mainMesh) {
    mainMesh.geometry = geometry;
    mainMesh.position.set(0, 0, 0);
  }
}

export function setMaterialTexture(texture, preset) {
  material.needsUpdate = true;

  if (preset === 'orm') {
    material.aoMap = texture.clone();
    material.roughnessMap = texture.clone();
    material.metalnessMap = texture.clone();
    material.aoMapIntensity = 1;
    material.color.setHex(0x888888);
  } else if (preset === 'unity') {
    const swizzled = new THREE.CanvasTexture(swizzleCanvas(texture.image));
    swizzled.colorSpace = THREE.NoColorSpace;
    material.aoMap = swizzled.clone();
    material.roughnessMap = swizzled.clone();
    material.metalnessMap = texture.clone();
    material.aoMapIntensity = 1;
    material.color.setHex(0x888888);
  } else {
    material.aoMap = null;
    material.roughnessMap = null;
    material.metalnessMap = null;
  }

  material.needsUpdate = true;
}

function swizzleCanvas(srcCanvas) {
  const dst = document.createElement('canvas');
  dst.width = srcCanvas.width;
  dst.height = srcCanvas.height;
  const out = dst.getContext('2d').getImageData(0, 0, dst.width, dst.height);
  const src = srcCanvas.getContext('2d').getImageData(0, 0, dst.width, dst.height);

  for (let i = 0; i < src.data.length; i += 4) {
    const r = src.data[i];
    const g = src.data[i + 1];
    const b = src.data[i + 2];
    const a = src.data[i + 3];

    const roughness = 255 - a;

    out.data[i] = r;
    out.data[i + 1] = roughness;
    out.data[i + 2] = g;
    out.data[i + 3] = 255;
  }

  dst.getContext('2d').putImageData(out, 0, 0);
  return dst;
}

export function setAlbedo(hexColor, albedoBitmap) {
  material.color.set(hexColor);
  if (albedoBitmap) {
    const tex = new THREE.CanvasTexture(albedoBitmap);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    material.map = tex;
    material.needsUpdate = true;
  } else {
    material.map = null;
    material.needsUpdate = true;
  }
}

function updatePlaneUVImpl() {
  const mainMesh = scene ? scene.children.find(c => c.isMesh && !c.material?.opacity) : null;
  if (!mainMesh) return;
  const map = mainMesh.material.map;
  if (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, 1);
    map.needsUpdate = true;
  }
}

export function setBackground(night) {
  if (!renderer) return;
  const parent = renderer.domElement.parentElement;
  parent.classList.toggle('night', night);
  renderer.domElement.classList.toggle('night', night);
  if (night) {
    renderer.domElement.style.background = '#0B1120';
  } else {
    renderer.domElement.style.background = '';
  }
}
