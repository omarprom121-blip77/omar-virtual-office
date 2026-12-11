/* render.js — رسم المشهد، والإضاءة البسيطة، والرسم على الخريطة */
(function (global) {
  'use strict';
  const E = global.Engine3D;

  function Renderer(canvas, minimap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimap;
    this.mctx = minimap ? minimap.getContext('2d') : null;
    this.cam = E.makeCamera();
    this.scene = null;
    this.hits = [];
    this.dpr = 1;
    this.W = 1; this.H = 1;
  }

  Renderer.prototype.resize = function () {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
    }
    this.dpr = dpr; this.W = w; this.H = h;
  };

  Renderer.prototype.setScene = function (scene) { this.scene = scene; };

  Renderer.prototype.draw = function (t) {
    const ctx = this.ctx, W = this.W, H = this.H, cam = this.cam, sc = this.scene;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // ceiling / sky
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#18202e'); g.addColorStop(0.5, '#141c28'); g.addColorStop(1, '#101720');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!sc) return;

    const focal = (H / 2) / Math.tan(cam.fov / 2);

    /* ---- floor ---- */
    const r = sc.room;
    const corners = [{ x: r.x0, y: 0, z: r.z0 }, { x: r.x1, y: 0, z: r.z0 }, { x: r.x1, y: 0, z: r.z1 }, { x: r.x0, y: 0, z: r.z1 }];
    const camPoly = corners.map((p) => E.toCam(cam, p));
    const clipped = E.clipNear(camPoly, 0.12);
    if (clipped.length >= 3) {
      ctx.beginPath();
      clipped.forEach((v, i) => {
        const s = E.camToScreen(cam, v, W, H);
        if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
      });
      ctx.closePath();
      ctx.fillStyle = sc.floorCol || '#1a2130';
      ctx.fill();
      // grid
      ctx.save(); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
      for (let x = Math.ceil(r.x0); x <= r.x1; x++) this.line3(ctx, { x: x, y: 0.002, z: r.z0 }, { x: x, y: 0.002, z: r.z1 });
      for (let z = Math.ceil(r.z0); z <= r.z1; z++) this.line3(ctx, { x: r.x0, y: 0.002, z: z }, { x: r.x1, y: 0.002, z: z });
      ctx.restore();
    }

    /* ---- ceiling ---- */
    const ceilPts = corners.map((p) => ({ x: p.x, y: r.h, z: p.z })).map((p) => E.toCam(cam, p));
    const ceilClip = E.clipNear(ceilPts, 0.12);
    if (ceilClip.length >= 3) {
      ctx.beginPath();
      ceilClip.forEach((v, i) => { const s = E.camToScreen(cam, v, W, H); if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
      ctx.closePath();
      ctx.fillStyle = '#1d2534'; ctx.fill();
      // ceiling lights
      ctx.fillStyle = 'rgba(255,240,200,.10)';
      [[-4.5, -2], [4.5, -2], [-4.5, 3], [4.5, 3]].forEach(([lx, lz]) => {
        const q = [{ x: lx - 1.1, z: lz - 0.35 }, { x: lx + 1.1, z: lz - 0.35 }, { x: lx + 1.1, z: lz + 0.35 }, { x: lx - 1.1, z: lz + 0.35 }]
          .map((p) => E.toCam(cam, { x: p.x, y: r.h - 0.02, z: p.z }));
        const cq = E.clipNear(q, 0.12);
        if (cq.length < 3) return;
        ctx.beginPath();
        cq.forEach((v, i) => { const s2 = E.camToScreen(cam, v, W, H); if (i === 0) ctx.moveTo(s2.x, s2.y); else ctx.lineTo(s2.x, s2.y); });
        ctx.closePath(); ctx.fill();
      });
    }

    /* ---- department carpets ---- */
    (sc.zones || []).forEach((z) => {
      const pts = [{ x: z.x - z.w / 2, z: z.z - z.d / 2 }, { x: z.x + z.w / 2, z: z.z - z.d / 2 }, { x: z.x + z.w / 2, z: z.z + z.d / 2 }, { x: z.x - z.w / 2, z: z.z + z.d / 2 }]
        .map((p) => E.toCam(cam, { x: p.x, y: 0.03, z: p.z }));
      const cp = E.clipNear(pts, 0.12);
      if (cp.length < 3) return;
      ctx.beginPath();
      cp.forEach((v, i) => { const s3 = E.camToScreen(cam, v, W, H); if (i === 0) ctx.moveTo(s3.x, s3.y); else ctx.lineTo(s3.x, s3.y); });
      ctx.closePath();
      ctx.fillStyle = global.hexA(z.color, 0.17); ctx.fill();
      ctx.strokeStyle = global.hexA(z.color, 0.75); ctx.lineWidth = 2; ctx.stroke();
    });

    /* ---- collect faces + billboards ---- */
    const items = [];
    sc.boxes.forEach((b) => {
      const faces = E.boxFaces(b);
      faces.forEach((f) => {
        const camPts = f.pts.map((p) => E.toCam(cam, p));
        // backface cull
        const a = f.pts[0], bb = f.pts[1], c = f.pts[2];
        const ux = bb.x - a.x, uy = bb.y - a.y, uz = bb.z - a.z;
        const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const dx = cam.x - a.x, dy = cam.eye - a.y, dz = cam.z - a.z;
        if (nx * dx + ny * dy + nz * dz <= 0) return;
        const clippedF = E.clipNear(camPts, 0.12);
        if (clippedF.length < 3) return;
        let depth = 0;
        camPts.forEach((p) => { depth += p.z; });
        depth /= camPts.length;
        items.push({ type: 'poly', depth: depth, pts: clippedF, color: f.color, mat: !!b.mat });
      });
    });

    const hitList = [];
    sc.avatars.forEach((av) => {
      const foot = E.toCam(cam, { x: av.x, y: 0, z: av.z });
      const head = E.toCam(cam, { x: av.x, y: 1.72, z: av.z });
      if (foot.z <= 0.25 || head.z <= 0.25) return;
      const fs = E.camToScreen(cam, foot, W, H);
      const hs = E.camToScreen(cam, head, W, H);
      const hgt = Math.max(24, fs.y - hs.y);
      const wid = hgt * 0.56;
      items.push({ type: 'avatar', depth: foot.z, x: fs.x - wid / 2, y: hs.y, w: wid, h: hgt, sprite: av.sprite, av: av });
      hitList.push({ kind: 'person', id: av.id, x: fs.x - wid / 2, y: hs.y, w: wid, h: hgt });
      // name plate
      if (foot.z < 16) {
        items.push({ type: 'label', depth: foot.z - 0.01, x: fs.x, y: fs.y + 16 + Math.min(10, 60 / Math.max(1, foot.z)), text: av.name, color: av.color, small: true, kind: 'person', id: av.id });
      }
    });

    sc.labels.forEach((lb) => {
      const p = E.toCam(cam, { x: lb.x, y: lb.y, z: lb.z });
      if (p.z <= 0.4) return;
      const s = E.camToScreen(cam, p, W, H);
      items.push({ type: 'label', depth: p.z - 0.02, x: s.x, y: s.y, text: lb.text, color: lb.color, big: true, kind: lb.kind, id: lb.id });
    });

    items.sort((a, b) => b.depth - a.depth);

    items.forEach((it) => {
      if (it.type === 'poly') {
        ctx.beginPath();
        it.pts.forEach((v, i) => {
          const s = E.camToScreen(cam, v, W, H);
          if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
        ctx.fillStyle = it.color;
        ctx.fill();
        if (it.mat) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke(); }
      } else if (it.type === 'avatar') {
        ctx.drawImage(it.sprite, it.x, it.y, it.w, it.h);
      } else if (it.type === 'label') {
        this.label(ctx, it);
      }
    });

    this.hits = hitList.concat(this.hits.filter((h) => h.kind !== 'person'));

    /* ---- board screen box for clicking ---- */
    const bp = E.toCam(cam, { x: sc.boardPos.x, y: 1.45, z: sc.boardPos.z });
    if (bp.z > 0.3) {
      const s = E.camToScreen(cam, bp, W, H);
      const half = (H / 2) / Math.tan(cam.fov / 2) * (2.1 / bp.z);
      this.hits.push({ kind: 'board', id: 'board', x: s.x - half, y: s.y - half * 0.45, w: half * 2, h: half * 0.9 });
    }
  };

  Renderer.prototype.line3 = function (ctx, a, b) {
    const cam = this.cam, W = this.W, H = this.H;
    let ca = E.toCam(cam, a), cb = E.toCam(cam, b);
    const near = 0.12;
    if (ca.z <= near && cb.z <= near) return;
    if (ca.z <= near) { const t = (near - ca.z) / (cb.z - ca.z); ca = { x: ca.x + (cb.x - ca.x) * t, y: ca.y + (cb.y - ca.y) * t, z: near }; }
    if (cb.z <= near) { const t = (near - cb.z) / (ca.z - cb.z); cb = { x: cb.x + (ca.x - cb.x) * t, y: cb.y + (ca.y - cb.y) * t, z: near }; }
    const sa = E.camToScreen(cam, ca, W, H), sb = E.camToScreen(cam, cb, W, H);
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
  };

  Renderer.prototype.label = function (ctx, it) {
    const size = it.big ? Math.max(11, Math.min(17, 900 / Math.max(4, it.depth))) : Math.max(9, Math.min(13, 700 / Math.max(4, it.depth)));
    ctx.font = (it.big ? '700 ' : '600 ') + size.toFixed(1) + 'px "Segoe UI",Tahoma,sans-serif';
    ctx.textAlign = 'center';
    const pad = it.big ? 7 : 4;
    const w = ctx.measureText(it.text).width + pad * 2;
    const h = size + pad * 1.4;
    ctx.fillStyle = 'rgba(10,14,20,.72)';
    this.roundRect(ctx, it.x - w / 2, it.y - h + pad * 0.4, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = it.color; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = it.big ? it.color : '#dfe8f5';
    ctx.fillText(it.text, it.x, it.y);
  };

  Renderer.prototype.roundRect = function (ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* ---- minimap ---- */
  Renderer.prototype.drawMinimap = function () {
    const c = this.mctx; if (!c || !this.scene) return;
    const W = this.minimap.width, H = this.minimap.height;
    const r = this.scene.room;
    const sx = (W - 16) / (r.x1 - r.x0), sz = (H - 16) / (r.z1 - r.z0);
    const k = Math.min(sx, sz);
    const ox = W / 2 - ((r.x0 + r.x1) / 2) * k, oz = H / 2 - ((r.z0 + r.z1) / 2) * k;
    const X = (x) => ox + x * k, Z = (z) => oz + z * k;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(12,17,24,.9)'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#2b3646'; c.lineWidth = 2;
    c.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
    this.scene.zones.forEach((z) => {
      c.fillStyle = hexA(z.color, 0.24);
      c.fillRect(X(z.x - z.w / 2), Z(z.z - z.d / 2), z.w * k, z.d * k);
      c.strokeStyle = hexA(z.color, 0.8); c.lineWidth = 1;
      c.strokeRect(X(z.x - z.w / 2), Z(z.z - z.d / 2), z.w * k, z.d * k);
    });
    this.scene.avatars.forEach((a) => {
      c.fillStyle = a.color;
      c.beginPath(); c.arc(X(a.x), Z(a.z), 3.4, 0, Math.PI * 2); c.fill();
    });
    // player
    const px = X(this.cam.x), pz = Z(this.cam.z);
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(px, pz, 3.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f0b429'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(px, pz);
    c.lineTo(px + Math.sin(this.cam.yaw) * 14, pz + Math.cos(this.cam.yaw) * 14); c.stroke();
  };

  function hexA(hex, a) {
    const n = parseInt(hex.replace('#', ''), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  global.Renderer = Renderer;
  global.hexA = hexA;
})(window);
