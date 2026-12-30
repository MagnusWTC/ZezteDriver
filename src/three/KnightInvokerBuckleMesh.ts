import * as THREE from 'three';

function applyStudioShader(
  mat: THREE.MeshPhysicalMaterial,
  options: { rimColorHex: number; rimStrength: number; cavityDarken: number; key: string }
): void {
  const rimCol = new THREE.Color(options.rimColorHex);
  mat.customProgramCacheKey = () => `knight_1to1_v3_${options.key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: options.rimStrength };
    shader.uniforms.uCavityDarken = { value: options.cavityDarken };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uCavityDarken;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 kViewDir = normalize(vViewPosition + vec3(1e-6));
        float kNdotV = clamp(dot(normalize(normal + vec3(1e-6)), kViewDir), 0.0001, 0.9999);
        float kContrast = mix(1.0 - uCavityDarken, 1.03, sqrt(kNdotV));
        gl_FragColor.rgb *= kContrast;
        float kInv = 1.0 - kNdotV;
        float kFresnel = kInv * kInv * kInv;
        gl_FragColor.rgb += uRimColor * kFresnel * uRimStrength;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
}

let goldFiligreeCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let pearlMicroTexCache: THREE.CanvasTexture | null = null;

/**
 * Generates high-contrast engraved baroque scrollwork gold relief albedo + bump maps
 * matching the Bandai DX Knight Invoker Buckle's ornate sculpted gold vines.
 */
function getGoldFiligreeTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (goldFiligreeCache) return goldFiligreeCache;
  const w = 512;
  const h = 128;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  // Bright lustrous Bandai champagne-gold gradient (zero dark-brown muddiness!)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#c89228');
  grad.addColorStop(0.28, '#efc658');
  grad.addColorStop(0.5, '#fff0a4');
  grad.addColorStop(0.72, '#e2b242');
  grad.addColorStop(1, '#b67e1c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, w, h);

  // Subtle warm gold-ochre engraved border channels
  ctx.strokeStyle = '#9a6414';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 8, w - 8, h - 16);
  bctx.strokeStyle = '#262626';
  bctx.lineWidth = 6;
  bctx.strokeRect(4, 8, w - 8, h - 16);

  // Ornate intertwined baroque feather/vine scrollwork along the crest length
  for (let x = 22; x < w - 22; x += 38) {
    // Warm recessed gold shadow curl
    ctx.strokeStyle = '#a87018';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x - 12, h * 0.52);
    ctx.bezierCurveTo(x - 2, h * 0.14, x + 22, h * 0.18, x + 18, h * 0.56);
    ctx.bezierCurveTo(x + 14, h * 0.84, x - 4, h * 0.82, x + 2, h * 0.58);
    ctx.stroke();

    // Raised bright champagne gold scroll ridge
    ctx.strokeStyle = '#fff2b0';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(x - 10, h * 0.5);
    ctx.bezierCurveTo(x, h * 0.18, x + 20, h * 0.22, x + 16, h * 0.54);
    ctx.stroke();

    // Corresponding raised bump ridge
    bctx.strokeStyle = '#ececec';
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(x - 10, h * 0.5);
    bctx.bezierCurveTo(x, h * 0.18, x + 20, h * 0.22, x + 16, h * 0.54);
    bctx.stroke();

    bctx.strokeStyle = '#202020';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.arc(x + 6, h * 0.54, 7, 0, Math.PI * 2);
    bctx.stroke();
  }

  // Central braided spine
  ctx.strokeStyle = '#fff0b0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(10, h * 0.5);
  ctx.lineTo(w - 10, h * 0.5);
  ctx.stroke();

  bctx.strokeStyle = '#ffffff';
  bctx.lineWidth = 5;
  bctx.beginPath();
  bctx.moveTo(10, h * 0.5);
  bctx.lineTo(w - 10, h * 0.5);
  bctx.stroke();

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.35, 0.35);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.35, 0.35);

  goldFiligreeCache = { map, bumpMap };
  return goldFiligreeCache;
}

function getPearlPanelBumpTexture(): THREE.CanvasTexture {
  if (pearlMicroTexCache) return pearlMicroTexCache;
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#505050';
  ctx.lineWidth = 2;
  for (let i = 0; i < s; i += 32) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }
  pearlMicroTexCache = new THREE.CanvasTexture(canvas);
  pearlMicroTexCache.wrapS = THREE.RepeatWrapping;
  pearlMicroTexCache.wrapT = THREE.RepeatWrapping;
  return pearlMicroTexCache;
}

/**
 * 1:1 PBR 3D DX Knight Invoker Buckle (DXナイトインヴォーカーバックル)
 *
 * Sculpted directly from Bandai official product photography (01_6041, slides 1–6):
 * - Sleek, elongated pearl-white armor replacement shell with concave scalloped wingtips
 *   and 180° C2 rotational symmetry (matches real DX Zeztz Driver snap-on cover geometry)
 * - Crisp recessed Y-lattice triple-slit LED windows per wing exposing the driver's internal amber LEDs
 * - Raised 3D sculpted baroque scrollwork gold filigree crests sweeping from the central crystal collar
 *   out along the upper-right and lower-left wing ridges (with engraved bump + bronze-gold metallic shading)
 * - 36-rib frosted clear-crystal turbine optical ring framing the central Capsem bay
 * - Studio Fresnel + cavity-darken shader calibrated for crisp porcelain-white ABS definition
 */
export class KnightInvokerBuckleMesh {
  public readonly group = new THREE.Group();
  private readonly opticalRingMat: THREE.MeshPhysicalMaterial;
  private readonly innerVentGlowMat: THREE.MeshBasicMaterial;
  private readonly goldCrestMat: THREE.MeshPhysicalMaterial;
  private readonly innerRimGlowMat: THREE.MeshStandardMaterial;

  constructor() {
    const filigree = getGoldFiligreeTextures();

    // 1:1 Pearl-white glossy ABS (matches NoxDriverModel studio calibration so bevels never blow out!)
    const pearlWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xd6dce6,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      bumpMap: getPearlPanelBumpTexture(),
      bumpScale: 0.004,
    });
    applyStudioShader(pearlWhiteMat, {
      rimColorHex: 0xc2d8f8,
      rimStrength: 0.24,
      cavityDarken: 0.28,
      key: 'pearl_white',
    });

    // Stepped cool silver-white secondary armor & inner bevel shadow
    const pearlShadowMat = new THREE.MeshPhysicalMaterial({
      color: 0xa4aebf,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    });
    applyStudioShader(pearlShadowMat, {
      rimColorHex: 0xb8cef0,
      rimStrength: 0.18,
      cavityDarken: 0.34,
      key: 'pearl_shadow',
    });

    // Deep recessed matte charcoal mechanical lattice backing
    const darkRecessMat = new THREE.MeshPhysicalMaterial({
      color: 0x161a24,
      roughness: 0.72,
      metalness: 0.18,
      clearcoat: 0.15,
    });

    // Lustrous champagne-gold baroque filigree relief (bright vacuum-plated gold even under pearl exposure!)
    this.goldCrestMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c854,
      map: filigree.map,
      bumpMap: filigree.bumpMap,
      bumpScale: 0.03,
      roughness: 0.24,
      metalness: 0.68,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color(0x523408),
      emissiveIntensity: 0.22,
    });
    applyStudioShader(this.goldCrestMat, {
      rimColorHex: 0xfff4bc,
      rimStrength: 0.34,
      cavityDarken: 0.18,
      key: 'gold_filigree',
    });

    // Clear-frosted 36-rib crystal turbine optical collar
    this.opticalRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xe4eef8,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.54,
      emissive: new THREE.Color(0xff9a28),
      emissiveIntensity: 0.14,
      depthWrite: false,
    });

    this.innerRimGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffd088,
      emissive: new THREE.Color(0xff9a28),
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.1,
    });

    this.innerVentGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffa030,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // =========================================================================
    // 1. SLEEK SCULPTED PEARL-WHITE MAIN BUCKLE BODY (180° C2 POINT-SYMMETRIC)
    //    Matches Bandai slide 1 & slide 3 narrow aerodynamic profile + scalloped tips
    // =========================================================================
    const shellShape = new THREE.Shape();
    // Start at top crown above central bay
    shellShape.moveTo(-0.35, 1.54);
    shellShape.bezierCurveTo(0.45, 1.62, 1.15, 1.38, 1.85, 1.14);
    shellShape.bezierCurveTo(2.65, 0.88, 3.45, 0.72, 4.24, 0.56); // Upper-right sharp wingtip
    // Concave scalloped strap-socket notch at right tip
    shellShape.quadraticCurveTo(3.86, 0.14, 3.74, -0.06);
    shellShape.lineTo(3.92, -0.34); // Lower-right inner barb
    shellShape.bezierCurveTo(3.12, -0.68, 2.28, -1.04, 1.36, -1.36);
    shellShape.quadraticCurveTo(0.84, -1.54, 0.35, -1.54);
    // Exact 180° C2 symmetric bottom/left wing
    shellShape.bezierCurveTo(-0.45, -1.62, -1.15, -1.38, -1.85, -1.14);
    shellShape.bezierCurveTo(-2.65, -0.88, -3.45, -0.72, -4.24, -0.56); // Lower-left sharp wingtip
    // Concave scalloped strap-socket notch at left tip
    shellShape.quadraticCurveTo(-3.86, -0.14, -3.74, 0.06);
    shellShape.lineTo(-3.92, 0.34); // Upper-left inner barb
    shellShape.bezierCurveTo(-3.12, 0.68, -2.28, 1.04, -1.36, 1.36);
    shellShape.quadraticCurveTo(-0.84, 1.54, -0.35, 1.54);
    shellShape.closePath();

    // Central circular socket cutout (exposes Zeztz Driver teal bezel & Capsem bay)
    const centerHole = new THREE.Path();
    centerHole.absarc(0, 0, 1.24, 0, Math.PI * 2, true);
    shellShape.holes.push(centerHole);

    // Sleek recessed Y-lattice triple-slit LED windows per wing (matches Bandai unlit slide 3!)
    for (const dir of [-1, 1]) {
      // Main inner-wing diagonal spear vent (exposes inner & middle LED domes)
      const mainVent = new THREE.Path();
      mainVent.moveTo(dir * 1.58, dir * 0.36);
      mainVent.lineTo(dir * 2.52, dir * 0.24);
      mainVent.lineTo(dir * 2.38, -dir * 0.04);
      mainVent.lineTo(dir * 1.52, -dir * 0.24);
      mainVent.closePath();
      shellShape.holes.push(mainVent);

      // Outer narrow spear slit pointing toward the wingtip (exposes outer LED dome)
      const tipSlit = new THREE.Path();
      tipSlit.moveTo(dir * 2.66, dir * 0.2);
      tipSlit.lineTo(dir * 3.56, dir * 0.08);
      tipSlit.lineTo(dir * 2.56, -dir * 0.22);
      tipSlit.closePath();
      shellShape.holes.push(tipSlit);

      // Lower narrow secondary accent vent slit below the main strut
      const subSlit = new THREE.Path();
      subSlit.moveTo(dir * 1.54, -dir * 0.42);
      subSlit.lineTo(dir * 2.48, -dir * 0.36);
      subSlit.lineTo(dir * 2.28, -dir * 0.56);
      subSlit.lineTo(dir * 1.46, -dir * 0.58);
      subSlit.closePath();
      shellShape.holes.push(subSlit);
    }

    const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 36,
    });
    const shellMesh = new THREE.Mesh(shellGeo, pearlWhiteMat);
    shellMesh.position.z = 0.43;
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    this.group.add(shellMesh);

    // =========================================================================
    // 2. STEPPED WHITE ARMOR OVERLAY RIBS, CHAMFERED COLLARS & DARK LATTICE FRAMES
    // =========================================================================
    for (const dir of [-1, 1]) {
      // Raised stepped outer brow armor plate sweeping from central crown to outer tip
      const browShape = new THREE.Shape();
      browShape.moveTo(dir * 0.72, dir * 1.38);
      browShape.bezierCurveTo(dir * 1.65, dir * 1.24, dir * 2.78, dir * 0.86, dir * 4.02, dir * 0.5);
      browShape.lineTo(dir * 3.68, dir * 0.32);
      browShape.bezierCurveTo(dir * 2.58, dir * 0.62, dir * 1.62, dir * 0.96, dir * 0.88, dir * 1.12);
      browShape.closePath();
      const browGeo = new THREE.ExtrudeGeometry(browShape, {
        depth: 0.065,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.022,
        bevelSegments: 3,
        curveSegments: 24,
      });
      const browMesh = new THREE.Mesh(browGeo, pearlWhiteMat);
      browMesh.position.z = 0.58;
      this.group.add(browMesh);

      // Lower recessed shadow step fairing on the opposite edge of each wing
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(dir * 1.28, -dir * 0.82);
      cheekShape.quadraticCurveTo(dir * 2.48, -dir * 0.68, dir * 3.68, -dir * 0.24);
      cheekShape.lineTo(dir * 3.38, -dir * 0.44);
      cheekShape.quadraticCurveTo(dir * 2.34, -dir * 0.88, dir * 1.18, -dir * 1.06);
      cheekShape.closePath();
      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.02,
        bevelSegments: 3,
      });
      const cheekMesh = new THREE.Mesh(cheekGeo, pearlShadowMat);
      cheekMesh.position.z = 0.56;
      this.group.add(cheekMesh);

      // Crisp dark gunmetal recessed window frames & diagonal Y-strut separator
      const strutA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.58, 0.14), darkRecessMat);
      strutA.position.set(dir * 2.48, dir * 0.02, 0.52);
      strutA.rotation.z = dir * -0.26;
      this.group.add(strutA);

      const strutB = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.085, 0.14), darkRecessMat);
      strutB.position.set(dir * 2.02, -dir * 0.29, 0.52);
      strutB.rotation.z = dir * 0.06;
      this.group.add(strutB);

      // Subtle glowing amber diffusion sheet tucked cleanly behind the cutouts
      const ventGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.72), this.innerVentGlowMat);
      ventGlow.position.set(dir * 2.42, -dir * 0.06, 0.41);
      this.group.add(ventGlow);
    }

    // =========================================================================
    // 3. 180° SYMMETRIC BAROQUE SCULPTED GOLD FILIGREE CRESTS (高浮雕鎏金羽纹)
    // =========================================================================
    for (const dir of [-1, 1]) {
      // Primary S-curved ornate golden relief vine wrapping from central bezel crown to outer wingtip
      const vineShape = new THREE.Shape();
      vineShape.moveTo(dir * 0.04, dir * 1.48);
      vineShape.bezierCurveTo(dir * 0.72, dir * 1.54, dir * 1.24, dir * 1.18, dir * 1.62, dir * 0.94);
      vineShape.bezierCurveTo(dir * 2.28, dir * 0.66, dir * 3.12, dir * 0.54, dir * 3.92, dir * 0.48);
      vineShape.lineTo(dir * 3.46, dir * 0.28);
      vineShape.bezierCurveTo(dir * 2.78, dir * 0.34, dir * 2.08, dir * 0.46, dir * 1.48, dir * 0.74);
      vineShape.bezierCurveTo(dir * 1.04, dir * 0.96, dir * 0.64, dir * 1.32, -dir * 0.08, dir * 1.32);
      vineShape.closePath();

      const vineGeo = new THREE.ExtrudeGeometry(vineShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.024,
        bevelSegments: 4,
        curveSegments: 28,
      });
      const vineMesh = new THREE.Mesh(vineGeo, this.goldCrestMat);
      vineMesh.position.z = 0.63;
      this.group.add(vineMesh);

      // Dark engraved recessed shadow line underlining each gold vine for razor-crisp contrast
      const underlineMesh = new THREE.Mesh(vineGeo, darkRecessMat);
      underlineMesh.scale.set(1.015, 1.03, 0.5);
      underlineMesh.position.set(dir * 0.02, -dir * 0.03, 0.605);
      this.group.add(underlineMesh);

      // Secondary inner golden chevron flourish hugging the wing LED window rim
      const flourishShape = new THREE.Shape();
      flourishShape.moveTo(dir * 1.32, dir * 0.56);
      flourishShape.quadraticCurveTo(dir * 1.98, dir * 0.42, dir * 2.66, dir * 0.32);
      flourishShape.lineTo(dir * 2.48, dir * 0.22);
      flourishShape.quadraticCurveTo(dir * 1.88, dir * 0.3, dir * 1.38, dir * 0.4);
      flourishShape.closePath();
      const flourishGeo = new THREE.ExtrudeGeometry(flourishShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.014,
        bevelSegments: 2,
      });
      const flourishMesh = new THREE.Mesh(flourishGeo, this.goldCrestMat);
      flourishMesh.position.z = 0.61;
      this.group.add(flourishMesh);

      // Lower-wing opposing thin gold accent fang
      const lowerGoldShape = new THREE.Shape();
      lowerGoldShape.moveTo(dir * 1.48, -dir * 0.68);
      lowerGoldShape.quadraticCurveTo(dir * 2.38, -dir * 0.58, dir * 3.24, -dir * 0.18);
      lowerGoldShape.lineTo(dir * 2.98, -dir * 0.32);
      lowerGoldShape.quadraticCurveTo(dir * 2.22, -dir * 0.7, dir * 1.38, -dir * 0.8);
      lowerGoldShape.closePath();
      const lowerGoldGeo = new THREE.ExtrudeGeometry(lowerGoldShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.014,
        bevelSegments: 2,
      });
      const lowerGoldMesh = new THREE.Mesh(lowerGoldGeo, this.goldCrestMat);
      lowerGoldMesh.position.z = 0.615;
      this.group.add(lowerGoldMesh);
    }

    // =========================================================================
    // 4. 36-RIB FROSTED CLEAR-CRYSTAL OPTICAL TURBINE RING AROUND CENTRAL BAY
    // =========================================================================
    const collarBezel = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.11, 16, 64),
      pearlShadowMat
    );
    collarBezel.position.z = 0.55;
    this.group.add(collarBezel);

    const crystalRing = new THREE.Mesh(new THREE.RingGeometry(1.19, 1.52, 64), this.opticalRingMat);
    crystalRing.position.z = 0.655;
    this.group.add(crystalRing);

    const innerGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.032, 12, 64),
      this.innerRimGlowMat
    );
    innerGlowRing.position.z = 0.635;
    this.group.add(innerGlowRing);

    // 36 molded radial prism ticks around the translucent crystal ring (matches Bandai slide 1!)
    const ribGeo = new THREE.BoxGeometry(0.16, 0.022, 0.036);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, i % 3 === 0 ? pearlWhiteMat : pearlShadowMat);
      rib.position.set(Math.cos(ang) * 1.36, Math.sin(ang) * 1.36, 0.665);
      rib.rotation.z = ang;
      this.group.add(rib);
    }

    this.group.visible = false;
  }

  public updateGlow(color: THREE.Color, intensity: number): void {
    this.opticalRingMat.emissive.copy(color);
    this.opticalRingMat.emissiveIntensity = Math.min(0.68, 0.08 + intensity * 0.42);
    this.innerRimGlowMat.emissive.copy(color);
    this.innerRimGlowMat.emissiveIntensity = Math.min(0.85, 0.14 + intensity * 0.55);
    this.innerVentGlowMat.color.copy(color);
    this.innerVentGlowMat.opacity = THREE.MathUtils.clamp(0.1 + intensity * 0.42, 0.06, 0.56);
    this.goldCrestMat.emissive.copy(color).multiplyScalar(0.12);
    this.goldCrestMat.emissiveIntensity = Math.min(0.32, 0.06 + intensity * 0.18);
  }
}
