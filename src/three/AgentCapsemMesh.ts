import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Clockwise from the top of the housing, in the local (untilted) belt frame.
const codes = ['#d82027', '#fd237e', '#271747', '#d4b500', '#ef4c12', '#601418', '#008ea6', '#00a18f'];
const step = Math.PI / 4;

function canvas(size: number) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  return el.getContext('2d')!;
}

function disc(c: CanvasRenderingContext2D, radius: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fill();
}

// A blue-and-gold firebird printed on a red foil insert. Render at the scale
// of the print first so the drawer and the rotating lens share the same pixels.
function drawCore(c: CanvasRenderingContext2D, radius: number) {
  const ink = canvas(64);
  ink.translate(32, 32);
  const red = ink.createLinearGradient(-18, -32, 8, 32);
  red.addColorStop(0, '#ff6048');
  red.addColorStop(0.46, '#bd1026');
  red.addColorStop(1, '#620927');
  disc(ink, 32, '#ffbc6c');
  disc(ink, 31, red);
  const paint = (color: string, path: string) => {
    ink.fillStyle = color;
    ink.fill(new Path2D(path));
  };
  const navy = '#071633', blue = '#045db1', cyan = '#26dbe6';
  const gold = '#ffac18', ivory = '#fff4cb';
  // Swept flight feathers and the long, forked tail.
  for (const side of [-1, 1]) {
    ink.save();
    ink.scale(side, 1);
    paint(gold, 'M0 0 L10 -13 L24 -21 L21 -14 L30 -11 L23 -6 L29 -5 L17 1 L20 4 L5 7 L0 14 L0 0');
    paint(navy, 'M0 1 L11 -10 L23 -18 L18 -10 L28 -11 L20 -5 L26 -4 L15 0 L18 3 L4 6 Z');
    paint(blue, 'M2 1 L13 -10 L21 -14 L16 -7 L24 -8 L12 0 L16 1 L4 4 Z');
    paint(ivory, 'M5 -1 L13 -13 L23 -20 L16 -10 L27 -12 L14 -5 L19 -10 Z');
    paint(cyan, 'M4 2 L18 -6 L12 -1 L22 -4 L13 0 Z');
    paint(gold, 'M0 3 L10 9 L22 9 L27 5 L24 15 L14 19 L8 15 L13 25 L4 19 L0 11 Z');
    paint(navy, 'M0 4 L11 11 L25 9 L21 15 L14 17 L6 13 L10 22 L0 13 Z');
    paint(blue, 'M0 5 L12 12 L24 10 L18 14 L11 14 Z');
    paint(ivory, 'M13 10 L22 8 L27 5 L24 10 L20 12 Z');
    ink.restore();
  }
  paint(gold, 'M-5 -4 L-12 -22 L-5 -17 L-6 -30 L0 -19 L5 -29 L5 -17 L12 -23 L6 -6 L0 1 Z');
  paint(ivory, 'M-3 -8 L-8 -18 L-3 -15 L-5 -26 L1 -15 L4 -23 L3 -10 Z');
  paint(navy, 'M-8 -12 L0 -6 L9 -13 L5 -3 L7 4 L0 15 L-7 4 L-4 -4 Z');
  paint(blue, 'M-7 -10 L1 -5 L6 -9 L3 1 L0 10 L-5 3 Z');
  paint(cyan, 'M-7 -11 L0 -7 L7 -11 L2 -5 L0 4 L-2 -5 Z');
  paint(gold, 'M-4 -4 L1 -2 L7 -5 L3 0 L0 4 Z');
  paint(ivory, 'M-5 -5 L0 -3 L5 -5 L0 0 Z');
  c.save();
  c.beginPath();
  c.arc(0, 0, radius, 0, 2 * Math.PI);
  c.clip();
  c.imageSmoothingEnabled = false;
  c.drawImage(ink.canvas, -radius, -radius, radius * 2, radius * 2);
  c.restore();
}

