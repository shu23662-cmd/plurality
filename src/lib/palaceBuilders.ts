import * as THREE from 'three';
import { PalaceObjectType, RoomId } from '../types/plurality';
import { createMarbleCheckerTexture, createPlasterWallTexture, createWoodTexture } from './proceduralTextures';

export function buildPalaceRelic(
  objectType: PalaceObjectType,
  accentHex: string,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const accent = new THREE.Color(accentHex || '#C9A45C');

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    metalness: 0.9,
    roughness: 0.24,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x252830,
    metalness: 0.72,
    roughness: 0.36,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.35,
    metalness: 0.25,
    emissive: accent,
    emissiveIntensity: 0.16,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9d4c9,
    roughness: 0.68,
    metalness: 0.04,
  });

  if (objectType === 'orrery') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 24), brassMat);
    base.position.y = 0.04;
    base.castShadow = true;
    g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.34, 16), brassMat);
    stem.position.y = 0.24;
    g.add(stem);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), accentMat);
    sun.position.y = 0.56;
    g.add(sun);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 10, 40), brassMat);
    r1.position.y = 0.56;
    r1.rotation.x = Math.PI * 0.38;
    g.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 10, 36), brassMat);
    r2.position.y = 0.56;
    r2.rotation.set(Math.PI * 0.22, Math.PI * 0.3, 0);
    g.add(r2);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), stoneMat);
    p1.position.set(0.31, 0.62, 0.08);
    g.add(p1);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), accentMat);
    p2.position.set(-0.2, 0.66, -0.14);
    g.add(p2);
  } else if (objectType === 'codex') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.48), darkMetalMat);
    stand.position.y = 0.03;
    stand.castShadow = true;
    g.add(stand);
    const book = new THREE.Group();
    book.position.set(0, 0.2, 0);
    book.rotation.x = -0.35;
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x261a16, roughness: 0.72 }),
    );
    cover.castShadow = true;
    book.add(cover);
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.51, 0.11, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xebe2d0, roughness: 0.9 }),
    );
    pages.position.x = 0.015;
    book.add(pages);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.16), accentMat);
    emblem.position.set(0, 0.075, 0);
    book.add(emblem);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.08), brassMat);
    clasp.position.set(0.275, 0, 0);
    book.add(clasp);
    g.add(book);
  } else if (objectType === 'vial') {
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.04, 24), brassMat);
    dish.position.y = 0.02;
    g.add(dish);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.34, 20), accentMat);
    liquid.position.y = 0.22;
    g.add(liquid);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe3e8ef,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.56,
      transmission: isSoftwareGl ? 0 : 0.5,
      depthWrite: false,
    });
    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 20), glassMat);
    flask.position.y = 0.29;
    flask.renderOrder = 2;
    g.add(flask);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.18, 16), glassMat);
    neck.position.y = 0.62;
    g.add(neck);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), brassMat);
    collar.position.y = 0.68;
    g.add(collar);
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.065, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.9 }),
    );
    cork.position.y = 0.74;
    g.add(cork);
  } else if (objectType === 'scroll') {
    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.09, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x2a1b1f, roughness: 0.92 }),
    );
    cushion.position.y = 0.045;
    cushion.castShadow = true;
    g.add(cushion);
    const parchment = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.58, 22),
      new THREE.MeshStandardMaterial({ color: 0xeae0c8, roughness: 0.88 }),
    );
    parchment.rotation.z = Math.PI / 2;
    parchment.position.y = 0.2;
    parchment.castShadow = true;
    g.add(parchment);
    [-0.3, 0.3].forEach((ox) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 18), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(ox, 0.2, 0);
      g.add(cap);
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.018, 8, 24), accentMat);
    band.rotation.y = Math.PI / 2;
    band.position.y = 0.2;
    g.add(band);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 16), accentMat);
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0, 0.2, 0.12);
    g.add(seal);
  } else if (objectType === 'bust') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), darkMetalMat);
    plinth.position.y = 0.06;
    plinth.castShadow = true;
    g.add(plinth);
    const socle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 20), brassMat);
    socle.position.y = 0.18;
    g.add(socle);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 0.32, 20), stoneMat);
    torso.scale.set(1.25, 1, 0.72);
    torso.position.y = 0.38;
    torso.castShadow = true;
    g.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 16), stoneMat);
    neck.position.y = 0.58;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 18), stoneMat);
    head.scale.set(0.86, 1.12, 0.95);
    head.position.y = 0.78;
    head.castShadow = true;
    g.add(head);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.015, 8, 24), accentMat);
    crown.rotation.x = Math.PI / 2 - 0.25;
    crown.position.y = 0.85;
    g.add(crown);
  } else if (objectType === 'lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.07, 24), brassMat);
    base.position.y = 0.035;
    base.castShadow = true;
    g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.46, 16), brassMat);
    stem.position.y = 0.29;
    g.add(stem);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.32, 0.26, 24),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45, metalness: 0.2, emissive: accent, emissiveIntensity: 0.25 }),
    );
    shade.position.y = 0.62;
    shade.castShadow = true;
    g.add(shade);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), brassMat);
    finial.position.y = 0.78;
    g.add(finial);
  } else if (objectType === 'frame') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.22), darkMetalMat);
    base.position.y = 0.03;
    g.add(base);
    const frameGroup = new THREE.Group();
    frameGroup.position.set(0, 0.42, 0);
    frameGroup.rotation.x = -0.14;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.05), brassMat);
    outer.castShadow = true;
    frameGroup.add(outer);
    const matte = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.58, 0.058),
      new THREE.MeshStandardMaterial({ color: 0x16181f, roughness: 0.8 }),
    );
    frameGroup.add(matte);
    const plate = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), accentMat);
    plate.position.z = 0.033;
    frameGroup.add(plate);
    g.add(frameGroup);
  } else {
    // compass
    const box = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.33, 0.11, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b261a, roughness: 0.55 }),
    );
    box.position.y = 0.055;
    box.castShadow = true;
    g.add(box);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 12, 32), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.125;
    g.add(rim);
    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.23, 28),
      new THREE.MeshStandardMaterial({ color: 0xf1eadc, roughness: 0.85 }),
    );
    dial.rotation.x = -Math.PI / 2;
    dial.position.y = 0.116;
    g.add(dial);
    const needleA = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.19, 4), accentMat);
    needleA.rotation.x = -Math.PI / 2;
    needleA.scale.set(1, 1, 0.3);
    needleA.position.set(0, 0.132, -0.085);
    g.add(needleA);
    const needleB = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.19, 4), darkMetalMat);
    needleB.rotation.x = Math.PI / 2;
    needleB.scale.set(1, 1, 0.3);
    needleB.position.set(0, 0.132, 0.085);
    g.add(needleB);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), brassMat);
    pin.position.y = 0.14;
    g.add(pin);
  }

  return g;
}

