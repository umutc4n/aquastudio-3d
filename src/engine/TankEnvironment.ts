import * as THREE from 'three';
import { LightingPreset, WaterType } from '../types/aquarium';
import { getSandHeight, LIGHTING_PRESETS, TANK_DIMENSIONS } from './constants';
import { ProceduralTextures } from './ProceduralTextures';

export class TankEnvironment {
  public readonly group = new THREE.Group();
  public sandMesh!: THREE.Mesh;

  private readonly scene: THREE.Scene;
  private waterSurfaceMesh!: THREE.Mesh;
  private waterBasePositions!: Float32Array;
  private causticMesh!: THREE.Mesh;
  private causticMesh2!: THREE.Mesh;
  private causticTexture!: THREE.CanvasTexture;
  private causticTexture2!: THREE.CanvasTexture;
  private backGlassMaterial!: THREE.MeshBasicMaterial;
  private backGlassTexture!: THREE.CanvasTexture;
  private ledStripMaterial!: THREE.MeshBasicMaterial;
  private godRayMaterials: THREE.MeshBasicMaterial[] = [];

  // Internal equipment & water renewal animation state
  private filterLedMat!: THREE.MeshBasicMaterial;
  private heaterCoilMat!: THREE.MeshStandardMaterial;
  private algaeMat!: THREE.MeshBasicMaterial;
  private algaeTexture!: THREE.CanvasTexture;
  private scraperGroup!: THREE.Group;
  private filterGroup!: THREE.Group;
  private heaterGroup!: THREE.Group;
  private siphonGroup!: THREE.Group;
  private currentWaterLevel: number = TANK_DIMENSIONS.waterLevel;
  private baseFogHex = 0x102530;
  private baseFogDensity = 0.022;
  private waterQuality = 100; // 0..100
  private algaePct = 0; // 0..100
  private currentPreset: LightingPreset = 'day';
  private waterType: WaterType = 'saltwater';
  private filterRunning = true;
  private heaterActive = true;

