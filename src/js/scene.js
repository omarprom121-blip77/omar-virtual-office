/* scene.js — بناء المكتب من بيانات المستخدم: أقسام، أثاث، لوحة مهام، أشخاص */
(function (global) {
  'use strict';
  const E = global.Engine3D;

  const ROOM = { x0: -9, x1: 9, z0: -7, z1: 7, h: 3.0 };
  const WALL_T = 0.3;

  /* five slots per layout preset; each holds one department zone */
  const SLOTS = {
    open: [
      { x: -5.2, z: -3.4, w: 6.2, d: 4.4 },
      { x: 1.4, z: -3.4, w: 6.2, d: 4.4 },
      { x: 6.4, z: 2.2, w: 4.2, d: 4.4 },
      { x: -1.6, z: 2.2, w: 6.0, d: 4.4 },
      { x: -6.6, z: 2.2, w: 4.2, d: 4.4 }
    ],
    rows: [
      { x: -5.6, z: -4.2, w: 6.0, d: 4.0 },
      { x: 0.8, z: -4.2, w: 6.0, d: 4.0 },
      { x: 6.6, z: -4.2, w: 3.8, d: 4.0 },
      { x: -4.0, z: 2.4, w: 9.2, d: 4.2 },
      { x: 4.6, z: 2.4, w: 7.6, d: 4.2 }
    ],
    u: [
      { x: -6.4, z: -3.0, w: 4.2, d: 6.6 },
      { x: 6.4, z: -3.0, w: 4.2, d: 6.6 },
      { x: -6.4, z: 3.4, w: 4.2, d: 5.4 },
      { x: 6.4, z: 3.4, w: 4.2, d: 5.4 },
      { x: 0, z: -4.4, w: 6.4, d: 4.0 }
    ]
  };

  const SKINS = ['#e8b98f', '#d9a06b', '#c78b5a', '#f0c9a4', '#b87a4e'];
  const HAIRS = ['#2b2118', '#3d2a1a', '#141210', '#5a3a20', '#241a14'];

  function build(state) {
    const slots = SLOTS[state.brand.layout] || SLOTS.open;
    const boxes = [];
    const colliders = [];
    const zones = [];
    const avatars = [];
    const labels = [];
    const wallCol = state.brand.wall || '#2a3444';
    const floorCol = state.brand.floor || '#1a2130';

    const addBox = (b, solid) => {
      boxes.push(b);
      if (solid) colliders.push({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });
    };

    /* ---- outer walls with an entrance gap in the south wall ---- */
    const wallH = ROOM.h;
    const seg = (x0, z0, x1, z1) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const w = Math.max(Math.abs(x1 - x0), WALL_T), d = Math.max(Math.abs(z1 - z0), WALL_T);
      addBox({ x: cx, z: cz, w: w, d: d, y0: 0, y1: wallH, color: wallCol, noTop: true }, true);
    };
    // north wall, split for depth-sorting sanity
    for (let x = ROOM.x0; x < ROOM.x1; x += 3) seg(x, ROOM.z0, Math.min(x + 3, ROOM.x1), ROOM.z0);
    for (let z = ROOM.z0; z < ROOM.z1; z += 3) {
      seg(ROOM.x0, z, ROOM.x0, Math.min(z + 3, ROOM.z1));
      seg(ROOM.x1, z, ROOM.x1, Math.min(z + 3, ROOM.z1));
    }
    // south wall with doorway between -1.6 and 1.6
    for (let x = ROOM.x0; x < -1.6; x += 3) seg(x, ROOM.z1, Math.min(x + 3, -1.6), ROOM.z1);
    for (let x = 1.6; x < ROOM.x1; x += 3) seg(x, ROOM.z1, Math.min(x + 3, ROOM.x1), ROOM.z1);

    /* ---- floor + department mats ---- */
    state.departments.forEach((d, i) => {
      const s = slots[i % slots.length];
      zones.push({ id: d.id, name: d.name, color: d.color, x: s.x, z: s.z, w: s.w, d: s.d });
      
      labels.push({ x: s.x, y: 1.95, z: s.z + s.d / 2 - 0.6, text: d.name, color: d.color, kind: 'dept', id: d.id });
    });

    /* ---- reception ---- */
    addBox({ x: -4.8, z: 5.6, w: 3.6, d: 0.9, y0: 0, y1: 1.05, color: '#4a5a72' }, true);
    addBox({ x: -4.8, z: 5.6, w: 3.8, d: 1.1, y0: 1.05, y1: 1.15, color: '#8ea4c0' });
    labels.push({ x: -4.8, y: 2.5, z: 5.6, text: 'الاستقبال', color: '#8ea4c0', kind: 'reception', id: 'reception' });

    /* ---- meeting room: glass walls + table ---- */
    const glass = '#3f5a6b';
    addBox({ x: -6.6, z: -1.4, w: 4.6, d: 0.12, y0: 0, y1: 2.4, color: glass }, true);
    addBox({ x: -4.3, z: -4.2, w: 0.12, d: 5.6, y0: 0, y1: 2.4, color: glass }, true);
    addBox({ x: -6.6, z: -4.9, w: 3.2, d: 1.5, y0: 0, y1: 0.75, color: '#5a6b80' }, true);
    labels.push({ x: -6.6, y: 2.6, z: -4.6, text: 'غرفة الاجتماعات', color: '#8ea4c0', kind: 'meeting', id: 'meeting' });

    /* ---- task board on the north wall ---- */
    const boardX = 4.6, boardZ = ROOM.z0 + 0.2;
    addBox({ x: boardX, z: boardZ, w: 4.4, d: 0.16, y0: 0.6, y1: 2.3, color: '#1f2a3a' }, true);
    const reviewCount = state.tasks.filter((t) => t.status === 'review').length;
    labels.push({ x: boardX, y: 2.55, z: boardZ, text: 'لوحة المهام · ' + reviewCount + ' للمراجعة', color: '#f0b429', kind: 'board', id: 'board' });

    /* ---- desks inside each department zone ---- */
    state.departments.forEach((d, i) => {
      const z = zones[i % zones.length];
      if (!z) return;
      const count = Math.max(1, Math.min(3, state.people.filter((p) => p.deptId === d.id).length));
      for (let k = 0; k < count; k++) {
        const dx = z.x + (count === 1 ? 0 : (k - (count - 1) / 2) * 2.2);
        const dz = z.z + 0.6;
        addBox({ x: dx, z: dz, w: 1.5, d: 0.8, y0: 0, y1: 0.74, color: '#3b4658' }, true);
        addBox({ x: dx, z: dz, w: 1.6, d: 0.9, y0: 0.74, y1: 0.78, color: '#6d7f96' });
        addBox({ x: dx, z: dz - 0.55, w: 0.55, d: 0.12, y0: 0.78, y1: 1.16, color: '#20293a' });
      }
    });

    /* ---- chairs, sofas, printer: richness + depth cues ---- */
    state.departments.forEach((d, i) => {
      const z = zones[i % zones.length];
      if (!z) return;
      const count = Math.max(1, Math.min(3, state.people.filter((p) => p.deptId === d.id).length));
      for (let k = 0; k < count; k++) {
        const dx = z.x + (count === 1 ? 0 : (k - (count - 1) / 2) * 2.2);
        addBox({ x: dx, z: z.z + 1.25, w: 0.6, d: 0.6, y0: 0, y1: 0.46, color: '#33405a' }, true);
        addBox({ x: dx, z: z.z + 1.5, w: 0.6, d: 0.14, y0: 0.46, y1: 0.95, color: '#2b3650' });
      }
    });
    // reception seating
    addBox({ x: -7.6, z: 5.6, w: 2.2, d: 0.9, y0: 0, y1: 0.45, color: '#3d4a63' }, true);
    addBox({ x: -7.6, z: 6.05, w: 2.2, d: 0.2, y0: 0.45, y1: 0.95, color: '#33405a' });
    addBox({ x: -7.6, z: 4.4, w: 1.1, d: 0.6, y0: 0, y1: 0.38, color: '#4a5a72' }, true);
    // printer / cabinet near operations
    addBox({ x: 8.1, z: -1.2, w: 0.9, d: 0.7, y0: 0, y1: 1.0, color: '#3a4658' }, true);
    // wall art on the north wall
    addBox({ x: -1.6, z: ROOM.z0 + 0.18, w: 2.4, d: 0.08, y0: 1.2, y1: 2.2, color: '#2f6b8f' });
    addBox({ x: 7.4, z: ROOM.z0 + 0.18, w: 1.8, d: 0.08, y0: 1.3, y1: 2.1, color: '#6b4a8f' });

    /* ---- plants for depth cues ---- */
    [[-8.2, 6.2], [8.2, 6.2], [8.2, -6.2]].forEach(([px, pz]) => {
      addBox({ x: px, z: pz, w: 0.6, d: 0.6, y0: 0, y1: 0.5, color: '#5a4634' }, true);
      addBox({ x: px, z: pz, w: 0.9, d: 0.9, y0: 0.5, y1: 1.5, color: '#2f6b4a' });
    });

    /* ---- people as billboards ---- */
    const byDept = {};
    state.people.forEach((p) => { (byDept[p.deptId] = byDept[p.deptId] || []).push(p); });
    state.people.forEach((p) => {
      const zi = state.departments.findIndex((d) => d.id === p.deptId);
      const z = zones[zi < 0 ? 0 : zi];
      const peers = byDept[p.deptId] || [p];
      const idx = peers.indexOf(p);
      const spread = 1.5;
      const px = (z ? z.x : 0) + (idx - (peers.length - 1) / 2) * spread;
      const pz = (z ? z.z : 0) - 1.2;
      const d = state.departments[zi];
      avatars.push({
        id: p.id, name: p.name, x: px, z: pz,
        color: d ? d.color : '#8ea4c0',
        sprite: E.makeAvatarSprite({ shirt: d ? d.color : '#8ea4c0', skin: SKINS[Math.abs(hash(p.id)) % SKINS.length], hair: HAIRS[Math.abs(hash(p.name)) % HAIRS.length], badge: p.status === 'available' ? '#3ddc97' : p.status === 'busy' ? '#ffb454' : '#93a1b5', tag: p.kind === 'assistant' ? 'AI' : null }),
        status: p.status, isDemo: p.kind === 'demo', isAI: p.kind === 'assistant'
      });
    });

    return { room: ROOM, boxes, colliders, zones, avatars, labels, floorCol, wallCol, boardPos: { x: boardX, z: boardZ } };
  }

  function hash(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  }

  global.Scene = { build, ROOM, hash };
})(window);
