import * as THREE from 'three';
import type { PhysicsWorld } from '../engine/Physics';
import type { BotRoute } from '../maps/MapBuilder';


/**
 * Tiny waypoint graph built from a map's bot patrol routes (those segments are known to be
 * walkable). Extra links join nearby waypoints of different routes when nothing blocks them.
 */
export class NavGraph {
  private nodes: THREE.Vector3[] = [];
  private links: number[][] = [];

  constructor(private physics: PhysicsWorld, routes: BotRoute[], extra: { x: number; z: number }[][] = [],
    bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }) {
    const all = [...routes.map(r => ({ pts: r.waypoints, loop: true })), ...extra.map(e => ({ pts: e, loop: false }))];
    for (const r of all) {
      const base = this.nodes.length;
      // Heights follow the walk from the previous waypoint, so a point under a bridge stays on the ground
      let prev: THREE.Vector3 | null = null;
      r.pts.forEach(w => {
        let y: number;
        if (!prev) y = physics.getGroundY(w.x, w.z, 1.2);
        else {
          y = prev.y;
          const d = Math.hypot(w.x - prev.x, w.z - prev.z), steps = Math.max(1, Math.ceil(d / 0.4));
          for (let i = 1; i <= steps; i++) {
            const f = i / steps;
            y = physics.getGroundY(prev.x + (w.x - prev.x) * f, prev.z + (w.z - prev.z) * f, y + 0.48);
          }
        }
        prev = new THREE.Vector3(w.x, y, w.z);
        this.nodes.push(prev);
        this.links.push([]);
      });
      const n = r.pts.length;
      for (let i = 0; i < (r.loop ? n : n - 1); i++) {
        const a = base + i, b = base + (i + 1) % n;
        // Only keep route legs a bot can really walk (with walls now solid for bots)
        if (a !== b && this.both(this.nodes[a], this.nodes[b])) this.link(a, b);
      }
    }
    const nRoute = this.nodes.length;
    for (let i = 0; i < nRoute; i++) {
      for (let j = i + 1; j < nRoute; j++) {
        if (this.nodes[i].distanceTo(this.nodes[j]) < 16 && this.both(this.nodes[i], this.nodes[j])) this.link(i, j);
      }
    }
    if (bounds) this.addGrid(bounds, nRoute);
    this.markMain();
  }

  /** Nodes in the biggest connected piece; little islands (crate tops, roofs) are never start or goal. */
  private main: Uint8Array = new Uint8Array(0);
  private markMain() {
    const N = this.nodes.length, comp = new Int32Array(N).fill(-1);
    let best = -1, bestN = 0;
    for (let i = 0, c = 0; i < N; i++) {
      if (comp[i] >= 0) continue;
      const st = [i]; comp[i] = c; let n = 0;
      while (st.length) { const k = st.pop()!; n++; for (const nb of this.links[k]) if (comp[nb] < 0) { comp[nb] = c; st.push(nb); } }
      if (n > bestN) { bestN = n; best = c; }
      c++;
    }
    this.main = new Uint8Array(N);
    for (let i = 0; i < N; i++) this.main[i] = comp[i] === best ? 1 : 0;
  }

  /**
   * Covers the whole floor with a walkable grid (2.5 m) built from the real walls, so bots can
   * reach any spot, not only the hand-drawn routes. Route nodes (stairs, catwalks) join it nearby.
   */
  private addGrid(b: { minX: number; maxX: number; minZ: number; maxZ: number }, nRoute: number) {
    const STEP = 2.5;
    const cols = Math.floor((b.maxX - b.minX - 2) / STEP) + 1, rows = Math.floor((b.maxZ - b.minZ - 2) / STEP) + 1;
    // Each cell can hold a node on the ground and on every raised floor above it (platforms, catwalks, stairs)
    const cells: number[][] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = b.minX + 1 + c * STEP, z = b.minZ + 1 + r * STEP;
      const levels = new Set<number>([0]);
      for (const col of this.physics.near(x, x, z, z)) {
        if (x >= col.min.x && x <= col.max.x && z >= col.min.z && z <= col.max.z && col.max.y < 9) levels.add(Math.round(col.max.y * 100) / 100);
      }
      const list: number[] = [];
      for (const y of levels) {
        if (!this.fits(x, y, z)) continue;
        list.push(this.nodes.length);
        this.nodes.push(new THREE.Vector3(x, y, z));
        this.links.push([]);
      }
      cells.push(list);
    }
    const cell = (r: number, c: number) => (r < 0 || r >= rows || c < 0 || c >= cols) ? [] : cells[r * cols + c];
    const tryLink = (a: number, bn: number) => {
      if (Math.abs(this.nodes[a].y - this.nodes[bn].y) <= 1.2 && this.both(this.nodes[a], this.nodes[bn])) this.link(a, bn);
    };
    // Straight neighbours first
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      for (const a of cell(r, c)) { for (const bn of cell(r, c + 1)) tryLink(a, bn); for (const bn of cell(r + 1, c)) tryLink(a, bn); }
    }
    // Diagonals only where both straight ways round the corner also work (no corner cutting)
    const via = (a: number, bn: number, r: number, c: number) => cell(r, c).some(m => this.links[a].includes(m) && this.links[m].includes(bn));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      for (const a of cell(r, c)) for (const dc of [1, -1]) for (const bn of cell(r + 1, c + dc)) {
        if (via(a, bn, r + 1, c) && via(a, bn, r, c + dc)) tryLink(a, bn);
      }
    }
    // Join route nodes to the nearest few grid nodes they can walk to
    for (let i = 0; i < nRoute; i++) {
      const p = this.nodes[i];
      const near: [number, number][] = [];
      for (let j = nRoute; j < this.nodes.length; j++) {
        const d = p.distanceTo(this.nodes[j]);
        if (d < 6) near.push([d, j]);
      }
      near.sort((x, y) => x[0] - y[0]);
      let k = 0;
      for (const [, j] of near) { if (k >= 4) break; if (this.both(p, this.nodes[j])) { this.link(i, j); k++; } }
    }
  }

  /** A bot-sized body standing at (x, y, z) touches no wall. */
  private fits(x: number, y: number, z: number) {
    const R = 0.35;
    for (const c of this.physics.near(x - R, x + R, z - R, z + R)) {
      if (x + R > c.min.x && x - R < c.max.x && z + R > c.min.z && z - R < c.max.z && y + 0.3 < c.max.y && y + 1.7 > c.min.y) return false;
    }
    return true;
  }

  private link(a: number, b: number) {
    if (!this.links[a].includes(b)) this.links[a].push(b);
    if (!this.links[b].includes(a)) this.links[b].push(a);
  }

  /** Links are used both ways, so the line must be walkable in both directions (no climbing up a ledge we can only drop off). */
  private both(a: THREE.Vector3, b: THREE.Vector3) { return this.clear(a, b) && this.clear(b, a); }

  /** Walkable straight line: no wall at knee or chest height and no big step. */
  clear(a: THREE.Vector3, b: THREE.Vector3) {
    if (Math.abs(a.y - b.y) > 1.2) return false;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 0.05) return true;
    const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).divideScalar(d);
    // Three rays (centre and both shoulders) so a bot's body fits past corners
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.3);
    for (const h of [0.55, 1.3]) for (const k of [0, 1, -1]) {
      const o = new THREE.Vector3(a.x + side.x * k, Math.max(a.y, b.y) + h, a.z + side.z * k);
      if (this.physics.raycast(o, dir, d)) return false;
    }
    // Walk the ground like a bot does (steps up to 0.8 m) and check we arrive at b's height
    let y = a.y;
    const steps = Math.ceil(d / 0.4);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      y = this.physics.getGroundY(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, y + 0.48);
    }
    return Math.abs(y - b.y) < 0.5;
  }

  private nearest(p: THREE.Vector3) {
    let best = -1, bd = 1e9;
    // Closest nodes first; only the first dozen get the (costly) line check
    const order = this.nodes.map((n, i) => [n.distanceTo(p) + (this.main[i] ? 0 : 1e4), i] as [number, number]).sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < Math.min(14, order.length); k++) {
      const [d, i] = order[k];
      if (this.clear(p, this.nodes[i])) { bd = d; best = i; break; }
    }
    if (best < 0) {
      // Nothing in plain sight: take the closest node on the same floor (never one on a catwalk above us)
      for (let i = 0; i < this.nodes.length; i++) {
        const d = this.nodes[i].distanceTo(p) + Math.max(0, Math.abs(this.nodes[i].y - p.y) - 0.6) * 25 + (this.main[i] ? 0 : 1e4);
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }

  /** Path of points from `from` to `to` (ends exactly at `to`). */
  path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    if (this.clear(from, to)) return [to.clone()];
    const s = this.nearest(from), g = this.nearest(to);
    if (s < 0 || g < 0) return [to.clone()];
    const dist = new Array(this.nodes.length).fill(Infinity);
    const prev = new Array(this.nodes.length).fill(-1);
    // Binary heap of [estimate, node]; stale entries are skipped when popped
    const heap: [number, number][] = [[0, s]], done = new Uint8Array(this.nodes.length);
    const push = (f: number, n: number) => {
      let i = heap.push([f, n]) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
      }
      return top[1];
    };
    dist[s] = 0;
    while (heap.length) {
      const cur = pop();
      if (done[cur]) continue;
      done[cur] = 1;
      if (cur === g) break;
      for (const nb of this.links[cur]) {
        const nd = dist[cur] + this.nodes[cur].distanceTo(this.nodes[nb]);
        if (nd < dist[nb]) { dist[nb] = nd; prev[nb] = cur; push(nd + this.nodes[nb].distanceTo(this.nodes[g]), nb); }
      }
    }
    const out: THREE.Vector3[] = [];
    for (let n = g; n >= 0; n = prev[n]) { out.unshift(this.nodes[n].clone()); if (n === s) break; }
    out.push(to.clone());
    // Skip leading nodes the bot can walk past directly
    while (out.length > 1 && this.clear(from, out[1])) out.shift();
    return out;
  }
}
