/* engine3d.js — محرك ثلاثي الأبعاد خفيف بالكامل على Canvas 2D (بدون أي مكتبة خارجية) */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function makeCamera() {
    return { x: 0, z: 6.3, yaw: Math.PI, pitch: 0.05, eye: 1.62, fov: 72 * Math.PI / 180, bob: 0 };
  }

  /* world point -> camera space {x,y,z(depth)} */
  function toCam(cam, p) {
    const dx = p.x - cam.x, dy = p.y - cam.eye, dz = p.z - cam.z;
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    // forward = (s,0,c); right = (c,0,-s)
    let cx = dx * c - dz * s;
    let cz = dx * s + dz * c;
    let cy = dy;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const cy2 = cy * cp - cz * sp;
    const cz2 = cy * sp + cz * cp;
    return { x: cx, y: cy2, z: cz2 };
  }

  function project(cam, p, W, H) {
    const v = toCam(cam, p);
    if (v.z <= 0.12) return null;
    const focal = (H / 2) / Math.tan(cam.fov / 2);
    return { x: W / 2 + (v.x / v.z) * focal, y: H / 2 - (v.y / v.z) * focal, z: v.z };
  }

  /* clip polygon in camera space against near plane z > near */
  function clipNear(poly, near) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const aIn = a.z > near, bIn = b.z > near;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        const t = (near - a.z) / (b.z - a.z);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near });
      }
    }
    return out;
  }

  function camToScreen(cam, v, W, H) {
    const focal = (H / 2) / Math.tan(cam.fov / 2);
    return { x: W / 2 + (v.x / v.z) * focal, y: H / 2 - (v.y / v.z) * focal };
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = clamp(Math.round(r * f), 0, 255); g = clamp(Math.round(g * f), 0, 255); b = clamp(Math.round(b * f), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* a box: {x,z,w,d,y0,y1,color,faces?} centered on x,z */
  function boxFaces(b) {
    const hw = b.w / 2, hd = b.d / 2;
    const x0 = b.x - hw, x1 = b.x + hw, z0 = b.z - hd, z1 = b.z + hd;
    const y0 = b.y0 || 0, y1 = b.y1;
    const c = b.color;
    const faces = [];
    if (!b.noTop) faces.push({ pts: [{ x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }], color: shade(c, 1.22) });
    faces.push({ pts: [{ x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }], color: shade(c, 1.0) });
    faces.push({ pts: [{ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 }], color: shade(c, 1.0) });
    faces.push({ pts: [{ x: x0, y: y0, z: z0 }, { x: x0, y: y0, z: z1 }, { x: x0, y: y1, z: z1 }, { x: x0, y: y1, z: z0 }], color: shade(c, 0.82) });
    faces.push({ pts: [{ x: x1, y: y0, z: z0 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x1, y: y1, z: z0 }], color: shade(c, 0.82) });
    return faces;
  }

  /* ---------------- sprite (avatar) drawing ---------------- */
  function makeAvatarSprite(opt) {
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 168;
    const g = cv.getContext('2d');
    const shirt = opt.shirt || '#3ddc97';
    const skin = opt.skin || '#e8b98f';
    const hair = opt.hair || '#2b2118';
    // shadow
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.beginPath(); g.ellipse(48, 158, 26, 7, 0, 0, Math.PI * 2); g.fill();
    // legs
    g.fillStyle = '#2f3a4a';
    g.fillRect(34, 108, 12, 44); g.fillRect(50, 108, 12, 44);
    // body
    g.fillStyle = shirt;
    g.beginPath();
    g.moveTo(30, 66); g.lineTo(66, 66); g.lineTo(70, 112); g.lineTo(26, 112); g.closePath(); g.fill();
    // arms
    g.fillStyle = shade(shirt, 0.86);
    g.fillRect(20, 70, 10, 38); g.fillRect(66, 70, 10, 38);
    // neck + head
    g.fillStyle = skin;
    g.fillRect(42, 56, 12, 12);
    g.beginPath(); g.arc(48, 44, 18, 0, Math.PI * 2); g.fill();
    // hair
    g.fillStyle = hair;
    g.beginPath(); g.arc(48, 38, 18, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    // eyes
    g.fillStyle = '#22262e';
    g.beginPath(); g.arc(42, 45, 2.1, 0, Math.PI * 2); g.arc(54, 45, 2.1, 0, Math.PI * 2); g.fill();
    // badge (dept color)
    g.fillStyle = opt.badge || '#f0b429';
    g.fillRect(62, 84, 8, 8);
    if (opt.tag) {
      g.fillStyle = 'rgba(10,16,24,.9)';
      g.beginPath(); g.arc(48, 92, 15, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#63b3ed'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#9fd0ff'; g.font = '700 14px "Segoe UI",Tahoma,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(opt.tag, 48, 93);
    }
    return cv;
  }

  global.Engine3D = {
    makeCamera, toCam, project, clipNear, camToScreen, shade, boxFaces, makeAvatarSprite, clamp
  };
})(window);