function drawCode(c: CanvasRenderingContext2D, i: number) {
  c.fillStyle = codes[i];
  c.beginPath();
  if (typeof c.roundRect === 'function') {
    c.roundRect(-34, -24, 68, 48, 4);
  } else {
    const x = -34, y = -24, w = 68, h = 48, r = 4;
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  c.fill();
  c.fillStyle = 'white';
  c.font = 'italic bold 44px Georgia, serif';
  c.textAlign = 'center';
  c.fillText(String(i), 0, 15);
}

export function renderAgentThumbnail(): string {
  const c = canvas(512);
  c.translate(256, 256);
  disc(c, 206, '#cbd4e2');
  disc(c, 197, '#f8faff');
  disc(c, 159, '#8194a9');
  disc(c, 150, '#dae6f5');
  disc(c, 122, '#acb6c6');
  disc(c, 115, '#f4ede8');
  drawCore(c, 99);
  for (let i = 0; i < codes.length; i++) {
    c.save();
    c.rotate(i * step);
    c.fillStyle = '#afbbcd';
    c.fillRect(-41, -218, 82, 76);
    c.fillStyle = '#fcfdff';
    c.fillRect(-36, -221, 72, 76);
    for (let x = -25; x <= 25; x += 10) {
      c.fillStyle = '#8391aa';
      c.fillRect(x - 4, -176, 9, 44);
      c.fillStyle = '#ecf2fb';
      c.fillRect(x - 4, -176, 7, 41);
    }
    c.translate(0, -207);
    drawCode(c, i);
    c.restore();
  }
  const sheen = c.createLinearGradient(0, -135, 0, 75);
  sheen.addColorStop(0, '#ffffffbc');
  sheen.addColorStop(0.52, '#ffffff00');
  sheen.addColorStop(1, '#a9edff12');
  disc(c, 128, sheen);
  return c.canvas.toDataURL();
}

export class AgentCapsemMesh {
  readonly group = new THREE.Group();
  private readonly rotor = new THREE.Group();
  private readonly collar = new THREE.MeshStandardMaterial({ color: 0xb9d8ee, metalness: 0.45, roughness: 0.2 });
  private velocity = 0;
  private dragHold = 0;

  constructor() {
    this.group.name = 'AgentCapsem';
    this.group.visible = false;
    const pearl = new THREE.MeshPhysicalMaterial({ color: 0xd6dbe5, roughness: 0.35, clearcoat: 0.3 });
    const recess = new THREE.MeshStandardMaterial({ color: 0x58687e, metalness: 0.4 });
    const plate = (radius: number, depth: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 64), mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.z = z;
      this.group.add(mesh);
    };
    plate(0.8, 0.4, -0.16, recess);
    plate(1.04, 0.23, 0.03, pearl);
    plate(1.07, 0.055, 0.158, recess);
    plate(1.045, 0.08, 0.214, pearl);
    plate(0.86, 0.08, 0.26, this.collar);
    plate(0.72, 0.05, 0.303, pearl);

    // Batch the repeated clip bodies, ribs and recesses instead of drawing each tooth separately.
    const clips = (width: number, height: number, depth: number, y: number, z: number,
      mat: THREE.Material, count = 1, spacing = 0, offset = 0) => {
      const geo = new RoundedBoxGeometry(width, height, depth, 1, 0.018);
      const mesh = new THREE.InstancedMesh(geo, mat, count * codes.length);
      const m = new THREE.Matrix4();
      for (let i = 0; i < codes.length; i++) {
        const angle = offset - i * step;
        for (let j = 0; j < count; j++) {
          const x = (j - (count - 1) / 2) * spacing;
          m.makeRotationZ(angle);
          m.setPosition(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z);
          mesh.setMatrixAt(i * count + j, m);
        }
      }
      this.group.add(mesh);
    };
    clips(0.115, 0.05, 0.012, 0.944, 0.254, recess, 1, 0, step / 2);
    clips(0.41, 0.39, 0.225, 0.975, 0.222, pearl);
    clips(0.365, 0.261, 0.11, 1.052, 0.332, recess);
    clips(0.045, 0.244, 0.09, 0.8, 0.358, pearl, 6, 0.052);
    clips(0.364, 0.06, 0.084, 0.775, 0.408, pearl);

    const labelGeometry = new THREE.PlaneGeometry(0.36, 0.255);
    codes.forEach((_, i) => {
      const c = canvas(128);
      c.translate(64, 64);
      c.scale(128 / 68, 128 / 48);
      drawCode(c, i);
      const map = new THREE.CanvasTexture(c.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Mesh(labelGeometry, new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false }));
      label.rotation.z = -i * step;
      label.translateY(1.052);
      label.position.z = 0.389;
      this.group.add(label);
    });

    const c = canvas(512);
    c.translate(256, 256);
    drawCore(c, 256);
    const map = new THREE.CanvasTexture(c.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.51, 64), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    emblem.position.z = 0.344;
    this.rotor.add(emblem);
    this.group.add(this.rotor);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.645, 0.045, 12, 64), this.collar);
    bezel.position.z = 0.333;
    this.group.add(bezel);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.64, 48, 20, 0, 2 * Math.PI, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: 0xe2f6ff, transparent: true, opacity: 0.085, roughness: 0.11,
        clearcoat: 1, clearcoatRoughness: 0.06, depthWrite: false }));
    dome.rotation.x = Math.PI / 2;
    dome.scale.y = 0.6;
    dome.position.z = 0.336;
    this.group.add(dome);
  }

  addSpinImpulse(velocity: number) {
    this.velocity = THREE.MathUtils.clamp(this.velocity + velocity, -32, 32);
  }

  applyManualDragDelta(delta: number) {
    this.dragHold = 0.35;
    this.rotor.rotation.z += delta;
  }

  update(dt: number, idleSpeed: number) {
    this.dragHold = Math.max(0, this.dragHold - dt);
    // Index the print upright at rest, rather than leaving it upside-down after a spin.
    if (this.dragHold === 0 && Math.abs(this.velocity) < 0.65 && Math.abs(idleSpeed) < 0.6) {
      const angle = this.rotor.rotation.z;
      this.rotor.rotation.z = Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.exp(-6 * dt);
    } else {
      this.rotor.rotation.z += (this.velocity + idleSpeed) * dt;
    }
    this.velocity *= Math.exp(-dt * 2.8);
  }

  setGlow(intensity: number, color: THREE.Color) {
    this.collar.emissive.copy(color);
    this.collar.emissiveIntensity = Math.min(0.46, intensity * 0.42);
  }
}
