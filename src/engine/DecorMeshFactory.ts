import * as THREE from 'three';
import { ProceduralTextures } from './ProceduralTextures';

export interface BuiltDecorAsset {
  group: THREE.Group;
  swayParts: THREE.Object3D[];
  bubbleOffset?: THREE.Vector3;
}

export class DecorMeshFactory {
  /**
   * Multi-octave smooth organic displacement for realistic natural rock & wood contours.
   */
  private displaceOrganic(geo: THREE.BufferGeometry, amp: number, freq: number): void {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n1 = Math.sin(x * freq + y * freq * 1.3) * Math.cos(z * freq * 1.1 - y * freq * 0.8);
      const n2 =
        0.5 * Math.sin(x * freq * 2.3 - z * freq * 1.9) * Math.cos(y * freq * 2.1 + x * freq);
      const factor = 1 + (n1 + n2) * amp;
      pos.setXYZ(i, x * factor, y * factor, z * factor);
    }
    geo.computeVertexNormals();
  }

  public createDecor(catalogId: string, uid?: string): BuiltDecorAsset {
    const group = new THREE.Group();
    const swayParts: THREE.Object3D[] = [];
    let bubbleOffset: THREE.Vector3 | undefined;

    switch (catalogId) {
      case 'dragon-rock':
        this.buildDragonRock(group);
        break;
      case 'moss-boulder':
        this.buildMossBoulder(group);
        break;
      case 'rock-arch':
        this.buildRockArch(group);
        break;
      case 'driftwood':
        this.buildDriftwood(group);
        break;
      case 'amazon-sword':
        this.buildAmazonSword(group, swayParts);
        break;
      case 'vallisneria':
        this.buildVallisneria(group, swayParts);
        break;
      case 'branch-coral':
        this.buildBranchCoral(group);
        break;
      case 'sea-anemone':
        this.buildSeaAnemone(group, swayParts);
        break;
      case 'amphora':
        this.buildAmphora(group);
        break;
      case 'treasure-chest':
        this.buildTreasureChest(group);
        bubbleOffset = new THREE.Vector3(0, 0.48, 0.31);
        break;
      case 'shipwreck':
        this.buildShipwreck(group);
        break;
      case 'air-diffuser':
        this.buildAirDiffuser(group);
        bubbleOffset = new THREE.Vector3(0, 0.235, 0);
        break;
      default:
        this.buildDragonRock(group);
    }

    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (uid) {
          obj.userData.decorUid = uid;
        }
      }
    });
    if (uid) {
      group.userData.decorUid = uid;
    }

    return { group, swayParts, bubbleOffset };
  }

  private createStoneMaterial(tintHex: number, roughness = 0.84): THREE.MeshStandardMaterial {
    const pbr = ProceduralTextures.get();
    return new THREE.MeshStandardMaterial({
      color: tintHex,
      map: pbr.stoneDiffuse,
      bumpMap: pbr.stoneBump,
      bumpScale: 0.055,
      roughness,
      metalness: 0.06,
    });
  }

  private buildDragonRock(group: THREE.Group): void {
    const mainMat = this.createStoneMaterial(0x9b8b76, 0.86);
    const darkMat = this.createStoneMaterial(0x756857, 0.9);

    const spires = [
      { rx: 0.44, ry: 0.82, rz: 0.38, x: 0, y: 0.56, z: 0, rotZ: -0.22, rotX: 0.08, m: mainMat },
      { rx: 0.34, ry: 0.58, rz: 0.3, x: -0.34, y: 0.38, z: 0.14, rotZ: 0.28, rotX: -0.1, m: darkMat },
      { rx: 0.28, ry: 0.44, rz: 0.26, x: 0.36, y: 0.28, z: -0.12, rotZ: -0.34, rotX: 0.12, m: mainMat },
      { rx: 0.24, ry: 0.28, rz: 0.22, x: 0.14, y: 0.16, z: 0.3, rotZ: -0.12, rotX: 0.18, m: darkMat },
    ];

    for (const s of spires) {
      // Smooth high-subdivision sculpted rock spire (no flatShading polygon look!)
      const geo = new THREE.IcosahedronGeometry(1, 3);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const taper = vy > 0 ? Math.max(0.22, 1 - vy * 0.62) : 1 + Math.abs(vy) * 0.15;
        pos.setXYZ(i, vx * s.rx * taper, vy * s.ry, vz * s.rz * taper);
      }
      this.displaceOrganic(geo, 0.16, 4.6);
      const mesh = new THREE.Mesh(geo, s.m);
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.set(s.rotX, s.x * 2.1, s.rotZ);
      group.add(mesh);
    }
  }

  private buildMossBoulder(group: THREE.Group): void {
    const stoneMat = this.createStoneMaterial(0x8c9296, 0.78);
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3b6334,
      bumpMap: ProceduralTextures.get().stoneBump,
      bumpScale: 0.04,
      roughness: 0.96,
    });

    const rocks = [
      { rx: 0.56, ry: 0.4, rz: 0.48, x: 0, y: 0.22, z: 0 },
      { rx: 0.38, ry: 0.27, rz: 0.34, x: -0.42, y: 0.15, z: 0.22 },
      { rx: 0.32, ry: 0.23, rz: 0.28, x: 0.4, y: 0.13, z: -0.18 },
    ];

    for (const r of rocks) {
      const geo = new THREE.IcosahedronGeometry(1, 3);
      this.displaceOrganic(geo, 0.1, 3.8);
      const mesh = new THREE.Mesh(geo, stoneMat);
      mesh.scale.set(r.rx, r.ry, r.rz);
      mesh.position.set(r.x, r.y, r.z);
      group.add(mesh);

      const mossGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
      this.displaceOrganic(mossGeo, 0.1, 6.5);
      const moss = new THREE.Mesh(mossGeo, mossMat);
      moss.scale.set(r.rx * 0.96, r.ry * 1.03, r.rz * 0.96);
      moss.position.set(r.x, r.y + 0.015, r.z);
      group.add(moss);
    }
  }

  private buildRockArch(group: THREE.Group): void {
    const stoneMat = this.createStoneMaterial(0x88929b, 0.82);
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3a6134,
      bumpMap: ProceduralTextures.get().stoneBump,
      bumpScale: 0.04,
      roughness: 0.95,
    });

    // Smooth sculpted Seiryu stone archway
    const segments = 11;
    const archRadius = 0.88;
    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      const angle = t * Math.PI;
      const x = Math.cos(angle) * archRadius;
      const y = Math.sin(angle) * (archRadius * 0.94) + 0.2;
      const z = Math.sin(t * Math.PI * 2) * 0.06;

      const geo = new THREE.IcosahedronGeometry(0.32 + (1 - Math.abs(t - 0.5)) * 0.08, 3);
      this.displaceOrganic(geo, 0.14, 4.5);
      const stone = new THREE.Mesh(geo, stoneMat);
      stone.position.set(x, y, z);
      stone.scale.set(1.08, 0.92, 1.32);
      stone.rotation.set(t * 0.8, t * 2.1, angle);
      group.add(stone);

      if (i >= 4 && i <= 6) {
        const mossGeo = new THREE.SphereGeometry(0.24, 14, 10);
        this.displaceOrganic(mossGeo, 0.12, 7.0);
        const moss = new THREE.Mesh(mossGeo, mossMat);
        moss.scale.set(1.25, 0.32, 1.05);
        moss.position.set(x, y + 0.26, z);
        group.add(moss);
      }
    }
  }

  private buildDriftwood(group: THREE.Group): void {
    const pbr = ProceduralTextures.get();
    const barkMat = new THREE.MeshStandardMaterial({
      map: pbr.woodDiffuse,
      bumpMap: pbr.woodBump,
      bumpScale: 0.05,
      roughness: 0.86,
      metalness: 0.04,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3c6633,
      roughness: 0.95,
    });

    const curves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.78, 0.06, 0.2),
        new THREE.Vector3(-0.25, 0.38, 0.05),
        new THREE.Vector3(0.32, 0.74, -0.1),
        new THREE.Vector3(0.88, 1.22, -0.24),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.18, 0.36, 0.04),
        new THREE.Vector3(0.08, 0.76, 0.28),
        new THREE.Vector3(0.28, 1.26, 0.42),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.26, 0.65, -0.08),
        new THREE.Vector3(0.68, 0.58, 0.2),
        new THREE.Vector3(0.95, 0.48, 0.34),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.32, 0.32, 0.06),
        new THREE.Vector3(-0.62, 0.22, -0.28),
        new THREE.Vector3(-0.85, 0.05, -0.4),
      ]),
    ];

    const radii = [0.105, 0.062, 0.052, 0.072];
    curves.forEach((curve, idx) => {
      const tube = new THREE.TubeGeometry(curve, 24, radii[idx], 10, false);
      this.displaceOrganic(tube, 0.09, 9.0);
      const mesh = new THREE.Mesh(tube, barkMat);
      group.add(mesh);
    });

    // Subtle Java moss tufts clinging to upper wood crotch
    for (const pos of [
      [-0.16, 0.43, 0.06],
      [0.28, 0.74, -0.06],
    ]) {
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 2), mossMat);
      this.displaceOrganic(tuft.geometry, 0.22, 8.0);
      tuft.scale.set(1.4, 0.55, 1.1);
      tuft.position.set(pos[0], pos[1], pos[2]);
      group.add(tuft);
    }
  }

  private buildAmazonSword(group: THREE.Group, swayParts: THREE.Object3D[]): void {
    const pbr = ProceduralTextures.get();
    const leafMat = new THREE.MeshPhysicalMaterial({
      map: pbr.leafDiffuse,
      bumpMap: pbr.leafBump,
      bumpScale: 0.018,
      roughness: 0.44,
      metalness: 0.02,
      sheen: 0.25,
      sheenColor: new THREE.Color(0x86efac),
      side: THREE.DoubleSide,
    });

    const base = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.16, 2),
      this.createStoneMaterial(0x5a574f, 0.9)
    );
    base.scale.set(1.25, 0.45, 1.25);
    base.position.y = 0.04;
    group.add(base);

    const leafCount = 13;
    for (let i = 0; i < leafCount; i++) {
      const isInner = i >= 8;
      const height = isInner ? 1.12 + (i % 3) * 0.16 : 1.52 + (i % 4) * 0.22;
      const width = isInner ? 0.2 : 0.26;

      const geo = new THREE.PlaneGeometry(width * 2, height, 6, 14);
      geo.translate(0, height / 2, 0);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v);
        const x = pos.getX(v);
        const t = Math.max(0, Math.min(1, y / height));
        // Organic lanceolate sword-leaf taper
        const leafWidth = Math.sin(Math.pow(t, 0.65) * Math.PI);
        const nx = x * leafWidth;
        // Subtle V-fold along center midrib + graceful outward arch
        const midribFold = Math.abs(nx) * 0.18;
        const arch = Math.sin(t * Math.PI * 0.85) * 0.18 + t * t * 0.28;
        pos.setXYZ(v, nx, y, arch + midribFold);
      }
      geo.computeVertexNormals();

      const pivot = new THREE.Group();
      const angle = (i / leafCount) * Math.PI * 2 + (isInner ? 0.35 : 0);
      pivot.rotation.y = angle;
      pivot.rotation.x = isInner ? 0.12 : 0.26;
      pivot.userData.baseRotX = pivot.rotation.x;
      pivot.userData.swayPhase = i * 0.65;

      const leaf = new THREE.Mesh(geo, leafMat);
      pivot.add(leaf);
      group.add(pivot);
      swayParts.push(pivot);
    }
  }

  private buildVallisneria(group: THREE.Group, swayParts: THREE.Object3D[]): void {
    const pbr = ProceduralTextures.get();
    const bladeMat = new THREE.MeshPhysicalMaterial({
      map: pbr.leafDiffuse,
      bumpMap: pbr.leafBump,
      bumpScale: 0.012,
      color: 0xc2e8b8,
      roughness: 0.48,
      side: THREE.DoubleSide,
    });

    const bladeCount = 18;
    for (let i = 0; i < bladeCount; i++) {
      const h = 1.85 + (i % 5) * 0.38;
      const geo = new THREE.PlaneGeometry(0.095, h, 2, 12);
      geo.translate(0, h / 2, 0);

      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v);
        const t = y / h;
        pos.setX(v, pos.getX(v) * (1 - t * 0.72));
        pos.setZ(v, Math.sin(t * Math.PI * 1.15) * 0.16);
      }
      geo.computeVertexNormals();

      const pivot = new THREE.Group();
      const r = (i % 3) * 0.11 + 0.04;
      const a = (i / bladeCount) * Math.PI * 2;
      pivot.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      pivot.rotation.y = a + Math.PI / 2;
      pivot.rotation.x = 0.07 + (i % 3) * 0.04;
      pivot.userData.baseRotX = pivot.rotation.x;
      pivot.userData.swayPhase = i * 0.5;

      const blade = new THREE.Mesh(geo, bladeMat);
      pivot.add(blade);
      group.add(pivot);
      swayParts.push(pivot);
    }
  }

  private buildBranchCoral(group: THREE.Group): void {
    const pbr = ProceduralTextures.get();
    const coralMat = new THREE.MeshStandardMaterial({
      color: 0xc78277,
      bumpMap: pbr.coralBump,
      bumpScale: 0.032,
      roughness: 0.78,
      metalness: 0.02,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xe6c3b8,
      bumpMap: pbr.coralBump,
      bumpScale: 0.02,
      roughness: 0.65,
    });

    const addBranch = (
      parent: THREE.Object3D,
      length: number,
      radius: number,
      depth: number
    ): void => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3((depth % 2 === 0 ? 1 : -1) * 0.04, length * 0.5, 0.03),
        new THREE.Vector3(0, length, 0),
      ]);
      const geo = new THREE.TubeGeometry(curve, 10, radius * 0.85, 9, false);
      const branch = new THREE.Mesh(geo, coralMat);
      parent.add(branch);

      if (depth <= 0) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.88, 10, 8), tipMat);
        tip.position.y = length;
        branch.add(tip);
        return;
      }

      const subCount = depth === 2 ? 4 : 2;
      for (let i = 0; i < subCount; i++) {
        const childPivot = new THREE.Group();
        childPivot.position.y = length * (0.68 + (i % 2) * 0.14);
        childPivot.rotation.y = (i / subCount) * Math.PI * 2 + depth * 0.85;
        childPivot.rotation.z = 0.44 + (i % 2) * 0.16;
        branch.add(childPivot);
        addBranch(childPivot, length * 0.7, radius * 0.72, depth - 1);
      }
    };

    // Natural rough reef rock base
    const rockBaseGeo = new THREE.IcosahedronGeometry(0.32, 2);
    this.displaceOrganic(rockBaseGeo, 0.18, 4.5);
    const rockBase = new THREE.Mesh(rockBaseGeo, this.createStoneMaterial(0x8a867c, 0.9));
    rockBase.scale.set(1.25, 0.45, 1.15);
    rockBase.position.y = 0.09;
    group.add(rockBase);

    const trunk = new THREE.Group();
    trunk.position.y = 0.14;
    group.add(trunk);
    addBranch(trunk, 0.44, 0.082, 2);
  }

  private buildSeaAnemone(group: THREE.Group, swayParts: THREE.Object3D[]): void {
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: 0x7d5348,
      bumpMap: ProceduralTextures.get().stoneBump,
      bumpScale: 0.02,
      roughness: 0.72,
    });
    const tentacleMat = new THREE.MeshPhysicalMaterial({
      color: 0xc99684,
      roughness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xf6dfd4),
    });
    const tipMat = new THREE.MeshPhysicalMaterial({
      color: 0xf2d9cc,
      roughness: 0.3,
      clearcoat: 0.6,
    });

    // Organic fleshy pedal disc
    const footGeo = new THREE.SphereGeometry(0.32, 16, 12);
    this.displaceOrganic(footGeo, 0.09, 5.0);
    const foot = new THREE.Mesh(footGeo, baseMat);
    foot.scale.set(1.1, 0.55, 1.1);
    foot.position.y = 0.12;
    group.add(foot);

    // Organic gracefully curving fleshy tentacles (Bubble-tip anemone)
    const rings = [
      { count: 14, radius: 0.21, spread: 0.38, len: 0.5 },
      { count: 10, radius: 0.12, spread: 0.22, len: 0.56 },
      { count: 5, radius: 0.05, spread: 0.1, len: 0.52 },
    ];

    let idx = 0;
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + idx * 0.22;
        const pivot = new THREE.Group();
        pivot.position.set(Math.cos(angle) * ring.radius, 0.19, Math.sin(angle) * ring.radius);
        pivot.rotation.y = angle;
        pivot.userData.baseRotX = 0;
        pivot.userData.swayPhase = idx * 0.42;

        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(ring.spread * 0.45, ring.len * 0.45, 0.04),
          new THREE.Vector3(ring.spread * 0.95, ring.len * 0.85, -0.02),
          new THREE.Vector3(ring.spread * 0.85, ring.len, 0.03),
        ]);
        const geo = new THREE.TubeGeometry(curve, 12, 0.026, 7, false);
        const tentacle = new THREE.Mesh(geo, tentacleMat);
        pivot.add(tentacle);

        // Soft bubble-tip swell at the end of the curve
        const endPt = curve.getPoint(1);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), tipMat);
        bulb.scale.set(1, 1.15, 1);
        bulb.position.copy(endPt);
        pivot.add(bulb);

        group.add(pivot);
        swayParts.push(pivot);
        idx++;
      }
    }
  }

  private buildAmphora(group: THREE.Group): void {
    const pbr = ProceduralTextures.get();
    const clayMat = new THREE.MeshStandardMaterial({
      map: pbr.clayDiffuse,
      bumpMap: pbr.stoneBump,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });

    const points = [
      new THREE.Vector2(0.05, 0.0),
      new THREE.Vector2(0.18, 0.14),
      new THREE.Vector2(0.28, 0.42),
      new THREE.Vector2(0.24, 0.66),
      new THREE.Vector2(0.11, 0.8),
      new THREE.Vector2(0.12, 0.96),
      new THREE.Vector2(0.17, 1.02),
    ];
    const bodyGeo = new THREE.LatheGeometry(points, 24);
    const jarGroup = new THREE.Group();
    const jar = new THREE.Mesh(bodyGeo, clayMat);
    jarGroup.add(jar);

    const handleGeo = new THREE.TorusGeometry(0.12, 0.024, 8, 18, Math.PI * 1.15);
    const leftHandle = new THREE.Mesh(handleGeo, clayMat);
    leftHandle.position.set(-0.14, 0.78, 0);
    leftHandle.rotation.z = Math.PI * 0.55;

    const rightHandle = new THREE.Mesh(handleGeo, clayMat);
    rightHandle.position.set(0.14, 0.78, 0);
    rightHandle.rotation.z = -Math.PI * 0.55;
    rightHandle.rotation.y = Math.PI;

    jarGroup.add(leftHandle, rightHandle);
    jarGroup.rotation.z = 1.15;
    jarGroup.position.set(0.32, 0.22, 0);
    group.add(jarGroup);
  }

  private buildTreasureChest(group: THREE.Group): void {
    const pbr = ProceduralTextures.get();
    const woodMat = new THREE.MeshStandardMaterial({
      map: pbr.woodDiffuse,
      bumpMap: pbr.woodBump,
      bumpScale: 0.038,
      roughness: 0.84,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: pbr.woodDiffuse,
      color: 0x6e5645,
      roughness: 0.9,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x32383e,
      bumpMap: pbr.stoneBump,
      bumpScale: 0.02,
      roughness: 0.55,
      metalness: 0.78,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4a234,
      roughness: 0.24,
      metalness: 0.9,
    });

    const W = 0.84;
    const H = 0.4;
    const D = 0.52;
    const wallT = 0.05;

    // Recessed chest box (4 solid walls + floor so gold coins genuinely sit inside)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, D), darkWoodMat);
    floor.position.y = 0.04;
    group.add(floor);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), woodMat);
    frontWall.position.set(0, H / 2, D / 2 - wallT / 2);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), woodMat);
    backWall.position.set(0, H / 2, -D / 2 + wallT / 2);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, D - wallT * 2), woodMat);
    leftWall.position.set(-W / 2 + wallT / 2, H / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, D - wallT * 2), woodMat);
    rightWall.position.set(W / 2 - wallT / 2, H / 2, 0);
    group.add(frontWall, backWall, leftWall, rightWall);

    // Iron straps & front keyhole plate attached flush to front wall
    for (const bx of [-0.3, 0.3]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, H + 0.01, D + 0.02), ironMat);
      strap.position.set(bx, H / 2, 0);
      group.add(strap);
    }
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.025), ironMat);
    lockPlate.position.set(0, H - 0.08, D / 2 + 0.01);
    group.add(lockPlate);

    // Dense pile of 48 individual overlapping gold coins inside the cavity (no smooth yellow dome!)
    const coinGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.014, 14);
    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    // Subtle dark sand/coin bed filler deep inside
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.22, D - 0.12), darkWoodMat);
    bed.position.y = 0.18;
    group.add(bed);

    for (let i = 0; i < 48; i++) {
      const coin = new THREE.Mesh(coinGeo, goldMat);
      const rx = (rand() - 0.5) * (W - 0.2);
      const rz = (rand() - 0.5) * (D - 0.18);
      // Higher mound toward center of chest
      const centerLift = Math.max(0, 1 - Math.hypot(rx / 0.36, rz / 0.22)) * 0.11;
      coin.position.set(rx, 0.29 + centerLift + rand() * 0.045, rz);
      coin.rotation.set((rand() - 0.5) * 0.65, rand() * Math.PI, (rand() - 0.5) * 0.65);
      group.add(coin);
    }

    // Properly closed solid arched wooden lid built via ExtrudeGeometry along X!
    // Arch cross-section is in the (Z, Y) plane, extruded across full chest width W.
    const archR = D / 2;
    const archShape = new THREE.Shape();
    archShape.absarc(0, 0, archR, 0, Math.PI, false);
    archShape.closePath();

    const lidGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: W,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 16,
    });
    // Orient extruded arch so depth runs along X (-W/2 .. +W/2), arch curves over +Y, span along Z (-D/2 .. +D/2)
    lidGeo.rotateY(Math.PI / 2);
    lidGeo.translate(-W / 2, 0, 0);

    const lidPivot = new THREE.Group();
    // Hinge cleanly at the back top rim of the chest
    lidPivot.position.set(0, H, -D / 2);
    lidPivot.rotation.x = -0.52;

    const lidMesh = new THREE.Mesh(lidGeo, woodMat);
    lidMesh.position.set(0, 0, D / 2);
    lidPivot.add(lidMesh);

    // Curved iron bands hugging the arched lid
    const bandGeo = new THREE.TorusGeometry(archR + 0.014, 0.022, 8, 18, Math.PI);
    bandGeo.rotateY(Math.PI / 2);
    for (const bx of [-0.3, 0.3]) {
      const band = new THREE.Mesh(bandGeo, ironMat);
      band.position.set(bx, 0, D / 2);
      lidPivot.add(band);
    }

    // Gold hasp clasp physically attached flush to the front lip of the arched lid (zero floating!)
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.03), goldMat);
    clasp.position.set(0, 0.03, D + 0.012);
    lidPivot.add(clasp);

    group.add(lidPivot);
  }

  private buildShipwreck(group: THREE.Group): void {
    const pbr = ProceduralTextures.get();
    const hullMat = new THREE.MeshStandardMaterial({
      map: pbr.woodDiffuse,
      bumpMap: pbr.woodBump,
      bumpScale: 0.04,
      color: 0xb8a898,
      roughness: 0.9,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: pbr.woodDiffuse,
      bumpMap: pbr.woodBump,
      bumpScale: 0.04,
      color: 0x7d6d5f,
      roughness: 0.92,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3b6336,
      roughness: 0.95,
    });

    const ship = new THREE.Group();
    const hullGeo = new THREE.ConeGeometry(0.55, 1.55, 8);
    hullGeo.rotateZ(-Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.scale.set(1.0, 0.65, 0.85);
    hull.position.set(0, 0.34, 0);
    ship.add(hull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.62), darkWoodMat);
    deck.position.set(-0.18, 0.54, 0);
    ship.add(deck);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.25, 10), darkWoodMat);
    mast.position.set(-0.15, 1.05, 0);
    mast.rotation.z = 0.14;
    ship.add(mast);

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 8), darkWoodMat);
    yard.position.set(-0.22, 1.32, 0);
    yard.rotation.x = Math.PI / 2;
    yard.rotation.z = 0.35;
    ship.add(yard);

    const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 0.78, 8), darkWoodMat);
    bowsprit.position.set(0.76, 0.66, 0);
    bowsprit.rotation.z = -1.18;
    ship.add(bowsprit);

    const mossGeo = new THREE.IcosahedronGeometry(0.22, 2);
    this.displaceOrganic(mossGeo, 0.18, 7.0);
    const moss = new THREE.Mesh(mossGeo, mossMat);
    moss.scale.set(1.6, 0.32, 1.0);
    moss.position.set(-0.25, 0.6, 0.12);
    ship.add(moss);

    ship.rotation.z = -0.14;
    ship.rotation.x = 0.12;
    group.add(ship);
  }

  private buildAirDiffuser(group: THREE.Group): void {
    const stoneMat = this.createStoneMaterial(0x88847d, 0.94);
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xa16207,
      roughness: 0.38,
      metalness: 0.78,
    });
    const porousMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      bumpMap: ProceduralTextures.get().sandBump,
      bumpScale: 0.03,
      roughness: 0.92,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.14, 20), stoneMat);
    base.position.y = 0.07;
    group.add(base);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 18), porousMat);
    core.position.y = 0.18;
    group.add(core);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 10), brassMat);
    nozzle.position.set(0.24, 0.08, 0);
    nozzle.rotation.z = -Math.PI / 2;
    group.add(nozzle);
  }
}
