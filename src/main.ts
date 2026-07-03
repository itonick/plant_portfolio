import './style.css';
import { readConfig } from './config';
import { PlantEngine } from './plant/engine';

interface Stage {
  p: number;
  no: string;
  en: string;
  jp: string;
}

// growth-stage thresholds (handoff: Interactions & Behavior)
const STAGES: Stage[] = [
  { p: 0.0, no: '00', en: 'SEED', jp: '種' },
  { p: 0.1, no: '01', en: 'GERMINATION', jp: '発芽' },
  { p: 0.28, no: '02', en: 'STEM', jp: '茎' },
  { p: 0.5, no: '03', en: 'BRANCH', jp: '枝' },
  { p: 0.74, no: '04', en: 'BUD', jp: '蕾' },
  { p: 0.9, no: '05', en: 'BLOOM', jp: '開花' },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const config = readConfig();
// share the accent with every DOM accent surface via --pf-accent
document.body.style.setProperty('--pf-accent', config.accent);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const smallScreen = window.innerWidth < 640;

const host = document.getElementById('stage')!;
const engine = new PlantEngine(host, config, {
  reducedMotion,
  sporeCount: smallScreen ? 60 : 110,
  maxDpr: smallScreen ? 1.25 : 1.5,
});

// ---- HUD ----
const stageJpEl = document.getElementById('stage-jp')!;
const stageEnEl = document.getElementById('stage-en')!;
const pctEl = document.getElementById('growth-pct')!;
const barEl = document.getElementById('progress-fill')!;
let currentStage = 0;

function updateHud(p: number): void {
  let si = 0;
  for (let i = 0; i < STAGES.length; i++) if (p >= STAGES[i].p) si = i;
  if (si !== currentStage) {
    currentStage = si;
    const st = STAGES[si];
    stageJpEl.textContent = st.jp;
    stageEnEl.textContent = `${st.no} — ${st.en}`;
  }
  pctEl.textContent = ('00' + Math.round(p * 100)).slice(-3) + '%';
  barEl.style.transform = `scaleX(${p})`;
}

// ---- Section reveal ----
// rAF + getBoundingClientRect instead of IntersectionObserver: the handoff
// notes IO can fail to fire inside iframe embeds.
let revealEls = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
if (reducedMotion) {
  revealEls = [];
} else {
  for (const el of revealEls) {
    el.style.opacity = '0';
    el.style.transform = 'translateY(36px)';
    el.style.transition =
      'opacity 1.1s cubic-bezier(.22,.6,.2,1), transform 1.1s cubic-bezier(.22,.6,.2,1)';
  }
}

function checkReveals(): void {
  if (!revealEls.length) return;
  const vh = window.innerHeight;
  revealEls = revealEls.filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < vh * 0.85 && r.bottom > 0) {
      el.style.opacity = '1';
      el.style.transform = 'none';
      return false;
    }
    return true;
  });
}

// ---- Scroll progress: raw target + exp smoothing (coefficient 0.07) ----
let target = 0;
let disp = 0;

function onScroll(): void {
  const d = document.documentElement;
  const m = d.scrollHeight - window.innerHeight;
  target = m > 0 ? clamp01(window.scrollY / m) : 0;
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => engine.resize());
onScroll();
disp = target;

const tStart = performance.now();

function frame(now: number): void {
  // first rAF timestamp can precede tStart; clamp to avoid negative time
  const t = Math.max(0, (now - tStart) / 1000);
  disp += (target - disp) * 0.07;
  updateHud(disp);
  checkReveals();
  engine.render(t, disp);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