  private ambientLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.PointLight;
  private rimLight!: THREE.PointLight;

  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'TankEnvironment';
    this.buildLights();
    this.buildAllTankMeshes();
    this.scene.add(this.group);
    this.applyLighting('day');
  }

  private buildAllTankMeshes(): void {
    this.godRayMaterials = [];
    this.currentWaterLevel = TANK_DIMENSIONS.waterLevel;
    this.buildCabinetAndFrame();
    this.buildSubstrate();
    this.buildCausticsOverlay();
    this.buildWaterSurface();
    this.buildGlassWalls();
    this.buildOverheadLightBar();
    this.buildInternalEquipment();
    this.buildGlassAlgaeAndScraper();
    this.buildSiphonHose();
    this.buildGodRays();
    this.setFilterRunning(this.filterRunning);
    this.setHeaterActive(this.heaterActive);
    this.setAlgaeLevel(this.algaePct);
    this.updateShadowBounds();
  }

  private updateShadowBounds(): void {
    const halfW = TANK_DIMENSIONS.width * 0.5 + 2.2;
    const halfD = TANK_DIMENSIONS.depth * 0.5 + 2.5;
    this.keyLight.position.set(1.8, TANK_DIMENSIONS.height + 4.8, 3.2);
    this.keyLight.shadow.camera.left = -halfW;
    this.keyLight.shadow.camera.right = halfW;
    this.keyLight.shadow.camera.top = halfD;
    this.keyLight.shadow.camera.bottom = -halfD;
    this.keyLight.shadow.camera.updateProjectionMatrix();
  }

  /**
   * Rebuilds the entire 3D aquarium structure cleanly when dimensions or water type change.
   */
  public rebuildTank(waterType?: WaterType): void {
    if (waterType) {
      this.waterType = waterType;
    }

    // Dispose existing meshes inside group
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    this.causticTexture?.dispose();
    this.causticTexture2?.dispose();
    this.backGlassTexture?.dispose();
    this.algaeTexture?.dispose();

    this.buildAllTankMeshes();
    this.applyLighting(this.currentPreset);
  }

  private buildLights(): void {
    this.ambientLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.85);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xf8fafc, 2.5);
    this.keyLight.position.set(1.8, 9.5, 3.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -7;
    this.keyLight.shadow.camera.right = 7;
    this.keyLight.shadow.camera.top = 5;
    this.keyLight.shadow.camera.bottom = -5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 4;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.PointLight(0x38bdf8, 0.9, 16, 1.4);
    this.fillLight.position.set(-3.8, 3.4, 2.6);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.PointLight(0x22d3ee, 0.7, 15, 1.5);
    this.rimLight.position.set(4.0, 3.8, -1.6);
    this.scene.add(this.rimLight);
  }

  private buildCabinetAndFrame(): void {
    const { width, height, depth } = TANK_DIMENSIONS;

    // Sleek matte obsidian-wood stand underneath
    const standGeo = new THREE.BoxGeometry(width + 0.24, 1.15, depth + 0.22);
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x16181a,
      roughness: 0.72,
      metalness: 0.12,
    });
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.set(0, -0.6, 0);
    stand.receiveShadow = true;
    this.group.add(stand);

    // Subtle thin black foam leveling mat under rimless glass
    const baseRimGeo = new THREE.BoxGeometry(width + 0.06, 0.045, depth + 0.06);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e10,
      roughness: 0.9,
      metalness: 0.05,
    });
    const baseRim = new THREE.Mesh(baseRimGeo, matMat);
    baseRim.position.set(0, -0.015, 0);
    this.group.add(baseRim);

    // Optical low-iron glass polished corner seams (subtle translucent emerald-glass edge)
    const edgeMat = new THREE.MeshPhysicalMaterial({
      color: 0xa7c4bc,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.05,
    });
    const cornerGeo = new THREE.BoxGeometry(0.032, height, 0.032);
    const cornerPositions = [
      [-width / 2, height / 2, -depth / 2],
      [width / 2, height / 2, -depth / 2],
      [-width / 2, height / 2, depth / 2],
      [width / 2, height / 2, depth / 2],
    ];
    for (const [cx, cy, cz] of cornerPositions) {
      const post = new THREE.Mesh(cornerGeo, edgeMat);
      post.position.set(cx, cy, cz);
      this.group.add(post);
    }

    // Polished rimless glass top edge thickness
    const topFrontBackGeo = new THREE.BoxGeometry(width, 0.025, 0.032);
    const topLeftRightGeo = new THREE.BoxGeometry(0.032, 0.025, depth);
    const topBack = new THREE.Mesh(topFrontBackGeo, edgeMat);
    topBack.position.set(0, height, -depth / 2);
    const topFront = new THREE.Mesh(topFrontBackGeo, edgeMat);
    topFront.position.set(0, height, depth / 2);
    const topLeft = new THREE.Mesh(topLeftRightGeo, edgeMat);
    topLeft.position.set(-width / 2, height, 0);
    const topRight = new THREE.Mesh(topLeftRightGeo, edgeMat);
    topRight.position.set(width / 2, height, 0);
    this.group.add(topBack, topFront, topLeft, topRight);
  }

  private buildSubstrate(): void {
    const { width, depth } = TANK_DIMENSIONS;
    const innerW = width - 0.08;
    const innerD = depth - 0.08;
    const pbr = ProceduralTextures.get();

    // SINGLE SOLID WATER-TIGHT 3D SAND VOLUME:
    // Top face vertices are sculpted to getSandHeight(x, z), while bottom face stays flat at y = 0.
    // This seals all 4 glass-facing sand cross-sections seamlessly with ZERO hollow gaps!
    const geo = new THREE.BoxGeometry(innerW, 1, innerD, 72, 1, 36);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0) {
        pos.setY(i, getSandHeight(x, z));
      } else {
        pos.setY(i, 0.005);
      }
    }
    geo.computeVertexNormals();

    const isMarine = this.waterType === 'saltwater';
    const topSandMat = new THREE.MeshStandardMaterial({
      map: pbr.sandDiffuse,
      color: isMarine ? 0xf5efe6 : 0xcfb997,
      bumpMap: pbr.sandBump,
      bumpScale: 0.032,
      roughness: 0.9,
      metalness: 0.02,
    });
    const sideSandMat = new THREE.MeshStandardMaterial({
      map: pbr.sandDiffuse,
      color: isMarine ? 0xd9cfc1 : 0xa89474,
      roughness: 0.95,
      metalness: 0.0,
    });

    // BoxGeometry material groups: 0:+x, 1:-x, 2:+y (top), 3:-y, 4:+z, 5:-z
    this.sandMesh = new THREE.Mesh(geo, [
      sideSandMat,
      sideSandMat,
      topSandMat,
      sideSandMat,
      sideSandMat,
      sideSandMat,
    ]);
    this.sandMesh.name = 'SandSubstrate';
    this.sandMesh.receiveShadow = true;
    this.group.add(this.sandMesh);

    // Scatter 110 natural river pebbles embedded cleanly into the sand surface
    const pebbleGeo = new THREE.IcosahedronGeometry(0.06, 2);
    const pebbleMat = new THREE.MeshStandardMaterial({
      map: pbr.stoneDiffuse,
      roughness: 0.84,
      metalness: 0.04,
    });
    const pebbleCount = 110;
    const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    pebbles.receiveShadow = true;
    pebbles.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x6e6a63, 0x8a7e6e, 0x565a5e, 0x9e917e, 0x52594e];
    let seed = 4201;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < pebbleCount; i++) {
      const px = (rand() - 0.5) * (innerW - 0.55);
      const pz = (rand() - 0.5) * (innerD - 0.55);
      const py = getSandHeight(px, pz);
      const sx = 0.5 + rand() * 1.3;
      const sy = 0.28 + rand() * 0.4;
      const sz = 0.5 + rand() * 1.2;
      // Half-buried into the sand so no pebble ever floats
      dummy.position.set(px, py - 0.005, pz);
      dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      pebbles.setMatrixAt(i, dummy.matrix);
      color.setHex(palette[Math.floor(rand() * palette.length)]);
      pebbles.setColorAt(i, color);
    }
    pebbles.instanceMatrix.needsUpdate = true;
    if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    this.group.add(pebbles);
  }

  private buildCausticsOverlay(): void {
    const { width, depth } = TANK_DIMENSIONS;
    const geo = new THREE.PlaneGeometry(width - 0.16, depth - 0.16, 48, 24);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getSandHeight(x, z) + 0.015);
    }

    const baseVoronoi = ProceduralTextures.get().causticMap;
    this.causticTexture = baseVoronoi.clone();
    this.causticTexture.needsUpdate = true;
    this.causticTexture2 = baseVoronoi.clone();
    this.causticTexture2.repeat.set(2.4, 1.3);
    this.causticTexture2.needsUpdate = true;

    const mat1 = new THREE.MeshBasicMaterial({
      map: this.causticTexture,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mat2 = new THREE.MeshBasicMaterial({
      map: this.causticTexture2,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.causticMesh = new THREE.Mesh(geo, mat1);
    this.causticMesh2 = new THREE.Mesh(geo, mat2);
    this.causticMesh2.position.y = 0.004;
    this.group.add(this.causticMesh, this.causticMesh2);
  }

  private buildWaterSurface(): void {
    const { width, depth, waterLevel } = TANK_DIMENSIONS;
    const geo = new THREE.PlaneGeometry(width - 0.12, depth - 0.12, 48, 22);
    geo.rotateX(-Math.PI / 2);

    this.waterBasePositions = new Float32Array(
      (geo.attributes.position as THREE.BufferAttribute).array
    );

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.waterSurfaceMesh = new THREE.Mesh(geo, mat);
    this.waterSurfaceMesh.position.set(0, waterLevel, 0);
    this.group.add(this.waterSurfaceMesh);
  }

  private createBackGlassTexture(topColor: string, bottomColor: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.55, bottomColor);
    grad.addColorStop(1, '#020b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle soft light glow near top center
    const rad = ctx.createRadialGradient(256, 20, 10, 256, 40, 230);
    rad.addColorStop(0, 'rgba(125, 211, 252, 0.28)');
    rad.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildGlassWalls(): void {
    const { width, height, depth } = TANK_DIMENSIONS;

    // Back painted/frosted deep-water backdrop
    this.backGlassTexture = this.createBackGlassTexture('#0b4f78', '#041d33');
    this.backGlassMaterial = new THREE.MeshBasicMaterial({
      map: this.backGlassTexture,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 0.04, height - 0.04),
      this.backGlassMaterial
    );
    backWall.position.set(0, height / 2, -depth / 2 + 0.01);
    this.group.add(backWall);

    // Side & front crystal-clear glass panes with subtle reflections
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.09,
      roughness: 0.05,
      metalness: 0.05,
      reflectivity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), glassMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-width / 2, height / 2, 0);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), glassMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(width / 2, height / 2, 0);

    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMat);
    frontWall.position.set(0, height / 2, depth / 2);

    this.group.add(leftWall, rightWall, frontWall);
  }

  private buildOverheadLightBar(): void {
    const { width, height } = TANK_DIMENSIONS;
    const halfW = width * 0.5;
    const barY = height + 0.48;
    const barWidth = width * 0.86;
    const barHalfW = barWidth * 0.5;

    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      roughness: 0.34,
      metalness: 0.82,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.25,
      metalness: 0.9,
    });
    const clampRubberMat = new THREE.MeshStandardMaterial({
      color: 0x111315,
      roughness: 0.88,
      metalness: 0.05,
    });

    // Main LED fixture body with cooling fins
    const bar = new THREE.Mesh(new THREE.BoxGeometry(barWidth, 0.11, 0.44), housingMat);
    bar.position.set(0, barY, 0);
    bar.castShadow = true;
    this.group.add(bar);

    // Glowing underside LED diffuser strip
    this.ledStripMaterial = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(barWidth - 0.18, 0.28),
      this.ledStripMaterial
    );
    strip.rotation.x = Math.PI / 2;
    strip.position.set(0, barY - 0.058, 0);
    this.group.add(strip);

    // Proper L-shaped brushed-aluminum mounting brackets physically clamped onto left & right glass rims
    for (const side of [-1, 1]) {
      const glassX = side * halfW;

      // Rubber clamp jaw gripping the top edge of the side glass wall
      const clampOuter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.34), clampRubberMat);
      clampOuter.position.set(glassX, height - 0.04, 0);
      this.group.add(clampOuter);

      // Thumbscrew on outside of glass clamp
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 10), chromeMat);
      screw.rotation.z = Math.PI / 2;
      screw.position.set(glassX + side * 0.075, height - 0.06, 0);
      this.group.add(screw);

      // Twin vertical riser rods rising directly from the glass rim clamp
      for (const zOff of [-0.1, 0.1]) {
        const riserHeight = barY - height + 0.04;
        const riser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, riserHeight, 10),
          chromeMat
        );
        riser.position.set(glassX, height + riserHeight * 0.5 - 0.02, zOff);
        this.group.add(riser);

        // Horizontal support arm connecting riser inward into the LED fixture endcap
        const armLen = Math.abs(halfW - barHalfW) + 0.06;
        const arm = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, armLen, 10),
          chromeMat
        );
        arm.rotation.z = Math.PI / 2;
        arm.position.set(side * (barHalfW + armLen * 0.5 - 0.03), barY, zOff);
        this.group.add(arm);

        // Elbow joint connecting vertical riser & horizontal arm
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), chromeMat);
        elbow.position.set(glassX, barY, zOff);
        this.group.add(elbow);
      }
    }
  }

  /**
   * Builds realistic internal submersible aquarium equipment:
   * 1) Back-right internal powerhead filter motor with intake grille, suction cups, outflow nozzle & power cord
   * 2) Back-left submersible glass aquarium heater with glowing thermostat indicator
   */
  private buildInternalEquipment(): void {
    const { width, height, depth } = TANK_DIMENSIONS;
    const backZ = -depth * 0.5 + 0.24;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x181b1f,
      roughness: 0.45,
      metalness: 0.25,
    });
    const darkPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x0e1013,
      roughness: 0.65,
      metalness: 0.15,
    });

    // --- 1. Internal Submersible Filter Motor (Back-Right Corner) ---
    const filterGroup = new THREE.Group();
    this.filterGroup = filterGroup;
    filterGroup.name = 'InternalFilterMotor';
    const fx = width * 0.5 - 0.52;
    const fy = Math.max(1.5, height * 0.62);
    filterGroup.position.set(fx, fy, backZ);

    // Upper motor head
    const motorHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.36), bodyMat);
    motorHead.position.y = 0.56;
    motorHead.castShadow = true;
    filterGroup.add(motorHead);

    // Lower filter cartridge canister with horizontal intake louver slots
    const canister = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.08, 0.34), darkPlasticMat);
    canister.position.y = -0.26;
    canister.castShadow = true;
    filterGroup.add(canister);

    const slotMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
    for (let i = 0; i < 6; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.02), slotMat);
      slot.position.set(0, -0.58 + i * 0.11, 0.175);
      filterGroup.add(slot);
    }

    // Outflow directional jet nozzle pointing left-forward into the tank
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.36, 12), bodyMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.rotation.y = 0.18;
    nozzle.position.set(-0.36, 0.6, 0.06);
    filterGroup.add(nozzle);

    // Suction cups gripping back glass
    const cupGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.05, 14);
    cupGeo.rotateX(Math.PI / 2);
    for (const cy of [0.55, -0.45]) {
      const cup = new THREE.Mesh(cupGeo, darkPlasticMat);
      cup.position.set(0, cy, -0.2);
      filterGroup.add(cup);
    }

    // Subtle green power status LED on front of motor head
    this.filterLedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), this.filterLedMat);
    led.position.set(0.14, 0.72, 0.185);
    filterGroup.add(led);

    // Waterproof power cord routed neatly up and over the back glass rim
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 0.82, -0.05),
      new THREE.Vector3(0.16, 1.45, -0.14),
      new THREE.Vector3(0.22, height - fy + 0.08, -0.2),
      new THREE.Vector3(0.24, height - fy + 0.02, -0.34),
      new THREE.Vector3(0.24, -fy + 0.5, -0.36),
    ]);
    const cord = new THREE.Mesh(
      new THREE.TubeGeometry(cordCurve, 24, 0.018, 8, false),
      darkPlasticMat
    );
    filterGroup.add(cord);

    this.group.add(filterGroup);

    // --- 2. Submersible Glass Heater (Back-Left Corner) ---
    const heaterGroup = new THREE.Group();
    this.heaterGroup = heaterGroup;
    heaterGroup.position.set(-width * 0.5 + 0.55, Math.max(1.35, height * 0.5), backZ);

    const glassTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 1.35, 14),
      new THREE.MeshPhysicalMaterial({
        color: 0xd1d5db,
        transparent: true,
        opacity: 0.45,
        roughness: 0.08,
        metalness: 0.1,
      })
    );
    heaterGroup.add(glassTube);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 14), bodyMat);
    topCap.position.y = 0.72;
    heaterGroup.add(topCap);

    const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.065, 0.14, 14), bodyMat);
    bottomCap.position.y = -0.68;
    heaterGroup.add(bottomCap);

    // Internal warm ceramic heating element
    this.heaterCoilMat = new THREE.MeshStandardMaterial({
      color: 0x3f2e26,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.6,
    });
    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.92, 10),
      this.heaterCoilMat
    );
    coil.position.y = -0.1;
    heaterGroup.add(coil);

    this.group.add(heaterGroup);
  }

  /**
   * Builds subtle organic green algae film on the front glass + 3D magnetic algae scraper.
   */
  private buildGlassAlgaeAndScraper(): void {
    const { width, height, depth } = TANK_DIMENSIONS;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 256);

    // Organic mottled green algae spots denser near glass edges and bottom
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 256;
      const edgeWeight =
        Math.max(0, 1 - Math.min(x, 512 - x) / 140) + Math.max(0, (y - 120) / 150);
      if (Math.random() > 0.28 + edgeWeight * 0.6) continue;
      const r = 6 + Math.random() * 22;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(65, 110, 52, 0.55)');
      g.addColorStop(1, 'rgba(65, 110, 52, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.algaeTexture = new THREE.CanvasTexture(canvas);
    this.algaeTexture.colorSpace = THREE.SRGBColorSpace;
    this.algaeMat = new THREE.MeshBasicMaterial({
      map: this.algaeTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const algaePane = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 0.1, height - 0.15),
      this.algaeMat
    );
    algaePane.position.set(0, height * 0.5, depth * 0.5 - 0.025);
    this.group.add(algaePane);

    // 3D Magnetic Glass Algae Scraper (internal scrubbing pad + external handle gripping front glass)
    this.scraperGroup = new THREE.Group();
    this.scraperGroup.visible = false;
    const padMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.75 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.45, metalness: 0.3 });

    const innerPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.09), padMat);
    innerPad.position.set(0, 0, -0.06);
    const outerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.11), gripMat);
    outerHandle.position.set(0, 0, 0.07);
    const gripBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), padMat);
    gripBar.position.set(0, 0, 0.14);

    this.scraperGroup.add(innerPad, outerHandle, gripBar);
    this.scraperGroup.position.set(0, height * 0.5, depth * 0.5);
    this.group.add(this.scraperGroup);
  }

  public setHeaterActive(heating: boolean): void {
    this.heaterActive = heating;
    if (this.heaterCoilMat) {
      this.heaterCoilMat.emissiveIntensity = heating ? 0.65 : 0.04;
    }
  }

  public setAlgaeLevel(pct: number): void {
    this.algaePct = Math.max(0, Math.min(100, pct));
    if (this.algaeMat) {
      this.algaeMat.opacity = (this.algaePct / 100) * 0.72;
    }
  }

  public setScraperProgress(active: boolean, progress = 0): void {
    if (!this.scraperGroup) return;
    this.scraperGroup.visible = active;
    if (active) {
      const halfW = TANK_DIMENSIONS.width * 0.5 - 0.5;
      const x = THREE.MathUtils.lerp(-halfW, halfW, progress);
      const y = TANK_DIMENSIONS.height * 0.48 + Math.sin(progress * Math.PI * 5) * (TANK_DIMENSIONS.height * 0.28);
      this.scraperGroup.position.set(x, y, TANK_DIMENSIONS.depth * 0.5);
    }
  }

  /**
   * Translucent siphon vacuum tube shown during active water renewal ("Su Yenile").
   */
  private buildSiphonHose(): void {
    this.siphonGroup = new THREE.Group();
    this.siphonGroup.visible = false;

    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.52,
      roughness: 0.1,
      metalness: 0.05,
    });

    // Wide gravel-vacuum siphon cylinder
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 16, 1, true), acrylicMat);
    bell.position.set(1.2, 1.7, 0.4);
    this.siphonGroup.add(bell);

    // Flexible hose arching over the top rim of the tank
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.2, 2.45, 0.4),
      new THREE.Vector3(1.4, 4.6, 0.3),
      new THREE.Vector3(2.2, 5.55, 0.1),
      new THREE.Vector3(3.4, 5.4, -0.8),
      new THREE.Vector3(4.6, 3.6, -2.5),
    ]);
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 28, 0.055, 10, false),
      acrylicMat
    );
    this.siphonGroup.add(hose);

    this.group.add(this.siphonGroup);
  }

  public getFilterOutflowPosition(): THREE.Vector3 {
    const fy = Math.max(1.5, TANK_DIMENSIONS.height * 0.62);
    return new THREE.Vector3(
      TANK_DIMENSIONS.width * 0.5 - 1.02,
      fy + 0.6,
      -TANK_DIMENSIONS.depth * 0.5 + 0.3
    );
  }

  public getEquipmentColliderBoxes(): THREE.Box3[] {
    const boxes: THREE.Box3[] = [];
    if (this.filterGroup) {
      this.filterGroup.updateMatrixWorld(true);
      boxes.push(new THREE.Box3().setFromObject(this.filterGroup));
    }
    if (this.heaterGroup) {
      this.heaterGroup.updateMatrixWorld(true);
      boxes.push(new THREE.Box3().setFromObject(this.heaterGroup));
    }
    return boxes;
  }

  public setFilterRunning(running: boolean): void {
    this.filterRunning = running;
    if (this.filterLedMat) {
      this.filterLedMat.color.setHex(running ? 0x22c55e : 0x52525b);
    }
  }

  public setWaterLevel(level: number): void {
    this.currentWaterLevel = level;
    this.waterSurfaceMesh.position.y = level;
  }

  public setSiphonVisible(visible: boolean, phase = 0): void {
    this.siphonGroup.visible = visible;
    if (visible) {
      // Gently sweep the gravel siphon across the substrate while draining
      this.siphonGroup.position.x = Math.sin(phase * 2.2) * 1.6;
      this.siphonGroup.position.z = Math.cos(phase * 1.7) * 0.55;
    }
  }

  public setWaterQuality(qualityPct: number): void {
    this.waterQuality = Math.max(0, Math.min(100, qualityPct));
    this.applyWaterClarityToFog();
  }

  private applyWaterClarityToFog(): void {
    const murk = (100 - this.waterQuality) / 100; // 0 = crystal clear, 1 = murky
    const cleanColor = new THREE.Color(this.baseFogHex);
    const murkyColor = new THREE.Color(0x2d3a22); // realistic olive-algae haze
    const mixed = cleanColor.clone().lerp(murkyColor, murk * 0.72);
    this.scene.fog = new THREE.FogExp2(mixed.getHex(), this.baseFogDensity + murk * 0.036);
  }

  private buildGodRays(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(128, 256);
    for (let y = 0; y < 256; y++) {
      const vy = 1 - y / 255;
      const vFade = Math.pow(vy, 1.55);
      for (let x = 0; x < 128; x++) {
        const nx = (x / 127) * 2 - 1; // -1 to 1
        // Smooth horizontal Gaussian bell curve so edges are completely feathered
        const hFade = Math.exp(-nx * nx * 4.5);
        const alpha = Math.max(0, Math.min(255, Math.round(vFade * hFade * 165)));
        const idx = (y * 128 + x) * 4;
        img.data[idx] = 186;
        img.data[idx + 1] = 230;
        img.data[idx + 2] = 253;
        img.data[idx + 3] = alpha;
      }
    }
    ctx.putImageData(img, 0, 0);

    const rayTex = new THREE.CanvasTexture(canvas);
    const rayConfigs = [
      { x: -2.6, z: -0.4, w: 2.2, rotZ: -0.14 },
      { x: -0.5, z: -0.1, w: 2.6, rotZ: -0.06 },
      { x: 1.7, z: -0.5, w: 2.3, rotZ: 0.08 },
      { x: 3.2, z: 0.1, w: 1.9, rotZ: 0.15 },
    ];

    for (const cfg of rayConfigs) {
      const mat = new THREE.MeshBasicMaterial({
        map: rayTex,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.godRayMaterials.push(mat);

      const ray = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, 4.1), mat);
      ray.position.set(cfg.x, 2.75, cfg.z);
      ray.rotation.z = cfg.rotZ;
      this.group.add(ray);
    }
  }

  public applyLighting(preset: LightingPreset): void {
    this.currentPreset = preset;
    const cfg = LIGHTING_PRESETS[preset];

    this.scene.background = new THREE.Color(cfg.backgroundHex);
    // Subtle marine vs freshwater tint in Day lighting
    this.baseFogHex =
      preset === 'day' && this.waterType === 'freshwater' ? 0x132b29 : cfg.fogHex;
    this.baseFogDensity = cfg.fogDensity;
    this.applyWaterClarityToFog();

    this.ambientLight.color.setHex(cfg.ambientHex);
    this.ambientLight.intensity = cfg.ambientIntensity;

    this.keyLight.color.setHex(cfg.keyLightHex);
    this.keyLight.intensity = cfg.keyLightIntensity;

    this.fillLight.color.setHex(cfg.fillLightHex);
    this.fillLight.intensity = cfg.fillLightIntensity;

    const waterMat = this.waterSurfaceMesh.material as THREE.MeshPhysicalMaterial;
    waterMat.color.setHex(cfg.waterSurfaceHex);

    const causticMat = this.causticMesh.material as THREE.MeshBasicMaterial;
    causticMat.opacity = cfg.causticOpacity;
    const causticMat2 = this.causticMesh2.material as THREE.MeshBasicMaterial;
    causticMat2.opacity = cfg.causticOpacity * 0.55;

    this.ledStripMaterial.color.setHex(cfg.ledBarHex);

    for (const rayMat of this.godRayMaterials) {
      rayMat.opacity = cfg.rayOpacity;
    }

    const oldTex = this.backGlassTexture;
    const topBackdrop =
      preset === 'day' && this.waterType === 'freshwater' ? '#1c524a' : cfg.backGlassTopHex;
    const botBackdrop =
      preset === 'day' && this.waterType === 'freshwater' ? '#0b2421' : cfg.backGlassBottomHex;
    this.backGlassTexture = this.createBackGlassTexture(topBackdrop, botBackdrop);
    this.backGlassMaterial.map = this.backGlassTexture;
    this.backGlassMaterial.needsUpdate = true;
    oldTex.dispose();
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // Animate water surface ripples
    const pos = this.waterSurfaceMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const bx = this.waterBasePositions[i * 3];
      const bz = this.waterBasePositions[i * 3 + 2];
      const wave =
        Math.sin(bx * 1.35 + this.elapsed * 2.1) * 0.032 +
        Math.cos(bz * 1.9 + this.elapsed * 1.7) * 0.025 +
        Math.sin((bx + bz) * 2.4 - this.elapsed * 2.6) * 0.015;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;

    this.waterSurfaceMesh.position.y = this.currentWaterLevel;

    // Animate dual-layer counter-drifting Voronoi caustics for organic shimmer
    this.causticTexture.offset.x = (this.elapsed * 0.032) % 1;
    this.causticTexture.offset.y = Math.sin(this.elapsed * 0.36) * 0.06;
    this.causticTexture2.offset.x = (-this.elapsed * 0.022 + 10) % 1;
    this.causticTexture2.offset.y = (this.elapsed * 0.018) % 1;

    // Subtle shimmer on god rays
    for (let i = 0; i < this.godRayMaterials.length; i++) {
      const mat = this.godRayMaterials[i];
      const baseOpacity = mat.opacity;
      // Keep gentle pulse bounded
      mat.opacity = Math.max(0.05, Math.min(0.2, baseOpacity + Math.sin(this.elapsed * 1.1 + i * 1.7) * 0.0005));
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.causticTexture.dispose();
    this.causticTexture2.dispose();
    this.backGlassTexture.dispose();
    this.algaeTexture?.dispose();
    this.scene.remove(this.group);
    this.scene.remove(this.ambientLight, this.keyLight, this.fillLight, this.rimLight);
  }
}
