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

  constructor(private physics: PhysicsWorld, routes: BotRoute[], extra: { x: number; z: number }[][] = []) {
    const all = [...routes.map(r => ({ pts: r.waypoints, loop: true })), ...extra.map(e => ({ pts: e, loop: false }))];
    for (const r of all) {
      const base = this.nodes.length;
      // Heights follow the walk from the previous waypoint, so a point under a bridge stays on the ground
      let prev: THREE.Vector3 | null = null;
      r.pts.forEach(w => {
        let y: number;
        if (!prev) y = physics.getGroundY(w.x, w.z, 10);
        else {
          y = prev.y;
          const d = Math.hypot(w.x - prev.x, w.z - prev.z), steps = Math.max(1, Math.ceil(d / 0.4));
          for (let i = 1; i <= steps; i++) {
            const f = i / steps;
            y = physics.getGroundY(prev.x + (w.x - prev.x) * f, prev.z + (w.z - prev.z) * f, y + 0.8);
          }
        }
        prev = new THREE.Vector3(w.x, y, w.z);
        this.nodes.push(prev);
        this.links.push([]);
      });
      const n = r.pts.length;
      for (let i = 0; i < (r.loop ? n : n - 1); i++) {
        const a = base + i, b = base + (i + 1) % n;
        if (a !== b) this.link(a, b);
      }
    }
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        if (this.nodes[i].distanceTo(this.nodes[j]) < 9 && this.clear(this.nodes[i], this.nodes[j])) this.link(i, j);
      }
    }
  }

  private link(a: number, b: number) {
    if (!this.links[a].includes(b)) this.links[a].push(b);
    if (!this.links[b].includes(a)) this.links[b].push(a);
  }

  /** Walkable straight line: no wall at knee or chest height and no big step. */
  clear(a: THREE.Vector3, b: THREE.Vector3) {
    if (Math.abs(a.y - b.y) > 1.2) return false;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 0.05) return true;
    const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).divideScalar(d);
    for (const h of [0.55, 1.3]) {
      const o = new THREE.Vector3(a.x, Math.max(a.y, b.y) + h, a.z);
      if (this.physics.raycast(o, dir, d)) return false;
    }
    // Walk the ground like a bot does (steps up to 0.8 m) and check we arrive at b's height
    let y = a.y;
    const steps = Math.ceil(d / 0.4);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      y = this.physics.getGroundY(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, y + 0.8);
    }
    return Math.abs(y - b.y) < 0.5;
  }

  private nearest(p: THREE.Vector3) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < this.nodes.length; i++) {
      const d = this.nodes[i].distanceTo(p);
      if (d < bd && this.clear(p, this.nodes[i])) { bd = d; best = i; }
    }
    if (best < 0) {
      // Nothing in plain sight: take the closest node on the same floor (never one on a catwalk above us)
      for (let i = 0; i < this.nodes.length; i++) {
        const d = this.nodes[i].distanceTo(p) + Math.max(0, Math.abs(this.nodes[i].y - p.y) - 0.6) * 25;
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
    const open = new Set<number>([s]);
    dist[s] = 0;
    while (open.size) {
      let cur = -1, cf = Infinity;
      for (const n of open) {
        const f = dist[n] + this.nodes[n].distanceTo(this.nodes[g]);
        if (f < cf) { cf = f; cur = n; }
      }
      open.delete(cur);
      if (cur === g) break;
      for (const nb of this.links[cur]) {
        const nd = dist[cur] + this.nodes[cur].distanceTo(this.nodes[nb]);
        if (nd < dist[nb]) { dist[nb] = nd; prev[nb] = cur; open.add(nb); }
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
