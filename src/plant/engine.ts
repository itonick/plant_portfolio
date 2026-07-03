import * as THREE from 'three';
import type { ThemeConfig } from '../config';
import { genPlant } from './genPlant';
import {
  SEED_VERT,
  SEED_FRAG,
  LINE_VERT,
  LINE_FRAG,
  DOT_VERT,
  DOT_FRAG,
  FLOWER_VERT,
  FLOWER_FRAG,
  SPORE_VERT,
  SPORE_FRAG,
} from './shaders';

export interface EngineOptions {
  /** Stop ambient rotation/spores; scroll-driven growth stays. */
  reducedMotion: boolean;
  /** 110 on desktop, fewer on small screens. */
  sporeCount: number;
  /** devicePixelRatio cap (1.5 desktop / lower on mobile). */
  maxDpr: number;
}

const BG = 0x050806;

/**
 * Fixed full-viewport WebGL background: the seed orb, the growing plant
 * (lines / particles / wire), bloom sprites, and drifting spores.
 * Everything is driven by the smoothed scroll progress passed to render().
 */
export class PlantEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private uni!: Record<string, THREE.IUniform>;
  private seed!: THREE.Mesh;
  private group!: THREE.Group;
  private lines!: THREE.LineSegments;
  private dots!: THREE.Points;
  private flowers!: THREE.Points;
  private spores!: THREE.Points;

  constructor(
    host: HTMLElement,
    private config: ThemeConfig,
    private opts: EngineOptions,
  ) {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      // No WebGL: leave the solid background; the content stays readable.
      return;
    }
    this.renderer = renderer;

    const dpr = Math.min(opts.maxDpr, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(BG, 1);
    host.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.resize();

    this.uni = {
      uT: { value: 0 },
      uP: { value: 0 },
      uFade: { value: 0 },
      uGlow: { value: config.glow },
      uWire: { value: config.plantStyle === 'wire' ? 1 : 0 },
      uDpr: { value: dpr },
      uAccent: { value: new THREE.Color(config.accent) },
    };

    this.buildSeed();
    this.buildPlant();
    this.buildSpores();
  }

  get available(): boolean {
    return this.renderer !== null;
  }

  private buildSeed(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni,
      vertexShader: SEED_VERT,
      fragmentShader: SEED_FRAG,
    });
    this.seed = new THREE.Mesh(new THREE.SphereGeometry(1.05, 96, 96), mat);
    this.scene.add(this.seed);
  }

  private buildPlant(): void {
    const { segs, tips } = genPlant();
    this.group = new THREE.Group();
    this.scene.add(this.group);

    // growth lines (filament / wire styles)
    const lPos = new Float32Array(segs.length * 6);
    const lT = new Float32Array(segs.length * 2);
    const lA = new Float32Array(segs.length * 2);
    segs.forEach((s, i) => {
      lPos.set([s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2]], i * 6);
      lT[i * 2] = s.t0;
      lT[i * 2 + 1] = s.t1;
      const al = (s.kind === 'root' ? 0.4 : 0.9) * (1 - s.depth * 0.14);
      lA[i * 2] = al;
      lA[i * 2 + 1] = al;
    });
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    lGeo.setAttribute('aT', new THREE.BufferAttribute(lT, 1));
    lGeo.setAttribute('aA', new THREE.BufferAttribute(lA, 1));
    this.lines = new THREE.LineSegments(lGeo, this.additiveMaterial(LINE_VERT, LINE_FRAG));
    this.group.add(this.lines);

    // particle style: points sampled every 0.05 world units along the skeleton
    const pts: { p: number[]; t: number; sd: number }[] = [];
    segs.forEach((s) => {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]);
      const n = Math.max(2, Math.round(len / 0.05));
      for (let j = 0; j <= n; j++) {
        const q = j / n;
        pts.push({
          p: [
            s.a[0] + (s.b[0] - s.a[0]) * q,
            s.a[1] + (s.b[1] - s.a[1]) * q,
            s.a[2] + (s.b[2] - s.a[2]) * q,
          ],
          t: s.t0 + (s.t1 - s.t0) * q,
          sd: Math.random(),
        });
      }
    });
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap((o) => o.p)), 3));
    pGeo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(pts.map((o) => o.t)), 1));
    pGeo.setAttribute('aSd', new THREE.BufferAttribute(new Float32Array(pts.map((o) => o.sd)), 1));
    this.dots = new THREE.Points(pGeo, this.additiveMaterial(DOT_VERT, DOT_FRAG));
    this.group.add(this.dots);

    // buds & blooms at branch nodes/tips
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tips.flatMap((o) => o.p)), 3));
    fGeo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(tips.map((o) => o.t)), 1));
    fGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(tips.map((o) => o.s)), 1));
    fGeo.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(tips.map((o) => o.h)), 1));
    this.flowers = new THREE.Points(fGeo, this.additiveMaterial(FLOWER_VERT, FLOWER_FRAG));
    this.group.add(this.flowers);
  }

  private buildSpores(): void {
    const h = (n: number) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    const count = this.opts.reducedMotion ? 0 : this.opts.sporeCount;
    const sp: number[] = [];
    const st: number[] = [];
    const sd: number[] = [];
    for (let i = 0; i < count; i++) {
      sp.push((h(i * 3.1) - 0.5) * 9, (h(i * 7.7) - 0.5) * 7, (h(i * 5.3) - 0.5) * 6);
      st.push(0.08 + h(i * 9.7) * 0.3);
      sd.push(h(i * 13.3));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3));
    geo.setAttribute('aSp', new THREE.BufferAttribute(new Float32Array(st), 1));
    geo.setAttribute('aSd', new THREE.BufferAttribute(new Float32Array(sd), 1));
    this.spores = new THREE.Points(geo, this.additiveMaterial(SPORE_VERT, SPORE_FRAG));
    this.spores.visible = count > 0;
    this.scene.add(this.spores);
  }

  private additiveMaterial(vertexShader: string, fragmentShader: string): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: this.uni,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  resize(): void {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * @param t seconds since start (clamped ≥ 0)
   * @param p smoothed scroll progress 0..1 — the single source of truth
   */
  render(t: number, p: number): void {
    if (!this.renderer) return;
    const { reducedMotion } = this.opts;
    const tAmbient = reducedMotion ? 0 : t;

    const smooth = (v: number) => {
      const c = Math.min(1, Math.max(0, v));
      return c * c * (3 - 2 * c);
    };

    const U = this.uni;
    U.uT.value = tAmbient;
    U.uP.value = p;
    U.uFade.value = smooth((p - 0.07) / 0.16);

    const style = this.config.plantStyle;
    this.lines.visible = style !== 'particle';
    this.dots.visible = style === 'particle';

    this.seed.visible = (U.uFade.value as number) < 0.99;
    this.seed.rotation.y = tAmbient * 0.1;
    this.seed.rotation.z = 0.2;
    const sc = 1 - (U.uFade.value as number) * 0.6;
    this.seed.scale.set(sc, sc, sc);

    this.group.rotation.y = tAmbient * 0.06 + p * 1.9;
    this.camera.position.set(0, 0.3 + p * 0.8, 4.3 + p * 3.2);
    this.camera.lookAt(0, 0.1 + p * 0.9, 0);

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (!this.renderer) return;
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.renderer = null;
  }
}
