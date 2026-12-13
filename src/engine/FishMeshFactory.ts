import { createLoftedBodyGeometry, getProfileForSpecies } from './fish/FishGeometry';
import { caudalFin, medianFin, pectoralFin } from './fish/FinGeometry';
import { FishFace } from './fish/FishFace';
import { PufferBody } from './fish/PufferBody';
import { FishTextures } from './fish/FishTextures';
import * as THREE from 'three';
import { cmToFishScale } from '../data/fishSpecies';
import { FishSpecies } from '../types/aquarium';
import { ProceduralTextures } from './ProceduralTextures';

export interface BuiltFishRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  puffer?: PufferBody;
  flexible: { geometry: THREE.BufferGeometry; rest: Float32Array }[];
  spineLength: number;
  turnDiameter: number;
  spineAmplitude: number;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  hitMesh: THREE.Mesh;
}

export class FishMeshFactory {
  private readonly textures = new FishTextures();

  public createFish(species: FishSpecies, uid: string, sizeCm?: number): BuiltFishRig {
    const root = new THREE.Group();
    root.name = `Fish_${species.id}_${uid}`;
    root.userData = { fishUid: uid, speciesId: species.id };

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const profile = getProfileForSpecies(species);
    const bodyGeo = createLoftedBodyGeometry(profile, species.bodyShape === 'eel' ? 48 : 36);
    const flexible: BuiltFishRig['flexible'] = [];
    const flex = (geometry: THREE.BufferGeometry) => {
      if (species.bodyShape !== 'puffer') {
        flexible.push({ geometry, rest: new Float32Array(geometry.attributes.position.array) });
      }
    };
    flex(bodyGeo);
    const skinTex = this.textures.getOrCreateSkinTexture(species);
    const pbr = ProceduralTextures.get();

    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: skinTex,
      bumpMap: pbr.fishScaleBump,
      bumpScale: species.bodyShape === 'puffer' ? 0.001 : 0.005,
      emissive: 0xffffff,
      emissiveMap: skinTex,
      emissiveIntensity: species.pattern === 'neon' ? 0.34 : 0.14,
      roughness: 0.43,
      metalness: 0.035,
      clearcoat: 0.32,
      clearcoatRoughness: 0.31,
      iridescence: species.pattern === 'neon' || species.pattern === 'betta-veil' || species.pattern === 'discus' ? 0.55 : 0.26,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.2,
    });

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.userData = { fishUid: uid, speciesId: species.id };
    bodyGroup.add(bodyMesh);

    const finMaterial = (tail: boolean) => {
      const map = this.textures.getOrCreateFinTexture(species, tail);
      return new THREE.MeshStandardMaterial({
        map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.2,
        transparent: true, opacity: species.pattern === 'neon' ? 0.66 : 0.955,
        roughness: 0.52, side: THREE.DoubleSide, depthWrite: false,
      });
    };
    const finMat = finMaterial(false);
    const tailPivot = new THREE.Group();
    tailPivot.position.z = -profile.length * 0.493;
    bodyGroup.add(tailPivot);
    const tailMesh = new THREE.Mesh(caudalFin(species), finMaterial(true));
    tailPivot.add(tailMesh);
    if (species.bodyShape === 'fantail') {
      const other = tailMesh.clone();
      other.scale.x = -1;
      tailPivot.add(other);
    }

    const tailBounds = tailMesh.geometry.boundingBox!;
    const lateral = species.bodyShape === 'eel' ? 0.24 : species.bodyShape === 'shark' ? 0.1 : 0.056;
    const tailReach = Math.hypot(tailBounds.min.z, Math.max(tailBounds.max.y, -tailBounds.min.y));
    const turnDiameter = Math.hypot(profile.length, lateral) + tailReach + profile.maxHalfWidth;

    const sail = (geometry: THREE.BufferGeometry) => {
      bodyGroup.add(new THREE.Mesh(geometry, finMat));
      flex(geometry);
    };
    sail(medianFin(species, profile, true));
    sail(medianFin(species, profile, false));
    if (species.bodyShape === 'piranha' || species.bodyShape === 'shark') {
      sail(medianFin(species, profile, true, [0.733, 0.858, 0.065, 0.056, 0.4]));
    }
    if (species.pattern === 'firefish') {
      sail(medianFin(species, profile, true, [0.52, 0.91, 0.076, 0.042, 0.5]));
    }
    if (species.bodyShape === 'angelfish' || species.bodyShape === 'betta') {
      const streamer = medianFin(species, profile, false,
        [0.28, 0.342, species.bodyShape === 'angelfish' ? 0.455 : 0.18, 0.12, 0.48]);
      for (const side of [-1, 1]) {
        const strand = new THREE.Mesh(streamer, finMat);
        strand.rotation.z = side * 0.094;
        bodyGroup.add(strand);
      }
    }

    const pecGeo = pectoralFin(species);
    const sideFin = (side: number) => {
      const fin = new THREE.Mesh(pecGeo, finMat);
      const t = species.bodyShape === 'eel' ? 0.172 : 0.325;
      const x = profile.maxHalfWidth * profile.widthScale(t) * 0.94;
      fin.position.set(side * x, THREE.MathUtils.lerp(profile.ventralY(t), profile.dorsalY(t), 0.41),
        (0.5 - t) * profile.length);
      fin.rotation.y = -side * 0.57;
      fin.scale.x = side;
      if (species.bodyShape === 'eel') fin.scale.multiplyScalar(0.53);
      bodyGroup.add(fin);
      return fin;
    };
    const leftFin = sideFin(1);
    const rightFin = sideFin(-1);
    const face = new FishFace(bodyGroup, species, profile);
    const puffer = species.bodyShape === 'puffer'
      ? new PufferBody(bodyGroup, bodyGeo, face, [leftFin, rightFin], species.pattern === 'porcupine')
      : undefined;

    // Corydoras whiskers (barbels) at snout for benthic realism
    if (species.bodyShape === 'corydoras') {
      const barbelMat = new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.8 });
      const barbelGeo = new THREE.CylinderGeometry(0.004, 0.008, 0.11, 5);
      for (const side of [-1, 1]) {
        const b = new THREE.Mesh(barbelGeo, barbelMat);
        b.position.set(side * 0.032, -0.045, profile.length * 0.475);
        b.rotation.set(0.55, 0, side * 0.45);
        bodyGroup.add(b);
      }
    }

    // Ventral sucker mouth disc on Pleco/Vatoz & Blenny (visible when clinging to front glass!)
    if (species.bodyShape === 'pleco') {
      const suckerMat = new THREE.MeshStandardMaterial({
        color: 0xd6bfa6,
        roughness: 0.65,
      });
      const sucker = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.014, 14), suckerMat);
      sucker.position.set(0, -0.04, profile.length * 0.34);
      bodyGroup.add(sucker);

      // Wider flat fan pectoral fins for resting on glass/rocks
      leftFin.scale.set(1.5, 1.35, 1.35);
      rightFin.scale.set(-1.5, 1.35, 1.35);
    }

    // Invisible generous hit-sphere for easy clicking on moving fish
    const hitGeo = new THREE.SphereGeometry(Math.max(profile.length * 0.62, 0.36), 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData = { fishUid: uid, speciesId: species.id };
    root.add(hitMesh);

    if (species.bodyShape === 'shark') {
      leftFin.rotation.z = -0.32;
      rightFin.rotation.z = 0.32;
    }

    // Biological size in cm -> consistent proportional 3D scale
    const effectiveCm =
      sizeCm ?? (species.minSizeCm + species.maxSizeCm) * 0.5;
    root.scale.setScalar(cmToFishScale(effectiveCm));

    return {
      root,
      bodyGroup,
      bodyMesh,
      flexible,
      puffer,
      spineLength: profile.length,
      turnDiameter,
      spineAmplitude: lateral,
      tailPivot,
      leftFin,
      rightFin,
      hitMesh,
    };
  }

  public dispose(): void {
    this.textures.dispose();
  }
}
