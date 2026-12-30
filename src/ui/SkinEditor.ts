import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { Settings } from '../engine/Settings';
import { AssetLoader, WEAPON_FP_MODEL_KEY } from '../engine/AssetLoader';
import { WEAPONS, WEAPON_LIST, weaponCategory, type WeaponId } from '../weapons/WeaponDefs';
import { buildWeaponRig } from '../weapons/WeaponModels';
import { applySkin, SKIN_COLORS, SKIN_PATTERNS, SKIN_STICKERS, type WeaponSkin } from '../weapons/Skins';

const DEFAULT_SKIN: WeaponSkin = { c1: '#1f2329', c2: '#c8a55a', p: 'camo', st: '' };
const PAINTABLE = WEAPON_LIST.filter(w => !['zeus', 'frag', 'flash', 'smoke'].includes(w));

/** Paint shop: pick a gun, two colours, a pattern and a sticker, with a turning 3D preview. */
export class SkinEditor {
  readonly root: HTMLDivElement;
  private id: WeaponId = 'ak47';
  private skin: WeaponSkin = { ...DEFAULT_SKIN };
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
  private model: THREE.Object3D | null = null;
  private spin = 0;
  private drag: { x: number; s: number } | null = null;
  private raf = 0;
  private onClose: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'skin-editor hidden';
    parent.appendChild(this.root);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x302820, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-2, 3, 2); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 1.4); rim.position.set(2, 1, -3); this.scene.add(rim);
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      AudioEngine.unlock(); AudioEngine.playUiClick();
      const act = el.dataset.act!, v = el.dataset.v ?? '';
      if (act === 'gun') { this.id = v as WeaponId; this.skin = { ...(Settings.data.skins[this.id] ?? DEFAULT_SKIN) }; this.loadModel(); }
      else if (act === 'c1') this.skin.c1 = v;
      else if (act === 'c2') this.skin.c2 = v;
      else if (act === 'pat') this.skin.p = v as WeaponSkin['p'];
      else if (act === 'st') this.skin.st = v;
      else if (act === 'reset') { this.save(undefined); this.skin = { ...DEFAULT_SKIN }; this.loadModel(); this.render(); return; }
      else if (act === 'save') { this.save({ ...this.skin }); this.flash('SAVED'); this.render(); return; }
      else if (act === 'close') { this.close(); return; }
      this.refreshPaint();
      this.render();
    });
  }

  open(onClose: () => void, start?: WeaponId) {
    this.onClose = onClose;
    if (start && PAINTABLE.includes(start)) this.id = start;
    this.skin = { ...(Settings.data.skins[this.id] ?? DEFAULT_SKIN) };
    this.root.classList.remove('hidden');
    this.render();
    this.loadModel();
    const loop = () => { this.raf = requestAnimationFrame(loop); this.draw(); };
    this.raf = requestAnimationFrame(loop);
  }

  close() {
    cancelAnimationFrame(this.raf);
    this.root.classList.add('hidden');
    this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.renderer = null;
    this.onClose?.();
  }

  private save(s: WeaponSkin | undefined) {
    const skins = { ...Settings.data.skins };
    if (s) skins[this.id] = s; else delete skins[this.id];
    Settings.update({ skins });
  }

  private flash(text: string) {
    const b = this.root.querySelector('.sk-save');
    if (b) { b.textContent = text; setTimeout(() => this.render(), 900); }
  }

  private loadModel() {
    const key = WEAPON_FP_MODEL_KEY[this.id];
    const build = () => {
      if (this.model) this.scene.remove(this.model);
      const rig = buildWeaponRig(this.id);
      rig.root.traverse(o => { if (o.userData.procArm) o.visible = false; });
      rig.flashMesh.visible = false;
      if (rig.alt) rig.alt.flashMesh.visible = false;
      const holder = new THREE.Group();
      holder.add(rig.root);
      // Centre and fit the gun in the preview
      const box = new THREE.Box3();
      rig.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && o.visible && !o.userData.procArm && !(m.material as THREE.Material).transparent) box.expandByObject(m); });
      const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      rig.root.position.sub(c);
      holder.scale.setScalar(1.65 / Math.max(size.x, size.y, size.z, 0.01));
      this.model = holder;
      this.scene.add(holder);
      this.refreshPaint();
    };
    if (key && !AssetLoader.isSettled(key)) { build(); AssetLoader.preloadAll(undefined, [key]).then(() => { if (this.root.classList.contains('hidden')) return; build(); }); }
    else build();
  }

  private refreshPaint() {
    if (!this.model) return;
    this.model.children[0].userData.skinKey = undefined;
    applySkin(this.model.children[0], this.skin, !WEAPONS[this.id].akimbo);
  }

  private draw() {
    const cv = this.root.querySelector('.sk-view') as HTMLCanvasElement | null;
    if (!cv) return;
    if (!this.renderer || this.renderer.domElement !== cv) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (cv.width !== Math.round(w * this.renderer.getPixelRatio()) || cv.height !== Math.round(h * this.renderer.getPixelRatio()))) {
      this.renderer.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    }
    if (!this.drag) this.spin += 0.006;
    if (this.model) { this.model.rotation.y = Math.PI / 2 + Math.sin(this.spin) * 0.9 + (this.drag ? 0 : 0); this.model.rotation.x = 0.12; }
    this.cam.position.set(0, 0.1, 2.1); this.cam.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.cam);
  }

  private render() {
    const sk = this.skin;
    const owned = (id: WeaponId) => !!Settings.data.skins[id];
    const sw = (act: string, cur: string) => SKIN_COLORS.map(c => `<button type="button" class="sk-sw ${c === cur ? 'on' : ''}" data-act="${act}" data-v="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
    this.root.innerHTML = `
      <div class="sk-card">
        <div class="sk-head"><b>WEAPON SKINS</b><span>${WEAPONS[this.id].name}</span><button type="button" class="sk-x" data-act="close" aria-label="Close">✕</button></div>
        <div class="sk-body">
          <div class="sk-left">
            <canvas class="sk-view"></canvas>
            <div class="sk-guns">${PAINTABLE.map(id => `<button type="button" class="sk-gun ${id === this.id ? 'on' : ''} ${owned(id) ? 'painted' : ''}" data-act="gun" data-v="${id}">${WEAPONS[id].shortName}</button>`).join('')}</div>
          </div>
          <div class="sk-right">
            <label>MAIN COLOUR</label><div class="sk-row">${sw('c1', sk.c1)}</div>
            <label>SECOND COLOUR</label><div class="sk-row">${sw('c2', sk.c2)}</div>
            <label>PATTERN</label><div class="sk-row">${SKIN_PATTERNS.map(p => `<button type="button" class="sk-chip ${p.id === sk.p ? 'on' : ''}" data-act="pat" data-v="${p.id}">${p.label}</button>`).join('')}</div>
            <label>STICKER</label><div class="sk-row">${SKIN_STICKERS.map(s => `<button type="button" class="sk-chip sk-st ${s === (sk.st ?? '') ? 'on' : ''}" data-act="st" data-v="${s}">${s || '∅'}</button>`).join('')}</div>
            <div class="sk-actions"><button type="button" class="sk-reset" data-act="reset">FACTORY</button><button type="button" class="sk-save" data-act="save">SAVE SKIN</button></div>
          </div>
        </div>
      </div>`;
    const cv = this.root.querySelector('.sk-view') as HTMLCanvasElement;
    cv.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, s: this.spin }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (this.drag) this.spin = this.drag.s + (e.clientX - this.drag.x) * 0.01; });
    cv.addEventListener('pointerup', () => { this.drag = null; });
    if (this.renderer) { this.renderer.dispose(); this.renderer = null; }
    void weaponCategory;
  }
}
