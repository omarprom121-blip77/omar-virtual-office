/* ui.js — الواجهة: لوحة اليوم، بطاقة الشخص، اللوحة 2D، شريط التنقل */
(function (global) {
  'use strict';
  const S = global.Store;
  const U = S.util;

  const STATUS = { new: 'جديد', progress: 'قيد التنفيذ', review: 'بانتظار المراجعة', done: 'مكتمل' };
  const AVAIL = { available: 'متاح', busy: 'مشغول', away: 'خارج المكتب' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function initials(name) { return (name || '؟').trim().slice(0, 1); }
  function fmtDate(iso) {
    if (!iso) return 'بدون تاريخ';
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  }
  function relDue(t) {
    if (!t.dueDate) return 'بدون تاريخ';
    const diff = U.daysBetween(U.todayISO(), t.dueDate);
    if (t.status === 'done') return 'خلص ' + fmtDate(t.dueDate);
    if (diff === 0) return 'النهاردة';
    if (diff === 1) return 'بكرة';
    if (diff === -1) return 'متأخر يوم';
    if (diff < 0) return 'متأخر ' + Math.abs(diff) + ' يوم';
    return 'بعد ' + diff + ' يوم';
  }
  function taskBadges(t) {
    const out = [];
    if (S.isLate(t)) out.push('<span class="badge b-late">متأخر</span>');
    else if (S.isToday(t)) out.push('<span class="badge b-today">النهاردة</span>');
    if (t.status === 'review') out.push('<span class="badge b-wait">مراجعة</span>');
    if (t.waitingOnOwner) out.push('<span class="badge b-wait">قرار المالك</span>');
    if (t.demo) out.push('<span class="badge b-demo">تجريبي</span>');
    return out.join(' ');
  }
  function avatarHtml(p, size) {
    const d = S.dept(p.deptId);
    const color = d ? d.color : '#8ea4c0';
    const cls = size === 'xs' ? 'avatar-xs' : 'pc-avatar';
    return '<span class="' + cls + '" style="background:' + esc(color) + '">' + esc(initials(p.name)) + '</span>';
  }
  function personChip(id) {
    const p = S.person(id);
    if (!p) return '<span class="muted">غير معيّن</span>';
    return '<span class="tc-owner">' + avatarHtml(p, 'xs') + esc(p.name) + '</span>';
  }
  function taskCardHtml(t, opts) {
    const cls = 'task-card' + (S.isLate(t) ? ' is-late' : S.isToday(t) ? ' is-today' : '');
    const pr = S.project(t.projectId);
    return '<div class="' + cls + '" data-task="' + esc(t.id) + '" role="button" tabindex="0">' +
      '<div class="tc-title">' + esc(t.title) + '</div>' +
      '<div class="tc-meta">' + personChip(t.ownerPersonId) +
      '<span>' + esc(pr ? pr.name : 'بدون مشروع') + '</span>' +
      '<span>' + esc(relDue(t)) + '</span></div>' +
      '<div class="tc-meta">' + taskBadges(t) + '</div>' +
      '</div>';
  }

  /* ---------------- today strip ---------------- */
  function renderToday() {
    const el = document.getElementById('todayStrip');
    if (!el) return;
    const b = S.todayBuckets();
    const viewer = global.App ? global.App.viewer() : { type: 'owner' };
    const vis = S.visibleTasks(viewer);
    const inVis = (t) => vis.indexOf(t) >= 0;
    const late = b.late.filter(inVis).length;
    const today = b.today.filter(inVis).length;
    const owner = b.owner.filter(inVis).length;
    const review = b.review.filter(inVis).length;
    el.innerHTML =
      '<button class="pill ' + (late ? 'is-bad' : 'is-ok') + '" data-jump="late" type="button">متأخر <b>' + late + '</b></button>' +
      '<button class="pill ' + (today ? 'is-warn' : 'is-ok') + '" data-jump="today" type="button">النهاردة <b>' + today + '</b></button>' +
      '<button class="pill ' + (owner ? 'is-warn' : 'is-ok') + '" data-jump="owner" type="button">مستني قرارك <b>' + owner + '</b></button>' +
      '<button class="pill" data-jump="review" type="button">بانتظار المراجعة <b>' + review + '</b></button>';
    el.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => global.App.openTodayBucket(btn.getAttribute('data-jump')));
    });
  }

  /* ---------------- nav list (departments + people) ---------------- */
  function renderNav(scene) {
    const el = document.getElementById('navList');
    if (!el) return;
    const rows = [];
    S.state.departments.forEach((d) => {
      rows.push('<button class="nav-item" data-dept="' + esc(d.id) + '" type="button"><span class="dot" style="background:' + esc(d.color) + '"></span>' + esc(d.name) + '</button>');
    });
    S.state.people.forEach((p) => {
      const d = S.dept(p.deptId);
      rows.push('<button class="nav-item" data-person="' + esc(p.id) + '" type="button"><span class="dot" style="background:' + esc(d ? d.color : '#888') + '"></span>' + esc(p.name) + ' <span class="dim">— ' + esc(p.title || '') + '</span></button>');
    });
    el.innerHTML = rows.join('');
    el.querySelectorAll('[data-dept]').forEach((b) => b.addEventListener('click', () => global.App.openDept(b.getAttribute('data-dept'))));
    el.querySelectorAll('[data-person]').forEach((b) => b.addEventListener('click', () => global.App.openPerson(b.getAttribute('data-person'))));
  }

  /* ---------------- side panel ---------------- */
  function sideEmpty() {
    document.getElementById('sideEmpty').hidden = false;
    document.getElementById('sideBody').hidden = true;
  }

  function renderPersonPanel(p) {
    const body = document.getElementById('sideBody');
    document.getElementById('sideEmpty').hidden = true;
    body.hidden = false;
    const d = S.dept(p.deptId);
    const tasks = S.tasksFor(p.id);
    const open = tasks.filter((t) => t.status !== 'done');
    const kindChip = p.kind === 'demo'
      ? '<span class="chip is-demo">عضو تجريبي — للعرض</span>'
      : p.kind === 'assistant'
        ? (p.assistantConnected ? '<span class="chip is-live">مساعد آلي مربوط</span>' : '<span class="chip">مساعد آلي — غير مربوط</span>')
        : p.kind === 'agent'
          ? '<span class="chip is-agent">وكيل آلي — مش شخص</span>'
          : '<span class="chip is-live">موظف حقيقي (بدون تسجيل دخول)</span>';
    const last = tasks.slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
    body.innerHTML =
      '<div class="side-head">' +
        '<div class="side-avatar" style="background:' + esc(d ? d.color : '#8ea4c0') + '">' + esc(initials(p.name)) + '</div>' +
        '<div><div class="side-name">' + esc(p.name) + '</div><div class="side-role">' + esc(p.title || '') + (d ? ' · ' + esc(d.name) : '') + '</div>' +
        '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + kindChip +
        '<span class="chip">' + esc(AVAIL[p.status] || 'متاح') + '</span></div></div>' +
      '</div>' +
      '<div class="row-actions">' +
        '<button class="btn btn-sm" data-act="toggle-avail" type="button">تغيير الحالة</button>' +
        '<button class="btn btn-sm" data-act="assign" type="button">إسناد مهمة</button>' +
        '<button class="btn btn-sm" data-act="walk" type="button">امشِ له</button>' +
        (global.App.canManage() ? '<button class="btn btn-sm btn-ghost" data-act="edit-person" type="button">تعديل</button>' : '') +
      '</div>' +
      (p.note ? '<div class="card-note" style="margin-top:10px">' + esc(p.note) + '</div>' : '') +
      (p.kind === 'agent' ? '<div class="card-note" style="margin-top:6px;border-color:#443a6b">شغل الوكيل ده جاي من ملف office-data.json. التطبيق بيعرضه، ومش بيدّعي إنه حصل تنفيذ جواه.</div>' : '') +
      '<div class="section"><h4>المسؤوليات</h4>' +
        (p.responsibilities && p.responsibilities.length
          ? '<ul>' + p.responsibilities.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>'
          : '<div class="muted">مفيش مسؤوليات مسجلة.</div>') +
      '</div>' +
      '<div class="section"><h4>المهام الحالية (' + open.length + ')</h4>' +
        (open.length ? open.map((t) => taskCardHtml(t)).join('') : '<div class="muted">مفيش مهام مفتوحة.</div>') +
      '</div>' +
      '<div class="section"><h4>آخر تحديث</h4>' +
        (last ? '<div class="card"><div class="card-title">' + esc(last.title) + '</div><div class="card-meta">' + esc((last.updates && last.updates.length ? last.updates[last.updates.length - 1].text : 'اتعملت المهمة')) + '</div></div>' : '<div class="muted">مفيش تحديثات.</div>') +
      '</div>';
    body.querySelectorAll('[data-task]').forEach((n) => n.addEventListener('click', () => global.App.openTask(n.getAttribute('data-task'))));
    body.querySelector('[data-act="toggle-avail"]').addEventListener('click', () => {
      const order = ['available', 'busy', 'away'];
      p.status = order[(order.indexOf(p.status) + 1) % order.length];
      S.commit('person');
      global.App.toast('الحالة بقت: ' + AVAIL[p.status]);
    });
    body.querySelector('[data-act="assign"]').addEventListener('click', () => global.Forms.taskModal(null, { ownerPersonId: p.id, deptId: p.deptId }));
    body.querySelector('[data-act="walk"]').addEventListener('click', () => global.App.walkToPerson(p.id));
    const editBtn = body.querySelector('[data-act="edit-person"]');
    if (editBtn) editBtn.addEventListener('click', () => global.Forms.personModal(p.id));
  }

  function renderDeptPanel(d) {
    const body = document.getElementById('sideBody');
    document.getElementById('sideEmpty').hidden = true;
    body.hidden = false;
    const tasks = S.deptTasks(d.id);
    const open = tasks.filter((t) => t.status !== 'done');
    const people = S.state.people.filter((p) => p.deptId === d.id);
    body.innerHTML =
      '<div class="side-head">' +
        '<div class="side-avatar" style="background:' + esc(d.color) + '">' + esc(initials(d.name)) + '</div>' +
        '<div><div class="side-name">' + esc(d.name) + '</div><div class="side-role">' + people.length + ' شخص · ' + open.length + ' مهمة مفتوحة</div></div>' +
      '</div>' +
      '<div class="row-actions">' +
        '<button class="btn btn-sm" data-act="new-task" type="button">+ مهمة للقسم</button>' +
        '<button class="btn btn-sm" data-act="walk" type="button">امشِ للقسم</button>' +
        (global.App.canManage() ? '<button class="btn btn-sm btn-ghost" data-act="edit-dept" type="button">تعديل القسم</button>' : '') +
      '</div>' +
      '<div class="section"><h4>الفريق</h4>' +
        (people.length ? people.map((p) => '<div class="card" data-person="' + esc(p.id) + '" style="cursor:pointer"><div class="card-title">' + esc(p.name) + '</div><div class="card-meta">' + esc(p.title || '') + ' · ' + esc(AVAIL[p.status]) + '</div></div>').join('') : '<div class="muted">مفيش حد في القسم ده.</div>') +
      '</div>' +
      '<div class="section"><h4>المهام (' + open.length + ')</h4>' +
        (open.length ? open.map((t) => taskCardHtml(t)).join('') : '<div class="muted">مفيش مهام مفتوحة.</div>') +
      '</div>';
    body.querySelectorAll('[data-task]').forEach((n) => n.addEventListener('click', () => global.App.openTask(n.getAttribute('data-task'))));
    body.querySelectorAll('[data-person]').forEach((n) => n.addEventListener('click', () => global.App.openPerson(n.getAttribute('data-person'))));
    body.querySelector('[data-act="new-task"]').addEventListener('click', () => global.Forms.taskModal(null, { deptId: d.id }));
    body.querySelector('[data-act="walk"]').addEventListener('click', () => global.App.walkToDept(d.id));
    const e = body.querySelector('[data-act="edit-dept"]');
    if (e) e.addEventListener('click', () => global.Forms.deptModal(d.id));
  }

  /* ---------------- 2D board ---------------- */
  function renderBoard() {
    const wrap = document.getElementById('boardCols');
    if (!wrap) return;
    const q = (document.getElementById('boardSearch').value || '').trim().toLowerCase();
    const viewer = global.App.viewer();
    let tasks = S.visibleTasks(viewer);
    if (q) {
      tasks = tasks.filter((t) => {
        const pr = S.project(t.projectId);
        const p = S.person(t.ownerPersonId);
        return (t.title + ' ' + (pr ? pr.name : '') + ' ' + (p ? p.name : '')).toLowerCase().indexOf(q) >= 0;
      });
    }
    const cols = ['new', 'progress', 'review', 'done'];
    wrap.innerHTML = cols.map((st) => {
      const list = tasks.filter((t) => t.status === st);
      return '<div class="col" data-col="' + st + '">' +
        '<div class="col-head"><span class="col-title">' + STATUS[st] + '</span><span class="col-count">' + list.length + '</span></div>' +
        (list.length ? list.map((t) => taskCardHtml(t)).join('') : '<div class="muted" style="padding:8px 2px;font-size:12px">فاضي</div>') +
        '</div>';
    }).join('');
    wrap.querySelectorAll('[data-task]').forEach((n) => {
      n.addEventListener('click', () => global.App.openTask(n.getAttribute('data-task')));
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter') global.App.openTask(n.getAttribute('data-task')); });
    });
  }

  global.UI = {
    esc, initials, fmtDate, relDue, taskBadges, taskCardHtml, personChip, avatarHtml,
    renderToday, renderNav, renderPersonPanel, renderDeptPanel, renderBoard, sideEmpty,
    STATUS, AVAIL
  };
})(window);
