import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { soundEngine } from '../audio/soundEngine';
import type { BeltOrientation, CameraPreset, CapsemItem, DriverPart, DriverPhase, QualityTier } from '../types/driver';
import {
  clientToStagePoint,
  createRotatedOrbitDomProxy,
  rectToStageRect,
} from '../utils/orientation';
import { CinematicDirector } from './CinematicDirector';
import { DriverModel } from './DriverModel';
import { type BurstKind, DreamEnergyFX } from './DreamEnergyFX';
import { RiderSignatureFX } from './RiderSignatureFX';

export interface DriverSceneCallbacks {
  onLeverClick: () => void;
  onTopButtonClick: (heldMs: number) => void;
  onReleaseClick: () => void;
  onCapsemSpinTrigger: (strength: number, direction: 1 | -1) => void;
  onHoverPartChange?: (part: DriverPart | null) => void;
  onSpinDragStateChange?: (dragging: boolean) => void;
  onContextStatusChange?: (lost: boolean) => void;
}

/**
 * Core Three.js Stage for DX Zeztz Driver.
 *
 * Implements kamen-rider-driver-dev standards:
 * - Calibrated UnrealBloomPass (threshold 0.88) so ABS shells stay crisp and LEDs glow realistically
 * - Dynamic hFOV camera framing (OrbitControls.maxDistance = 28) preventing portrait belt clipping
 * - Soft-keyboard height-only window.resize guard
 * - Direct 3D interactive Lever, Release Button, and drag-to-spin Capsem drum
 */
