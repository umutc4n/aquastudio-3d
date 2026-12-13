import { disposeMeshes } from './disposeMeshes';
import * as THREE from 'three';
import { FISH_SPECIES } from '../data/fishSpecies';
import { FishMeshFactory } from './FishMeshFactory';

const cachedThumbnails = new Map<string, string>();

/**
 * Renders crisp studio side-profile 3D portraits of all fish species
 * using our exact FishMeshFactory so users preview each fish before adding it.
 */
export function generateFishThumbnails(): Record<string, string> {
  if (cachedThumbnails.size === FISH_SPECIES.length) {
    return Object.fromEntries(cachedThumbnails);
  }

  const width = 320;
  const height = 192;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);

  const hemi = new THREE.HemisphereLight(0xeef8ff, 0xaec4df, 1.52);
  const key = new THREE.DirectionalLight(0xfff3da, 2.1);
  key.position.set(2.4, 2.2, 2.8);
  const rim = new THREE.DirectionalLight(0xa2edff, 2.45);
  rim.position.set(-2.0, 1.0, -2.2);
  scene.add(hemi, key, rim);

  const factory = new FishMeshFactory();
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();

  for (const species of FISH_SPECIES) {
    const rig = factory.createFish(species, `thumb-${species.id}`);
    // Normalize scale to 1.0 so small species like Neon Tetra fill the portrait cleanly
    rig.root.scale.setScalar(1);
    // Slight 3/4 side-profile facing right (+X on screen -> fish nose +Z rotated by +PI/2 around Y)
    rig.root.rotation.set(0.06, Math.PI * 0.44, 0);
    rig.tailPivot.rotation.y = 0.16;
    rig.puffer?.pose(0.82);

    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);

    box.setFromObject(rig.bodyGroup, true);
    box.getCenter(center);
    box.getSize(size);

    const maxDim = Math.max(size.x / camera.aspect, size.y, 0.36);
    const dist = maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) * 1.14;

    camera.position.set(center.x, center.y + 0.03, center.z + dist);
    camera.lookAt(center);

    renderer.render(scene, camera);
    cachedThumbnails.set(species.id, renderer.domElement.toDataURL('image/png'));

    scene.remove(rig.root);
    disposeMeshes(rig.root);
  }

  factory.dispose();
  renderer.dispose();
  return Object.fromEntries(cachedThumbnails);
}
