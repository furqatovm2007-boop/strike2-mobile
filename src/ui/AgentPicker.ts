import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { AGENTS } from '../characters/BlockySoldier';
import { createTacticalSoldier } from '../characters/ProceduralSoldier';

/** Sleeve colour of the first-person arms for each agent, so your hands match who you picked. */
export const AGENT_SLEEVE: Record<'ct' | 't', number[]> = {
  ct: [0x24364a, 0x1b2433, 0x3f4a33, 0x2c4766, 0x5b6470, 0x13202e],
  t: [0x3d3a33, 0x9c8559, 0x1a1714, 0x4f5e36, 0x3b3226, 0x2b2620],
};

const portraits = new Map<string, string>();

/** Head-and-shoulders picture of one agent, drawn once with the game's renderer and cached. */
function portrait(renderer: THREE.WebGLRenderer, env: THREE.Texture | null, team: 'ct' | 't', i: number): string {
  const key = `${team}${i}`;
  const hit = portraits.get(key);
  if (hit) return hit;
  const W = 180, H = 240;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3026, 1.4));
  const key1 = new THREE.DirectionalLight(0xffffff, 2.4); key1.position.set(-1.5, 3, 3); scene.add(key1);
  const rim = new THREE.DirectionalLight(team === 'ct' ? 0x7fb4ff : 0xffb46a, 2.2); rim.position.set(2, 2, -2); scene.add(rim);
  scene.environment = env;
  const s = createTacticalSoldier(team, 1000 + i);
  s.root.rotation.y = 0.35;
  s.update(0.016, 0);
  scene.add(s.root);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 20);
  // Frame from the top of the head down to the belt, whatever the soldier's height
  s.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(s.root);
  const top = box.max.y, h = top - box.min.y;
  cam.position.set(0.4, top - h * 0.25, h * 1.35);
  cam.lookAt(0, top - h * 0.36, 0);
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
  renderer.setRenderTarget(null);
  renderer.shadowMap.enabled = prevShadow;
  rt.dispose();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  portraits.set(key, url);
  return url;
}

/**
 * "Choose your agent" screen at the start of a match: the six agents of your side with their
 * pictures, a short timer, and your current agent picked if you don't choose.
 */
export class AgentPicker {
  readonly root: HTMLDivElement;
  private team: 'ct' | 't' = 'ct';
  private sel = 0;
  private left = 0;
  private timer = 0;
  private done: ((index: number) => void) | null = null;

  constructor(parent: HTMLElement, private renderer: () => THREE.WebGLRenderer, private env: () => THREE.Texture | null) {
    this.root = document.createElement('div');
    this.root.className = 'agent-picker hidden';
    parent.appendChild(this.root);
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      AudioEngine.unlock(); AudioEngine.playUiClick();
      if (el.dataset.act === 'pick') {
        this.sel = Number(el.dataset.i);
        this.root.querySelectorAll('.ap-card').forEach((c, i) => c.classList.toggle('on', i === this.sel));
        this.root.querySelector('.ap-name')!.textContent = AGENTS[this.team][this.sel].name;
      } else if (el.dataset.act === 'ready') this.finish();
    });
  }

  get visible() { return !this.root.classList.contains('hidden'); }

  open(team: 'ct' | 't', current: number, seconds: number, onDone: (index: number) => void) {
    this.team = team;
    this.sel = current % AGENTS[team].length;
    this.done = onDone;
    this.left = seconds;
    const list = AGENTS[team];
    const r = this.renderer(), env = this.env();
    this.root.innerHTML = `
      <div class="ap-card-wrap ${team}">
        <div class="ap-head">
          <div><small>${team === 'ct' ? 'COUNTER-TERRORISTS' : 'TERRORISTS'}</small><b>CHOOSE YOUR AGENT</b></div>
          <div class="ap-time"><span class="ap-sec">${seconds}</span><div class="ap-bar"><i></i></div></div>
        </div>
        <div class="ap-cards">${list.map((a, i) => `
          <button type="button" class="ap-card ${i === this.sel ? 'on' : ''}" data-act="pick" data-i="${i}">
            <img alt="" src="${portrait(r, env, team, i)}">
            <span><b>${a.name}</b><em>${a.role}</em></span>
          </button>`).join('')}
        </div>
        <div class="ap-foot"><span>Selected: <b class="ap-name">${list[this.sel].name}</b></span><button type="button" class="ap-ready" data-act="ready">READY ▶</button></div>
      </div>`;
    this.root.classList.remove('hidden');
    const bar = this.root.querySelector('.ap-bar i') as HTMLElement, sec = this.root.querySelector('.ap-sec')!;
    const total = seconds, t0 = performance.now();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.left = Math.max(0, total - (performance.now() - t0) / 1000);
      bar.style.width = `${(this.left / total) * 100}%`;
      sec.textContent = String(Math.ceil(this.left));
      if (this.left <= 0) this.finish();
    }, 100);
  }

  /** Closes without a callback (match left, menu opened). */
  cancel() {
    clearInterval(this.timer);
    this.done = null;
    this.root.classList.add('hidden');
  }

  private finish() {
    clearInterval(this.timer);
    this.root.classList.add('hidden');
    const d = this.done; this.done = null;
    d?.(this.sel);
  }
}
