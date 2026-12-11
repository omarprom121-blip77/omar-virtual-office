/* controls.js — الحركة، التصادم، اللمس، والضغط على الأشياء */
(function (global) {
  'use strict';
  const E = global.Engine3D;

  function Controls(renderer, canvas, minimap, onPick) {
    this.r = renderer;
    this.canvas = canvas;
    this.minimap = minimap;
    this.onPick = onPick;
    this.keys = {};
    this.padMove = { fwd: false, back: false, left: false, right: false };
    this.dragging = false;
    this.last = { x: 0, y: 0 };
    this.moved = 0;
    this.target = null;
    this.radius = 0.42;
    this.bind();
  }

  Controls.prototype.bind = function () {
    const self = this, cv = this.canvas;

    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      self.dragging = true; self.moved = 0;
      self.last = { x: e.clientX, y: e.clientY };
      cv.classList.add('is-grabbing');
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });

    cv.addEventListener('pointermove', (e) => {
      if (!self.dragging) return;
      const dx = e.clientX - self.last.x, dy = e.clientY - self.last.y;
      self.last = { x: e.clientX, y: e.clientY };
      self.moved += Math.abs(dx) + Math.abs(dy);
      self.r.cam.yaw -= dx * 0.0055;
      self.r.cam.pitch = E.clamp(self.r.cam.pitch - dy * 0.0035, -0.6, 0.6);
    });

    const end = (e) => {
      if (!self.dragging) return;
      self.dragging = false;
      cv.classList.remove('is-grabbing');
      if (self.moved < 8) self.pick(e.clientX, e.clientY);
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', () => { self.dragging = false; cv.classList.remove('is-grabbing'); });

    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      self.r.cam.fov = E.clamp(self.r.cam.fov + (e.deltaY > 0 ? 0.05 : -0.05), 0.7, 1.9);
    }, { passive: false });

    global.addEventListener('keydown', (e) => {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        self.keys[k] = true; e.preventDefault();
      }
      if (k === 'escape') self.onPick && self.onPick(null);
    });
    global.addEventListener('keyup', (e) => { self.keys[e.key.toLowerCase()] = false; });

    // pad buttons
    document.querySelectorAll('[data-move]').forEach((btn) => {
      const dir = btn.getAttribute('data-move');
      const on = (e) => { e.preventDefault(); if (dir === 'stop') { self.padMove = { fwd: false, back: false, left: false, right: false }; self.target = null; } else self.padMove[dir] = true; btn.classList.add('is-on'); };
      const off = () => { if (dir !== 'stop') self.padMove[dir] = false; btn.classList.remove('is-on'); };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('pointercancel', off);
    });

    // minimap click → walk there
    if (this.minimap) {
      this.minimap.addEventListener('click', (e) => {
        const rect = self.minimap.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (self.minimap.width / rect.width);
        const y = (e.clientY - rect.top) * (self.minimap.height / rect.height);
        const pos = self.minimapToWorld(x, y);
        if (pos) self.walkTo(pos.x, pos.z);
      });
    }
  };

  Controls.prototype.minimapToWorld = function (x, y) {
    const sc = this.r.scene; if (!sc) return null;
    const W = this.minimap.width, H = this.minimap.height, r = sc.room;
    const k = Math.min((W - 16) / (r.x1 - r.x0), (H - 16) / (r.z1 - r.z0));
    const ox = W / 2 - ((r.x0 + r.x1) / 2) * k, oz = H / 2 - ((r.z0 + r.z1) / 2) * k;
    return { x: (x - ox) / k, z: (y - oz) / k };
  };

  Controls.prototype.pick = function (cx, cy) {
    const rect = this.canvas.getBoundingClientRect();
    const x = cx - rect.left, y = cy - rect.top;
    const hits = this.r.hits || [];
    // people and board first (screen-space)
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        this.onPick && this.onPick({ kind: h.kind, id: h.id });
        return;
      }
    }
    // else: which zone did we click on the floor
    const world = this.unprojectFloor(x, y);
    if (world) {
      const zone = (this.r.scene.zones || []).find((z) =>
        Math.abs(world.x - z.x) <= z.w / 2 && Math.abs(world.z - z.z) <= z.d / 2);
      if (zone) { this.onPick && this.onPick({ kind: 'dept', id: zone.id }); return; }
    }
    this.onPick && this.onPick(null);
  };

  Controls.prototype.unprojectFloor = function (sx, sy) {
    const cam = this.r.cam, W = this.r.W, H = this.r.H;
    const focal = (H / 2) / Math.tan(cam.fov / 2);
    // screen -> camera space direction
    const cx = (sx - W / 2) / focal;
    const cy = -(sy - H / 2) / focal;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    // undo pitch: camera-space point (cx, cy, 1) -> view space
    const vy = cy * cp + 1 * sp;
    const vz = -cy * sp + 1 * cp;
    // view -> world (yaw)
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    const wx = cx * c + vz * s;
    const wz = -cx * s + vz * c;
    const dirY = vy;
    if (Math.abs(dirY) < 1e-6) return null;
    const t = (0 - -cam.eye) / dirY; // from eye height down to y=0
    if (t <= 0) return null;
    return { x: cam.x + wx * t, z: cam.z + wz * t };
  };

  Controls.prototype.walkTo = function (x, z) {
    this.target = { x: E.clamp(x, -8.2, 8.2), z: E.clamp(z, -6.2, 6.2) };
    const dx = this.target.x - this.r.cam.x, dz = this.target.z - this.r.cam.z;
    this.r.cam.yaw = Math.atan2(dx, dz);
  };

  Controls.prototype.blocked = function (x, z) {
    const sc = this.r.scene; if (!sc) return true;
    const r = this.radius;
    if (x < sc.room.x0 + 0.6 || x > sc.room.x1 - 0.6 || z < sc.room.z0 + 0.6 || z > sc.room.z1 - 0.6) return true;
    for (const c of sc.colliders) {
      if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
    }
    return false;
  };

  Controls.prototype.update = function (dt) {
    const cam = this.r.cam;
    let fwd = 0, strafe = 0;
    const k = this.keys;
    if (k['w'] || k['arrowup']) fwd += 1;
    if (k['s'] || k['arrowdown']) fwd -= 1;
    if (k['a'] || k['arrowleft']) strafe -= 1;
    if (k['d'] || k['arrowright']) strafe += 1;
    if (this.padMove.fwd) fwd += 1;
    if (this.padMove.back) fwd -= 1;
    if (this.padMove.left) strafe -= 1;
    if (this.padMove.right) strafe += 1;

    const speed = 3.1;
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    let vx = 0, vz = 0;
    if (fwd || strafe) {
      const len = Math.hypot(fwd, strafe) || 1;
      vx = (s * fwd + c * strafe) / len * speed * dt;
      vz = (c * fwd - s * strafe) / len * speed * dt;
      this.target = null;
      cam.bob += dt * 8;
    } else {
      cam.bob *= 0.9;
    }

    if (this.target) {
      const dx = this.target.x - cam.x, dz = this.target.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) { this.target = null; }
      else {
        const step = Math.min(dist, speed * 1.5 * dt);
        vx = dx / dist * step; vz = dz / dist * step;
        cam.bob += dt * 9;
      }
    }

    if (vx || vz) {
      if (!this.blocked(cam.x + vx, cam.z)) cam.x += vx;
      if (!this.blocked(cam.x, cam.z + vz)) cam.z += vz;
    }
    cam.eye = 1.62 + Math.sin(cam.bob) * 0.012;
  };

  global.Controls = Controls;
})(window);