export function buildMansionArchitecture(
  scene: THREE.Scene,
  maxAnisotropy: number,
  disposables: { dispose: () => void }[],
) {
  const marbleTex = createMarbleCheckerTexture(5);
  marbleTex.anisotropy = maxAnisotropy;
  const woodFloorTex = createWoodTexture('#211914', '#382A20', 4, 4);
  woodFloorTex.anisotropy = maxAnisotropy;
  const plasterTex = createPlasterWallTexture('#181A20', '#20232C');
  plasterTex.anisotropy = maxAnisotropy;
  disposables.push(marbleTex, woodFloorTex, plasterTex);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    metalness: 0.88,
    roughness: 0.28,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x26211c,
    roughness: 0.62,
    metalness: 0.15,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x2d2c2a,
    roughness: 0.62,
    metalness: 0.08,
  });

  const makePedestal = (x: number, z: number, height = 1.15) => {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.18), trimMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    p.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, height - 0.26, 16), stoneMat);
    shaft.position.y = 0.14 + (height - 0.26) / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    p.add(shaft);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 1.08), trimMat);
    cap.position.y = height - 0.06;
    cap.receiveShadow = true;
    p.add(cap);
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.018, 8, 28), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = height - 0.12;
    p.add(brassRing);
    scene.add(p);
  };

  const makeRoomShell = (cx: number, cz: number, floorMat: THREE.Material, lightColor: number) => {
    const w = 13;
    const d = 11.5;
    const h = 6.2;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    // Back wall
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.35), wallMat);
    back.position.set(cx, h / 2, cz - d / 2);
    back.receiveShadow = true;
    scene.add(back);

    // Left & right walls
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, d), wallMat);
    left.position.set(cx - w / 2, h / 2, cz);
    scene.add(left);

    const right = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, d), wallMat);
    right.position.set(cx + w / 2, h / 2, cz);
    scene.add(right);

    // Brass crown molding strip along back wall
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.45), brassMat);
    crown.position.set(cx, h - 0.25, cz - d / 2 + 0.05);
    scene.add(crown);

    // Corner classical columns
    [
      [cx - w / 2 + 0.65, cz - d / 2 + 0.65],
      [cx + w / 2 - 0.65, cz - d / 2 + 0.65],
      [cx - w / 2 + 0.65, cz + d / 2 - 0.65],
      [cx + w / 2 - 0.65, cz + d / 2 - 0.65],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, h - 0.4, 16), stoneMat);
      col.position.set(px, (h - 0.4) / 2, pz);
      scene.add(col);
      const colCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.9), brassMat);
      colCap.position.set(px, h - 0.35, pz);
      scene.add(colCap);
    });

    // Room warm/cool overhead accent light
    const pt = new THREE.PointLight(lightColor, 18, 22, 1.4);
    pt.position.set(cx, 5.1, cz + 0.5);
    scene.add(pt);
  };

  // -------- Room 1: Grand Foyer (0, 0) --------
  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleTex,
    roughness: 0.32,
    metalness: 0.12,
  });
  makeRoomShell(0, 0, marbleMat, 0xffdfb0);

  // Brass chandelier
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 4.9, 0);
  const chanStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 10), brassMat);
  chanStem.position.y = 0.7;
  chandelier.add(chanStem);
  const chanRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 10, 32), brassMat);
  chanRing.rotation.x = Math.PI / 2;
  chandelier.add(chanRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe4b3 }),
    );
    bulb.position.set(Math.cos(a) * 1.15, 0.15, Math.sin(a) * 1.15);
    chandelier.add(bulb);
  }
  scene.add(chandelier);

  makePedestal(0, 0, 1.15);
  makePedestal(-4.2, -1.6, 1.15);
  makePedestal(4.2, -1.6, 1.15);
  makePedestal(-4.0, 3.2, 1.15);
  makePedestal(4.0, 3.2, 1.15);

  // Archway frames hinting at adjacent rooms
  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.25), brassMat);
  archFrame.position.set(0, 2.1, -5.58);
  const archRecess = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 3.9, 0.3),
    new THREE.MeshBasicMaterial({ color: 0x090b10 }),
  );
  archRecess.position.set(0, 1.95, -5.56);
  scene.add(archFrame, archRecess);

  // -------- Room 2: Scholar's Library (-20, 0) --------
  const libFloorMat = new THREE.MeshStandardMaterial({
    map: woodFloorTex,
    roughness: 0.56,
    metalness: 0.06,
  });
  makeRoomShell(-20, 0, libFloorMat, 0xffd09c);

  // Tall mahogany bookshelves with instanced colorful book spines
  const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 });
  const shelfFrameMat = new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.6 });
  [-24.2, -15.8].forEach((bx) => {
    const unit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.8, 0.75), shelfFrameMat);
    unit.position.set(bx, 2.4, -5.15);
    scene.add(unit);
  });
  const bookCount = 60;
  const booksInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.58, 0.42), bookMat, bookCount);
  const dummy = new THREE.Object3D();
  const palette = [0x6e2429, 0x233b63, 0x23524a, 0x5c3d28, 0x8e6a22, 0x3a322d];
  let idx = 0;
  [-24.2, -15.8].forEach((bx) => {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 10; col++) {
        dummy.position.set(bx - 1.2 + col * 0.26, 1.15 + row * 1.15, -4.92);
        dummy.rotation.set(0, 0, ((idx % 5) - 2) * 0.02);
        dummy.scale.set(1, 0.85 + (idx % 4) * 0.1, 1);
        dummy.updateMatrix();
        booksInst.setMatrixAt(idx, dummy.matrix);
        booksInst.setColorAt(idx, new THREE.Color(palette[idx % palette.length]));
        idx++;
      }
    }
  });
  booksInst.instanceMatrix.needsUpdate = true;
  if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
  booksInst.computeBoundingSphere();
  scene.add(booksInst);

  // Reading desk & alcove shelf
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.75), shelfFrameMat);
  deskTop.position.set(-20, 0.85, 0.8);
  deskTop.receiveShadow = true;
  scene.add(deskTop);
  [[-21.9, 0.42, 0.2], [-18.1, 0.42, 0.2], [-21.9, 0.42, 1.4], [-18.1, 0.42, 1.4]].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.84, 12), brassMat);
    leg.position.set(lx, ly, lz);
    scene.add(leg);
  });
  const alcove = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.25, 1.15), shelfFrameMat);
  alcove.position.set(-20, 0.625, -4.6);
  scene.add(alcove);
  makePedestal(-24.0, -2.5, 1.15);
  makePedestal(-16.0, -2.5, 1.15);

  // -------- Room 3: Observatory Salon (20, 0) --------
  const obsFloorMat = new THREE.MeshStandardMaterial({
    color: 0x151821,
    roughness: 0.44,
    metalness: 0.22,
  });
  makeRoomShell(20, 0, obsFloorMat, 0xbfd4f5);

  // Floor compass star ring
  const floorRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.04, 8, 64), brassMat);
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.set(20, 0.02, -0.4);
  scene.add(floorRing);

  // Coffered dome ribs overhead
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.09, 8, 40, Math.PI), brassMat);
    rib.position.set(20, 5.2, -0.4);
    rib.rotation.y = (i / 6) * Math.PI;
    scene.add(rib);
  }

  // Brass Refracting Telescope
  const scope = new THREE.Group();
  scope.position.set(20, 0, -4.1);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 2.2, 10), trimMat);
    leg.position.set(Math.cos(a) * 0.6, 1.0, Math.sin(a) * 0.6);
    leg.rotation.z = Math.cos(a) * 0.35;
    leg.rotation.x = -Math.sin(a) * 0.35;
    scope.add(leg);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.4, 20), brassMat);
  tube.position.set(0, 2.2, 0.1);
  tube.rotation.x = Math.PI * 0.32;
  scope.add(tube);
  scene.add(scope);

  makePedestal(20, -0.4, 1.28);
  makePedestal(16.0, 0.8, 1.15);
  makePedestal(24.0, 0.8, 1.15);
  const obsTableW = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.15), stoneMat);
  obsTableW.position.set(17.4, 0.5, -3.5);
  scene.add(obsTableW);
  const obsTableE = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.15), stoneMat);
  obsTableE.position.set(22.6, 0.5, -3.5);
  scene.add(obsTableE);

  // -------- Room 4: Archive Conservatory (0, -20) --------
  const conFloorMat = new THREE.MeshStandardMaterial({
    color: 0x1d2224,
    roughness: 0.48,
    metalness: 0.08,
  });
  makeRoomShell(0, -20, conFloorMat, 0xc3e6da);

  // Tall glass-framed conservatory mullion panels on back wall
  for (let i = -2; i <= 2; i++) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.8, 0.25), brassMat);
    mullion.position.set(i * 2.1, 2.8, -25.45);
    scene.add(mullion);
  }
  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 4.6),
    new THREE.MeshBasicMaterial({ color: 0x1c2b2e }),
  );
  windowGlow.position.set(0, 2.8, -25.5);
  scene.add(windowGlow);

  makePedestal(0, -20.0, 1.15);
  makePedestal(-4.2, -22.2, 1.15);
  makePedestal(4.2, -22.2, 1.15);
  makePedestal(-3.8, -17.0, 1.15);
  makePedestal(3.8, -17.0, 1.15);
}

export function getRoomLabelColor(roomId: RoomId): string {
  switch (roomId) {
    case 'library':
      return '#D49A6A';
    case 'observatory':
      return '#8FA8D1';
    case 'conservatory':
      return '#7CA89C';
    default:
      return '#C9A45C';
  }
}