export class DriverScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly pearlOutput: OutputPass | null = null;
  private readonly bloomSupported: boolean;
  private readonly lowEndGpu: boolean;

  public readonly driver = new DriverModel();
  public readonly fx = new DreamEnergyFX();
  public readonly signatureFx = new RiderSignatureFX();
  public readonly director = new CinematicDirector();

  private readonly callbacks: DriverSceneCallbacks;
  private readonly rimLightLeft: THREE.DirectionalLight;
  private readonly rimLightRight: THREE.DirectionalLight;
  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly pmremEnvTex: THREE.Texture | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private isSpinDragging = false;
  private spinDragStartX = 0;
  private spinDragStartY = 0;
  private spinDragStartTime = 0;
  private spinDragAccum = 0;
  private spinDragSigned = 0;
  private spinDragTriggered = false;
  private topPressedAt = 0;
  private leverDragTriggered = false;
  private pointerDownPart: DriverPart | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private lastEmptyTapTime = 0;
  private lastEmptyTapPos = { x: 0, y: 0 };

  private forcedLandscape = false;
  private bloomEnabled = true;
  private cameraLocked = false;

  private rafId = 0;
  private lastTime = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private contextLost = false;
  private disposed = false;
  private readonly resizeObserver: ResizeObserver | null = null;
  private precompileTimers: number[] = [];

  constructor(container: HTMLElement, callbacks: DriverSceneCallbacks, initialQuality: QualityTier = 'standard') {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.lastWidth = width;
    this.lastHeight = height;

    // 1. Renderer (calibrated ACES filmic tone mapping; preserveDrawingBuffer=false for optimal mobile GPU throughput)
    // High-end GPUs (desktop, iOS, Adreno 7xx/8xx, flagship Mali/Immortalis) keep full MSAA + Bloom + PMREM.
    // Only Huawei WebViews (prone to WebGL2 MSAA black screen) & low-memory mobile devices disable MSAA upfront.
    const isHuaweiWebView = this.isHuaweiOrHarmonyWebView();
    const isLowMemMobile = this.isLowMemoryMobile();
    const wantAntialias = initialQuality !== 'eco' && !isHuaweiWebView && !isLowMemMobile;
    this.renderer = this.createSafeRenderer(wantAntialias, isHuaweiWebView || isLowMemMobile);

    // Inspect real GPU renderer after context creation to isolate low-end / problematic mobile drivers
    // (e.g., OPPO A93 Adreno 619, entry-level Mali-G5x/G7x, Huawei Maleoon) without degrading flagship devices.
    this.lowEndGpu = this.detectLowEndMobileGpu(isHuaweiWebView, isLowMemMobile);
    this.applyQualityPixelRatio(initialQuality);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Studio Environment Map & Radial Backlight Cyclorama (separates black belt cleanly!)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1424);
    this.scene.fog = new THREE.FogExp2(0x0c1424, 0.015);

    // Probe real RGBA16F framebuffer completeness before allocating PMREM / UnrealBloomPass FBOs.
    // Low-end mobile GPUs / Huawei Mali & Maleoon skip HalfFloat FBOs and render directly via renderer.render().
    this.bloomSupported = !this.lowEndGpu && this.probeHalfFloatRenderTargetSupport();

    if (this.bloomSupported) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.pmremEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = this.pmremEnvTex;
        this.scene.environmentIntensity = 0.58;
        pmrem.dispose();
      } catch {
        this.pmremEnvTex = null;
      }
    }

    // Seamless 360° studio cyclorama dome (zero plane edges when orbiting sideways!)
    this.backdropMat = new THREE.ShaderMaterial({
      uniforms: {
        uAccent: { value: new THREE.Color('#18d4c4') },
        uDim: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccent;
        uniform float uDim;
        varying vec3 vWorldDir;
        void main() {
          float horizon = max(1.0 - abs(vWorldDir.y), 0.0001);
          float backSpot = clamp(-vWorldDir.z * 0.5 + 0.5, 0.0, 1.0);
          vec3 zenithCol = vec3(0.042, 0.068, 0.125);
          vec3 studioSlate = vec3(0.115, 0.165, 0.245);
          vec3 col = mix(zenithCol, studioSlate, pow(horizon, 1.6) * (0.55 + 0.45 * backSpot));
          // Dramatic finisher spotlight dimming so 3D beams & particles pop like TV tokusatsu!
          col *= (1.0 - uDim * 0.46);
          float backGlow = clamp(-vWorldDir.z, 0.0, 1.0);
          float halo = (backGlow * backGlow * backGlow) * (horizon * horizon);
          col += uAccent * halo * (0.12 + uDim * 0.26);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const backdropMesh = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 24), this.backdropMat);
    this.scene.add(backdropMesh);

    // 3. Camera & OrbitControls (rotated DOM proxy ensures 1:1 dragging in forced-landscape mode!)
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
    const initDist = this.computeMinFramingDistance(width / height);
    this.camera.position.set(0, 0.15, Math.max(10.8, initDist));

    const orbitDom = createRotatedOrbitDomProxy(this.renderer.domElement, () => this.forcedLandscape);
    this.controls = new OrbitControls(this.camera, orbitDom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = Math.max(46, initDist * 1.45);
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.minPolarAngle = Math.PI * 0.24;
    this.controls.target.set(0, width > 1180 ? -0.35 : -0.05, 0);
    this.controls.addEventListener('start', () => {
      this.director.onUserInteract();
    });

    // 4. Calibrated Studio 3-Point + Silhouette Rim Lighting (separates piano-black housing cleanly)
    const hasEnv = Boolean(this.pmremEnvTex);
    const ambient = new THREE.HemisphereLight(0xe6f2ff, 0x26354d, hasEnv ? 1.25 : 1.55);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xf8fcff, hasEnv ? 1.95 : 2.15);
    keyLight.position.set(4.5, 7.2, 8.8);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xaad0fa, hasEnv ? 1.15 : 1.35);
    fillLight.position.set(-6.5, 2.5, 6.5);
    this.scene.add(fillLight);

    // Crisp top-back & under-back rim lights carve glossy highlights along the entire black almond contour.
    // Omit these 2 auxiliary directional lights only on low-end mobile GPUs to keep fragment shader pressure safe.
    if (!this.lowEndGpu) {
      const topRimLight = new THREE.DirectionalLight(0xdff2ff, 2.15);
      topRimLight.position.set(0, 8.0, -5.2);
      this.scene.add(topRimLight);

      const bottomRimLight = new THREE.DirectionalLight(0x74ccf0, 1.25);
      bottomRimLight.position.set(0, -6.5, -4.5);
      this.scene.add(bottomRimLight);
    }

    this.rimLightLeft = new THREE.DirectionalLight(0x18d4c4, 1.35);
    this.rimLightLeft.position.set(-7.5, 4.0, -4.2);
    this.scene.add(this.rimLightLeft);

    this.rimLightRight = new THREE.DirectionalLight(0xff2438, 1.15);
    this.rimLightRight.position.set(7.5, -2.5, -4.2);
    this.scene.add(this.rimLightRight);

    // 5. Mount Modular Rigs as direct siblings under scene
    this.scene.add(this.driver.root);
    this.scene.add(this.fx.root);
    this.scene.add(this.signatureFx.root);

    // 6. Post-processing Composer with Bloom-Safe Calibration (threshold 0.92 prevents Capsem blowout)
    // Only allocate EffectComposer / UnrealBloomPass when the GPU actually supports HalfFloatType FBOs.
    if (this.bloomSupported) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.36, 0.4, 0.92);
      this.composer.addPass(this.bloomPass);
      this.pearlOutput = new OutputPass();
      this.pearlOutput.enabled = false;
      this.composer.addPass(this.pearlOutput);
      this.bloomEnabled = initialQuality !== 'eco';
      this.bloomPass.enabled = this.bloomEnabled;
    } else {
      this.bloomEnabled = false;
    }

    // High-end devices keep the original upfront synchronous precompile (plus all driver rigs)
    // so clicking any Capsem switches with zero first-frame stutter.
    // Only low-end mobile GPUs defer precompilation to avoid cold-boot WebView TDR / context loss.
    if (this.lowEndGpu) {
      this.scheduleDeferredPrecompile();
    } else {
      this.precompileDriverRigs();
      this.fx.precompile(this.renderer, this.camera);
      this.signatureFx.precompile(this.renderer, this.camera);
    }

    // 7. Event Listeners (capture phase on pointerdown so 3D Capsem drag intercepts BEFORE OrbitControls!)
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown, true);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.cancelTopPress);
    window.addEventListener('blur', this.cancelTopPress);
    window.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.disposed) return;
        const w = Math.max(this.container.clientWidth, 1);
        const h = Math.max(this.container.clientHeight, 1);
        if (Math.abs(w - this.lastWidth) >= 1 || Math.abs(h - this.lastHeight) >= 1) {
          this.handleResize(false);
        }
      });
      this.resizeObserver.observe(this.container);
    }

    // 8. Start render loop
    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private precompileDriverRigs(): void {
    const groups = [
      this.driver.capsemMesh.group,
      this.driver.dualmareMesh.group,
      this.driver.knightInvokerBuckle.group,
      this.driver.exdreamModel.group,
      this.driver.noxModel.group,
      this.driver.lordInvokerModel.group,
      this.driver.breakamDawnModel.group,
    ];
    const prevVis = groups.map((g) => g.visible);
    for (const g of groups) g.visible = true;
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // ignore if context is warming up
    } finally {
      groups.forEach((g, i) => {
        g.visible = prevVis[i];
      });
    }
  }

  private scheduleDeferredPrecompile(): void {
    const t1 = window.setTimeout(() => {
      if (this.disposed || this.contextLost) return;
      this.fx.precompile(this.renderer, this.camera);
    }, 650);
    const t2 = window.setTimeout(() => {
      if (this.disposed || this.contextLost) return;
      this.signatureFx.precompile(this.renderer, this.camera);
    }, 1400);
    this.precompileTimers.push(t1, t2);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    window.cancelAnimationFrame(this.rafId);
    this.callbacks.onContextStatusChange?.(true);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    // After a GPU context loss, fall back to direct rendering (no multi-FBO Bloom) to prevent repeated black screens.
    this.bloomEnabled = false;
    if (this.bloomPass) this.bloomPass.enabled = false;
    this.callbacks.onContextStatusChange?.(false);
    this.handleResize(true);
    this.lastTime = performance.now();
    this.animate(this.lastTime);
  };

  /**
   * Computes minimum framing distance from live horizontal FOV so the full diagonal
   * chest driver + translucent soft strap wings never clip on tall portrait phones.
   */
  public computeMinFramingDistance(aspect?: number): number {
    const a = aspect ?? this.camera.aspect;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(a, 0.35));
    const halfWidth = this.driver.getHalfWidth();
    const paddingFactor = a < 0.85 ? 1.24 : 1.15;
    // Account for front Z extent of buckle (+0.6) so wings stay 100% unclipped on portrait phones
    return (halfWidth * paddingFactor) / Math.tan(hFovRad / 2) + 0.75;
  }

  private applyQualityPixelRatio(tier: QualityTier): void {
    const dpr = window.devicePixelRatio || 1;
    if (this.lowEndGpu) {
      this.renderer.setPixelRatio(tier === 'eco' ? 1 : Math.min(dpr, 1.25));
      return;
    }
    const ratio = tier === 'eco' ? 1 : tier === 'standard' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(ratio);
  }

  private isHuaweiOrHarmonyWebView(): boolean {
    try {
      const ua = navigator.userAgent || '';
      return /Huawei|Honor|HarmonyOS|OpenHarmony|HMSCore|ArkWeb|HUAWEI|HONOR/i.test(ua);
    } catch {
      return false;
    }
  }

  private isLowMemoryMobile(): boolean {
    try {
      const ua = navigator.userAgent || '';
      const isMobile = /Android|Mobile|iPhone|iPod/i.test(ua);
      if (!isMobile) return false;
      const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
      return typeof mem === 'number' && mem > 0 && mem <= 4;
    } catch {
      return false;
    }
  }

  private createSafeRenderer(antialias: boolean, conservative: boolean): THREE.WebGLRenderer {
    try {
      return new THREE.WebGLRenderer({
        antialias,
        alpha: false,
        powerPreference: conservative ? 'default' : 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      return new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
    }
  }

  private getGpuRendererName(gl: WebGL2RenderingContext): string {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const unmasked = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked) return unmasked;
      }
      const fallback = gl.getParameter(gl.RENDERER);
      return typeof fallback === 'string' ? fallback : '';
    } catch {
      return '';
    }
  }

  /**
   * Precisely identifies low-end or black-screen-prone mobile GPUs while keeping
   * flagship devices (Adreno 650+/7xx/8xx, Immortalis/Mali-G710+, Apple GPU, Desktop) untouched.
   */
  private detectLowEndMobileGpu(isHuaweiWebView: boolean, isLowMemMobile: boolean): boolean {
    const gl = this.renderer.getContext();
    if (!gl || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      return true;
    }

    const gpuName = this.getGpuRendererName(gl);
    // Entry/mid-tier Adreno 3xx/4xx/5xx/60x~64x (including letter-suffixed models like OPPO Reno 10 Adreno 642L
    // and OPPO A93 Adreno 619), older Mali-4xx/Txxx/G3x~G78, Huawei Maleoon, PowerVR, and software renderers
    const isKnownLowEndGpu =
      /Adreno\s*(?:\(TM\)\s*)?(?:[345]\d\d|6[0-4]\d[a-z]?)\b/i.test(gpuName) ||
      /Mali-(?:4\d\d|T\d+|G[356]\d|G7[1-8])\b/i.test(gpuName) ||
      /Maleoon|PowerVR|Imagination|SwiftShader|llvmpipe|Subzero/i.test(gpuName);

    if (isKnownLowEndGpu) return true;
    // Huawei WebViews that mask GPU renderer info are treated conservatively to prevent silent FBO black screens
    if (isHuaweiWebView && (!gpuName || !/Adreno\s*(?:\(TM\)\s*)?(?:6[5-9]\d|[78]\d\d)/i.test(gpuName))) {
      return true;
    }
    return isLowMemMobile;
  }

  /**
   * Probes whether the active WebGL context truly supports rendering into a HalfFloat (RGBA16F)
   * color attachment. Returns false on mobile GPUs/WebViews where UnrealBloomPass/PMREM FBOs
   * would otherwise fail with FRAMEBUFFER_INCOMPLETE_ATTACHMENT and render a black screen.
   */
  private probeHalfFloatRenderTargetSupport(): boolean {
    const gl = this.renderer.getContext();
    if (!gl || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      return false;
    }

    const hasColorBufferFloat = Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );
    if (!hasColorBufferFloat) return false;

    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      return false;
    }

    let complete = false;
    try {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        gl.clearColor(0.5, 0.5, 0.5, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        complete = gl.getError() === gl.NO_ERROR;
      }
    } catch {
      complete = false;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.bindTexture(gl.TEXTURE_2D, prevTex);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
    }

    return complete;
  }

  public isLowEndGpu(): boolean {
    return this.lowEndGpu;
  }

  public setQualityTier(tier: QualityTier): void {
    this.bloomEnabled = this.bloomSupported && tier !== 'eco';
    if (this.bloomPass) {
      this.bloomPass.enabled = this.bloomEnabled;
    }
    this.applyQualityPixelRatio(tier);
    this.handleResize(true);
  }

  public setForcedLandscape(forced: boolean): void {
    if (this.forcedLandscape === forced) return;
    this.forcedLandscape = forced;
    window.requestAnimationFrame(() => {
      if (!this.disposed) this.handleResize(true);
    });
  }

  public setCameraLocked(locked: boolean): void {
    this.cameraLocked = locked;
    this.controls.enabled = !locked && !this.isSpinDragging && this.pointerDownPart === null;
    if (locked) {
      this.director.onUserInteract();
      this.renderer.domElement.style.cursor = 'default';
    } else {
      this.renderer.domElement.style.cursor = 'grab';
    }
  }

  public projectSlotToViewport(): { x: number; y: number } {
    const rect = rectToStageRect(this.renderer.domElement.getBoundingClientRect(), this.forcedLandscape);
    const worldPos = this.driver.getSlotWorldPosition();
    const projected = worldPos.project(this.camera);
    return {
      x: rect.left + (projected.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height,
    };
  }

  public getSlotOverlayInfo(): { x: number; y: number; tiltDeg: number } {
    const pos = this.projectSlotToViewport();
    const tiltDeg = -THREE.MathUtils.radToDeg(this.driver.getTiltZ());
    return { x: pos.x, y: pos.y, tiltDeg };
  }

  public setDriverState(phase: DriverPhase, capsem: CapsemItem | null, chargeStep = 0): void {
    if (this.pointerDownPart === 'top') this.cancelTopPress();
    this.driver.setState(phase, capsem, chargeStep);
    // Tone-map the white lacquer after bloom so highlights retain their detail.
    // Preserve the original output path and exposure on all other rigs.
    const isHeartTransformed =
      capsem?.id === 'heart_of_impact' &&
      (phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready');
    const pearl =
      capsem?.id === 'agent' ||
      capsem?.modelType === 'nox' ||
      capsem?.modelType === 'knight_invoker' ||
      isHeartTransformed;
    if (this.pearlOutput) {
      this.pearlOutput.enabled = pearl;
    }
    this.renderer.toneMappingExposure =
      capsem?.modelType === 'nox' || capsem?.modelType === 'knight_invoker'
        ? 0.78
        : pearl
          ? 0.66
          : 1.06;
    if (this.bloomPass) {
      this.bloomPass.threshold = pearl ? 1.55 : 0.92;
    }
    const colorHex = capsem ? capsem.ledColor : '#18d4c4';
    this.fx.setThemeColor(colorHex);
    this.rimLightRight.color.set(colorHex);
    this.backdropMat.uniforms.uAccent.value.set(colorHex);
  }

  public setOrientation(mode: BeltOrientation): void {
    this.driver.setOrientation(mode);
    const minDist = this.computeMinFramingDistance();
    if (this.camera.position.length() < minDist) {
      this.director.moveToPreset('front', minDist);
    }
  }

  public transitionToCapsem(capsem: CapsemItem, onSwap: () => void): void {
    this.fx.startFormTransition({
      colorA: capsem.ledColor,
      colorB: capsem.accentColor,
      currentFade: this.driver.getCurrentFade(),
      onMidpointSwap: onSwap,
      onFadeUpdate: (fade) => this.driver.applyRigFade(fade),
    });
  }

  public triggerBurstVfx(kind: BurstKind, capsem: CapsemItem, direction: 1 | -1 = -1): void {
    this.fx.triggerBurst(kind, capsem.ledColor, capsem.accentColor, capsem.pixelAnim, direction);
    this.signatureFx.triggerSignature(kind, capsem, direction);
  }

  public syncFinisherAudioDuration(totalDurationSec: number): void {
    this.signatureFx.syncFinisherAudioDuration(totalDurationSec);
  }

  public onFinisherAudioEnded(): void {
    this.signatureFx.onFinisherAudioEnded();
  }

  public cancelFinisherVfx(): void {
    this.signatureFx.cancelFinisher();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.director.moveToPreset(preset, this.computeMinFramingDistance());
  }

  public triggerCinematicEvent(
    event: 'insert' | 'lever' | 'henshin' | 'ability' | 'finisher' | 'superFinisher' | 'release',
    capsem?: CapsemItem | null
  ): void {
    if (this.cameraLocked) return;
    this.director.triggerEventShot(event, this.computeMinFramingDistance(), capsem);
  }

  private hasActiveCapsemOnBelt(): boolean {
    return (
      this.driver.isNoxActive() ||
      this.driver.isExdreamActive() ||
      this.driver.isLordInvokerActive() ||
      this.driver.isBreakamDawnActive() ||
      this.driver.dualmareMesh.group.visible ||
      this.driver.capsemMesh.group.visible
    );
  }

  private raycastInteractive(stageX: number, stageY: number, isTouch = false): DriverPart | null {
    const rect = rectToStageRect(this.renderer.domElement.getBoundingClientRect(), this.forcedLandscape);
    this.pointerNdc.x = ((stageX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.pointerNdc.y = -((stageY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets: THREE.Object3D[] = this.driver.isNoxActive()
      ? [
          this.driver.noxModel.releaseHitMesh,
          this.driver.noxModel.rotorHitMesh,
        ]
      : this.driver.isExdreamActive()
        ? [
            this.driver.exdreamModel.leverHitMesh,
            this.driver.exdreamModel.releaseHitMesh,
            this.driver.exdreamModel.turbineHitMesh,
          ]
        : this.driver.isLordInvokerActive()
          ? [
              this.driver.lordInvokerModel.leverHitMesh,
              this.driver.lordInvokerModel.releaseHitMesh,
              this.driver.lordInvokerModel.capsemMesh.hitMesh,
            ]
          : this.driver.isBreakamDawnActive()
            ? [
                this.driver.breakamDawnModel.leverHitMesh,
                this.driver.breakamDawnModel.releaseHitMesh,
                this.driver.breakamDawnModel.capsemMesh.hitMesh,
              ]
            : this.driver.isDualmareActive()
              ? [this.driver.dualmareMesh.buttonHitMesh, this.driver.releaseHitMesh]
              : [this.driver.leverHitMesh, this.driver.releaseHitMesh];

    if (
      !this.driver.isExdreamActive() &&
      !this.driver.isNoxActive() &&
      !this.driver.isLordInvokerActive() &&
      !this.driver.isBreakamDawnActive()
    ) {
      if (this.driver.isDualmareActive()) {
        if (this.driver.canSpinDualmare()) targets.push(this.driver.dualmareMesh.fanHitMesh);
      } else if (this.driver.capsemMesh.group.visible) {
        targets.push(this.driver.capsemMesh.hitMesh);
      }
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.interactive as DriverPart) ?? null;
    }

    // Generous touch hit-zone around the central Capsem so mobile users can swipe-spin effortlessly!
    if (isTouch && !this.driver.isDualmareActive() && this.hasActiveCapsemOnBelt()) {
      const slot = this.projectSlotToViewport();
      const dist = Math.hypot(stageX - slot.x, stageY - slot.y);
      const touchRadius = Math.max(66, Math.min(rect.width, rect.height) * 0.17);
      if (dist <= touchRadius) {
        return 'capsem';
      }
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    const pt = clientToStagePoint(e.clientX, e.clientY, this.forcedLandscape);
    const isTouch = e.pointerType === 'touch';
    const part = this.raycastInteractive(pt.x, pt.y, isTouch);
    this.pointerDownPart = part;
    this.pointerDownPos = { x: pt.x, y: pt.y };
    this.leverDragTriggered = false;

    if (part === 'capsem') {
      // Intercept BEFORE OrbitControls (same DOM element) so dragging the 3D Capsem always spins it cleanly!
      e.stopImmediatePropagation();
      this.isSpinDragging = true;
      this.spinDragStartX = pt.x;
      this.spinDragStartY = pt.y;
      this.spinDragStartTime = performance.now();
      this.spinDragAccum = 0;
      this.spinDragSigned = 0;
      this.spinDragTriggered = false;
      this.controls.enabled = false;
      this.callbacks.onSpinDragStateChange?.(true);
    } else if (part === 'lever' || part === 'top' || part === 'release') {
      if (part === 'top') this.topPressedAt = performance.now();
      // Intercept BEFORE OrbitControls so clicking/flicking 3D belt buttons never triggers OrbitControls 'start'
      // (which would otherwise cancel CinematicDirector's finisher camera choreography!)
      e.stopImmediatePropagation();
      this.controls.enabled = false;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const pt = clientToStagePoint(e.clientX, e.clientY, this.forcedLandscape);

    if (this.isSpinDragging) {
      const dx = pt.x - this.spinDragStartX;
      const dy = pt.y - this.spinDragStartY;
      this.spinDragStartX = pt.x;
      this.spinDragStartY = pt.y;

      // Project screen drag onto the belt's tilted local X axis (so diagonal swipes feel 1:1 natural!)
      const tilt = this.driver.getTiltZ();
      const localDelta = dx * Math.cos(tilt) - dy * Math.sin(tilt);
      this.spinDragAccum += Math.abs(localDelta);
      this.spinDragSigned += localDelta;

      // Rotate Capsem, Dualmare 3-blade fan, Exdream 28-blade Nepnos turbine, DX NOX 360° rotor, Lord Invoker, or Breakam Dawn
      if (this.driver.isNoxActive()) {
        this.driver.noxModel.applyManualDragDelta(localDelta * 0.042);
      } else if (this.driver.isExdreamActive()) {
        this.driver.exdreamModel.applyManualDragDelta(localDelta * 0.042);
      } else if (this.driver.isLordInvokerActive()) {
        this.driver.lordInvokerModel.applyManualDragDelta(localDelta * 0.036);
      } else if (this.driver.isBreakamDawnActive()) {
        this.driver.breakamDawnModel.applyManualDragDelta(localDelta * 0.036);
      } else if (this.driver.isDualmareActive()) {
        this.driver.dualmareMesh.applyManualDragDelta(localDelta * 0.042);
      } else {
        this.driver.capsemMesh.applyManualDragDelta(localDelta * 0.034);
      }
      this.fx.triggerDragShimmer(localDelta);

      const triggerThreshold = e.pointerType === 'touch' ? 28 : 34;
      if (!this.spinDragTriggered && this.spinDragAccum > triggerThreshold) {
        this.spinDragTriggered = true;
        const dir: 1 | -1 = this.spinDragSigned >= 0 ? 1 : -1;
        const elapsedMs = Math.max(performance.now() - this.spinDragStartTime, 24);
        const speedPxPerMs = this.spinDragAccum / elapsedMs;
        const strength = THREE.MathUtils.clamp(0.95 + speedPxPerMs * 0.45, 0.95, 1.65);
        this.callbacks.onCapsemSpinTrigger(strength, dir);
      }
      return;
    }

    // Touch downward flick on lever triggers lever press smoothly
    if (this.pointerDownPart === 'lever' && e.pointerType === 'touch' && !this.leverDragTriggered) {
      const dy = pt.y - this.pointerDownPos.y;
      if (dy > 22) {
        this.leverDragTriggered = true;
        this.callbacks.onLeverClick();
      }
      return;
    }

    // Lightweight hover cursor feedback on desktop
    if (e.pointerType === 'mouse') {
      const part = this.raycastInteractive(pt.x, pt.y, false);
      this.renderer.domElement.style.cursor =
        part === 'capsem' ? 'ew-resize' : part ? 'pointer' : this.cameraLocked ? 'default' : 'grab';
      this.callbacks.onHoverPartChange?.(part);
    }
  };

  private cancelTopPress = (): void => {
    if (this.pointerDownPart !== 'top') return;
    this.pointerDownPart = null;
    this.controls.enabled = !this.cameraLocked;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const pt = clientToStagePoint(e.clientX, e.clientY, this.forcedLandscape);

    if (this.isSpinDragging) {
      this.isSpinDragging = false;
      this.controls.enabled = !this.cameraLocked;
      this.callbacks.onSpinDragStateChange?.(false);
      // Treat a quick tap directly on the Capsem as a spin click too!
      const moveDist = Math.hypot(pt.x - this.pointerDownPos.x, pt.y - this.pointerDownPos.y);
      if (!this.spinDragTriggered && moveDist < 12) {
        this.callbacks.onCapsemSpinTrigger(1.0, -1);
      }
      this.pointerDownPart = null;
      return;
    }

    if (this.pointerDownPart === 'top') {
      this.cancelTopPress();
      if (Math.hypot(pt.x - this.pointerDownPos.x, pt.y - this.pointerDownPos.y) < 16) {
        this.callbacks.onTopButtonClick(performance.now() - this.topPressedAt);
      }
      return;
    }

    if (this.pointerDownPart === 'lever') {
      this.controls.enabled = !this.cameraLocked;
      const moveDist = Math.hypot(pt.x - this.pointerDownPos.x, pt.y - this.pointerDownPos.y);
      if (!this.leverDragTriggered && moveDist < 16) {
        this.callbacks.onLeverClick();
      }
      this.pointerDownPart = null;
      return;
    }

    if (this.pointerDownPart === 'release') {
      this.controls.enabled = !this.cameraLocked;
      const moveDist = Math.hypot(pt.x - this.pointerDownPos.x, pt.y - this.pointerDownPos.y);
      if (moveDist < 14) {
        this.callbacks.onReleaseClick();
      }
      this.pointerDownPart = null;
      return;
    }

    // Double-tap on empty stage resets camera smoothly to front preset (disabled while camera is locked)
    if (!this.cameraLocked && e.pointerType === 'touch' && this.pointerDownPart === null) {
      const moveDist = Math.hypot(pt.x - this.pointerDownPos.x, pt.y - this.pointerDownPos.y);
      if (moveDist < 12) {
        const now = performance.now();
        const sinceLast = now - this.lastEmptyTapTime;
        const tapDist = Math.hypot(pt.x - this.lastEmptyTapPos.x, pt.y - this.lastEmptyTapPos.y);
        if (sinceLast < 320 && tapDist < 42) {
          this.setCameraPreset('front');
          this.lastEmptyTapTime = 0;
        } else {
          this.lastEmptyTapTime = now;
          this.lastEmptyTapPos = { x: pt.x, y: pt.y };
        }
      }
    }
    this.pointerDownPart = null;
  };

  /**
   * Soft-keyboard height-only resize guard (per kamen-rider-driver-dev 5-point hardening):
   * When an <input> has focus and width has not changed, skip camera aspect/distance reset
   * so opening the mobile soft keyboard never violently zooms the 3D belt.
   */
  public handleResize = (force: boolean | Event = false): void => {
    const isForced = force === true;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);

    const activeTag = document.activeElement?.tagName;
    const isInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
    if (!isForced && isInputFocused && Math.abs(width - this.lastWidth) < 2) {
      return;
    }

    this.lastWidth = width;
    this.lastHeight = height;
    const aspect = width / height;
    const orientationChanged = (this.camera.aspect < 1) !== (aspect < 1);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);

    const minDist = this.computeMinFramingDistance(aspect);
    this.controls.maxDistance = Math.max(46, minDist * 1.45);
    // A portrait camera is much farther away. Retire its shot when the stage rotates.
    if (orientationChanged) this.director.moveToPreset('front', minDist);
    if (this.camera.position.distanceTo(this.controls.target) < minDist) {
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.camera.position.copy(this.controls.target).add(dir.multiplyScalar(minDist));
    }
  };

  private animate = (now: number): void => {
    if (this.disposed || this.contextLost) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const audio = soundEngine.getAudioEnergy();
    // Advance camera director & OrbitControls BEFORE camera-locked VFX (ZzzFinisherFX) for zero 1-frame lag!
    this.director.update(dt, this.camera, this.controls.target);
    this.controls.update();

    this.driver.update(dt, audio);
    this.fx.update(dt, audio);
    this.signatureFx.update(dt, this.camera, audio);

    // Subtle audio-reactive + VFX impact-synced bloom, rim lighting & dramatic finisher backdrop dimming
    const impactBoost = this.signatureFx.getImpactBoost();
    const dimFactor = this.signatureFx.getFinisherDimFactor();
    this.backdropMat.uniforms.uDim.value = dimFactor;
    if (this.bloomEnabled && this.bloomPass) {
      this.bloomPass.strength = Math.min(0.58, 0.34 + audio.overall * 0.14 + impactBoost * 0.18 + dimFactor * 0.06);
    }
    this.rimLightLeft.intensity = 1.05 + audio.mid * 0.75 + impactBoost * 0.55 + dimFactor * 0.35;
    this.rimLightRight.intensity = 0.9 + audio.bass * 0.85 + impactBoost * 0.85 + dimFactor * 0.55;

    if (this.bloomEnabled && this.composer) {
      try {
        this.composer.render();
      } catch {
        this.bloomEnabled = false;
        if (this.bloomPass) this.bloomPass.enabled = false;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    for (const id of this.precompileTimers) {
      window.clearTimeout(id);
    }
    this.precompileTimers = [];
    this.resizeObserver?.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown, true);
    dom.removeEventListener('webglcontextlost', this.handleContextLost, false);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.cancelTopPress);
    window.removeEventListener('blur', this.cancelTopPress);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.pmremEnvTex?.dispose();
    this.backdropMat.dispose();
    this.bloomPass?.dispose();
    this.pearlOutput?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
