import * as THREE from 'three';
import type { CapsemItem } from '../types/driver';
import { getCapsemZoetropeTextures } from './capsemTextures';

/**
 * 1:1 3D DX Capsem (カプセム) spherical collectible unit.
 * Features translucent colored ribbed top/bottom caps, an internal 4-frame backlit
 * pixel-art zoetrope drum, and a clear fluted rotatable equatorial band.
 */
export class CapsemMesh {
  public readonly group = new THREE.Group();
  public readonly rotatableBand = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly capMaterial: THREE.MeshPhysicalMaterial;
  private readonly ribMaterial: THREE.MeshPhysicalMaterial;
  private readonly zoetropeMaterial: THREE.MeshStandardMaterial;
  private readonly innerGlowMaterial: THREE.MeshStandardMaterial;
  private readonly clearBandMaterial: THREE.MeshPhysicalMaterial;

  private currentCapsem: CapsemItem;
  private spinAngle = 0;
  private spinVelocity = 0;

  constructor(initialCapsem: CapsemItem) {
    this.currentCapsem = initialCapsem;
    const radius = 0.96;

    // 1. Translucent colored dome caps (CSM/DX injection-molded clear colored ABS)
    this.capMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialCapsem.shellColor),
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.86,
      emissive: new THREE.Color(initialCapsem.ledColor),
      emissiveIntensity: 0.08,
    });

    const topCapGeo = new THREE.SphereGeometry(radius, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.34);
    const topCap = new THREE.Mesh(topCapGeo, this.capMaterial);
    topCap.castShadow = true;
    this.group.add(topCap);

    const botCapGeo = new THREE.SphereGeometry(
      radius,
      36,
      18,
      0,
      Math.PI * 2,
      Math.PI * 0.66,
      Math.PI * 0.34
    );
    const botCap = new THREE.Mesh(botCapGeo, this.capMaterial);
    botCap.castShadow = true;
    this.group.add(botCap);

    // Molded radial ribs on top & bottom caps (flush sculpted contours synced on form change)
    this.ribMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialCapsem.shellColor).multiplyScalar(0.82),
      roughness: 0.22,
      metalness: 0.14,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const ribGeo = new THREE.BoxGeometry(0.055, 0.14, 0.26);
      const topRib = new THREE.Mesh(ribGeo, this.ribMaterial);
      topRib.position.set(Math.sin(angle) * 0.56, 0.69, Math.cos(angle) * 0.56);
      topRib.rotation.y = angle;
      topRib.rotation.x = -0.68;
      this.group.add(topRib);

      const botRib = new THREE.Mesh(ribGeo, this.ribMaterial);
      botRib.position.set(Math.sin(angle) * 0.56, -0.69, Math.cos(angle) * 0.56);
      botRib.rotation.y = angle;
      botRib.rotation.x = 0.68;
      this.group.add(botRib);
    }

    // Metallic divider collars above and below the rotating band
    const collarMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0d8e4,
      metalness: 0.82,
      roughness: 0.24,
      clearcoat: 0.5,
    });
    const collarGeo = new THREE.TorusGeometry(radius * 0.885, 0.032, 12, 48);
    const topCollar = new THREE.Mesh(collarGeo, collarMat);
    topCollar.rotation.x = Math.PI / 2;
    topCollar.position.y = 0.455;
    this.group.add(topCollar);

    const botCollar = new THREE.Mesh(collarGeo, collarMat);
    botCollar.rotation.x = Math.PI / 2;
    botCollar.position.y = -0.455;
    this.group.add(botCollar);

    // 2. Inner backlit glow core cylinder
    this.innerGlowMaterial = new THREE.MeshStandardMaterial({
      color: 0x111520,
      emissive: new THREE.Color(initialCapsem.ledColor),
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    const innerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.84, 32),
      this.innerGlowMaterial
    );
    this.group.add(innerCore);

    // 3. Rotatable Zoetrope Pixel-Art Drum + Clear Fluted Outer Band
    const textures = getCapsemZoetropeTextures(initialCapsem);
    this.zoetropeMaterial = new THREE.MeshStandardMaterial({
      map: textures.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: textures.emissiveMap,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.12,
    });

    const zoetropeCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.84, radius * 0.84, 0.82, 48, 1, true),
      this.zoetropeMaterial
    );
    this.rotatableBand.add(zoetropeCylinder);

    // Outer clear polycarbonate rotating drum (calibrated per PBR guide: zero white glare over pixel art!)
    this.clearBandMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xc4d6ea,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });

    const outerBand = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.995, radius * 0.995, 0.86, 48, 1, true),
      this.clearBandMaterial
    );
    this.rotatableBand.add(outerBand);

    // Clear vertical grip flutes & optical window dividers around the rotating drum
    const fluteMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8e8f8,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const fluteGeo = new THREE.BoxGeometry(0.048, 0.84, 0.055);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const flute = new THREE.Mesh(fluteGeo, fluteMat);
      flute.position.set(Math.sin(ang) * radius * 0.99, 0, Math.cos(ang) * radius * 0.99);
      flute.rotation.y = ang;
      this.rotatableBand.add(flute);
    }

    // Subtle top/bottom white rim bezels on the rotating clear ring
    const rimRingGeo = new THREE.TorusGeometry(radius * 0.99, 0.024, 10, 48);
    const rimRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2eefc,
      roughness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const upperRim = new THREE.Mesh(rimRingGeo, rimRingMat);
    upperRim.rotation.x = Math.PI / 2;
    upperRim.position.y = 0.42;
    this.rotatableBand.add(upperRim);

    const lowerRim = new THREE.Mesh(rimRingGeo, rimRingMat);
    lowerRim.rotation.x = Math.PI / 2;
    lowerRim.position.y = -0.42;
    this.rotatableBand.add(lowerRim);

    this.group.add(this.rotatableBand);

    // Invisible raycast hit sphere for direct drag-spin on the 3D Capsem
    this.hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.12, 18, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.userData.interactive = 'capsem';
    this.group.add(this.hitMesh);
  }

  public applyCapsem(capsem: CapsemItem): void {
    this.currentCapsem = capsem;
    this.capMaterial.color.set(capsem.shellColor);
    this.capMaterial.emissive.set(capsem.ledColor);
    this.ribMaterial.color.set(capsem.shellColor).multiplyScalar(0.82);
    this.innerGlowMaterial.emissive.set(capsem.ledColor);

    const textures = getCapsemZoetropeTextures(capsem);
    this.zoetropeMaterial.map = textures.map;
    this.zoetropeMaterial.emissiveMap = textures.emissiveMap;
    this.zoetropeMaterial.needsUpdate = true;
  }

  public getCapsem(): CapsemItem {
    return this.currentCapsem;
  }

  public addSpinImpulse(impulse: number): void {
    this.spinVelocity = THREE.MathUtils.clamp(this.spinVelocity + impulse, -26, 26);
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.spinAngle += deltaRad;
    this.rotatableBand.rotation.y = this.spinAngle;
  }

  public setGlowIntensity(intensity: number, overrideColor?: THREE.Color): void {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1.35);
    if (overrideColor) {
      this.capMaterial.emissive.copy(overrideColor);
      this.innerGlowMaterial.emissive.copy(overrideColor);
    } else {
      this.capMaterial.emissive.set(this.currentCapsem.ledColor);
      this.innerGlowMaterial.emissive.set(this.currentCapsem.ledColor);
    }
    // Bloom-safe calibration: keeps translucent shell rich & pixel-art zoetrope razor-sharp (zero white blowout!)
    this.capMaterial.emissiveIntensity = 0.04 + clamped * 0.16;
    this.innerGlowMaterial.emissiveIntensity = 0.1 + clamped * 0.34;
    this.zoetropeMaterial.emissiveIntensity = 0.14 + clamped * 0.36;
  }

  public update(dt: number): void {
    if (Math.abs(this.spinVelocity) > 0.01) {
      this.spinAngle += this.spinVelocity * dt;
      // Exponential mechanical friction decay
      this.spinVelocity *= Math.exp(-3.4 * dt);
      if (Math.abs(this.spinVelocity) < 0.04) {
        this.spinVelocity = 0;
      }
      this.rotatableBand.rotation.y = this.spinAngle;
    }
  }
}
