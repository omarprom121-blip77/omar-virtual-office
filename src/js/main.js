/* main.js — التطبيق: الربط بين الحالة والواجهة والمكتب ثلاثي الأبعاد */
(function (global) {
  'use strict';
  const S = global.Store, U = S.util, UI = global.UI;

  const App = {
    view: 'office',
    renderer: null,
    controls: null,
    scene: null,
    viewerMode: { type: 'owner', personId: null, projectId: null },
    raf: null,
    lastT: 0,

    viewer() { return this.viewerMode; },
    canManage() { return this.viewerMode.type === 'owner'; },

    async init() {
      await S.load();
      document.documentElement.style.setProperty('--accent', S.state.brand.accent);
      this.dataFile = { pending: false, seeded: false, error: '', version: null, updatedAt: null };
      if (global.DataFile) {
        try {
          const r = await global.DataFile.bootstrap();
          this.dataFile.pending = !!r.pending;
          this.dataFile.seeded = !!r.seeded;
          this.dataFile.version = S.state.meta.fileVersion;
          const lf = global.DataFile.lastFile;
          this.dataFile.fileVersion = lf && lf.meta && lf.meta.version !== undefined ? lf.meta.version : null;
          this.dataFile.updatedAt = S.state.meta.fileUpdatedAt;
          this.dataFile.error = global.DataFile.lastError || '';
        } catch (err) { this.dataFile.error = String(err.message || err); }
      }
      this.applyBrand();
      const canvas = document.getElementById('scene3d');
      const minimap = document.getElementById('minimap');
      this.renderer = new global.Renderer(canvas, minimap);
      this.controls = new global.Controls(this.renderer, canvas, minimap, (pick) => this.onPick(pick));
      this.rebuildScene();
      this.bindChrome();
      this.bindResize();
      this.renderDataBanner();
      this.selectView(this.view);
      this.refresh();
      this.startLoop();
      if (global.AI) global.AI.probe().then(() => { if (this.view === 'office' && this._aiOpen) global.AI.renderAgain(); });
      S.subscribe((state, reason) => {
        if (reason === 'saving') this.setSave('saving');
        if (reason === 'saved') this.setSave('saved');
        if (reason === 'error') this.setSave('error');
      });
      this.setSave('ready');
    },

    applyBrand() {
      const b = S.state.brand;
      document.getElementById('brandName').textContent = b.name;
      document.getElementById('brandField').textContent = b.field || '';
      document.getElementById('brandMark').textContent = (b.name || 'م').trim().slice(0, 1);
      document.title = 'المكتب الافتراضي — ' + b.name;
      const lt = document.getElementById('leadsTab');
      if (lt) lt.hidden = !S.state.settings.showLeads;
    },

    bindChrome() {
      document.querySelectorAll('#tabs .tab').forEach((tab) => {
        tab.addEventListener('click', () => this.selectView(tab.getAttribute('data-view')));
      });
      document.getElementById('modalClose').addEventListener('click', () => global.Forms.closeModal());
      document.getElementById('modalBackdrop').addEventListener('click', (e) => {
        if (e.target.id === 'modalBackdrop') global.Forms.closeModal();
      });
      document.getElementById('viewerChip').addEventListener('click', () => this.cycleViewer());
      const bn = document.getElementById('boardNewTask'); if (bn) bn.addEventListener('click', () => global.Forms.taskModal(null));
      const tn = document.getElementById('teamNewPerson'); if (tn) tn.addEventListener('click', () => global.Forms.personModal(null));
      const kn = document.getElementById('tasksNewTask'); if (kn) kn.addEventListener('click', () => global.Forms.taskModal(null));
      const ln = document.getElementById('leadNew'); if (ln) ln.addEventListener('click', () => global.Forms.leadModal(null));
      const bs = document.getElementById('boardSearch'); if (bs) bs.addEventListener('input', () => UI.renderBoard());
      const fs = document.getElementById('taskFilterStatus'); if (fs) fs.addEventListener('change', () => global.UI2.renderTasks());
      const fd = document.getElementById('taskFilterDept'); if (fd) fd.addEventListener('change', () => global.UI2.renderTasks());
    },

    bindResize() {
      const onResize = () => { this.renderer.resize(); };
      global.addEventListener('resize', onResize);
      global.addEventListener('orientationchange', () => setTimeout(onResize, 200));
      onResize();
    },

    startLoop() {
      const step = (t) => {
        const dt = Math.min(0.05, (t - this.lastT) / 1000 || 0.016);
        this.lastT = t;
        if (this.view === 'office') {
          this.controls.update(dt);
          this.renderer.resize();
          this.renderer.draw(t);
          this.renderer.drawMinimap();
        }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    },

    selectView(name) {
      this.view = name;
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === 'view-' + name));
      document.querySelectorAll('#tabs .tab').forEach((t) => t.classList.toggle('is-active', t.getAttribute('data-view') === name));
      if (name === 'office') { this.renderer.resize(); }
      this.refresh();
    },

    rebuildScene() {
      this.scene = global.Scene.build(S.state);
      this.renderer.setScene(this.scene);
      const cam = this.renderer.cam;
      if (this.controls.blocked(cam.x, cam.z)) { cam.x = 0; cam.z = 6; cam.yaw = Math.PI; }
      UI.renderNav(this.scene);
    },

    dataFileSummary() {
      const d = this.dataFile || {};
      const bits = [];
      if (d.error) bits.push(d.error);
      else bits.push('مقروء من الريبو');
      bits.push('نسخة الملف: ' + (d.version == null ? 'غير محددة' : d.version));
      if (d.updatedAt) bits.push('آخر تحديث في الملف: ' + new Date(d.updatedAt).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
      if (S.state.meta.importedAt) bits.push('آخر استيراد: ' + new Date(S.state.meta.importedAt).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
      if (d.pending) bits.push('فيه نسخة أحدث مستنية الاستيراد');
      return bits.join(' · ');
    },

    renderDataBanner() {
      const el = document.getElementById('dataBanner');
      if (!el) return;
      const d = this.dataFile || {};
      if (!d.pending) { el.hidden = true; el.innerHTML = ''; return; }
      el.hidden = false;
      el.innerHTML = '<span>فيه نسخة أحدث من <b>office-data.json</b>' +
        (d.fileVersion != null ? ' (نسخة الملف ' + UI.esc(String(d.fileVersion)) + ')' : '') +
        (d.version != null ? ' — اللي عندك نسخة ' + UI.esc(String(d.version)) : '') + '.</span>' +
        '<button class="btn btn-sm btn-primary" id="dfBannerImport" type="button">استيراد</button>' +
        '<button class="btn btn-sm btn-ghost" id="dfBannerDismiss" type="button">مش دلوقتي</button>';
      el.querySelector('#dfBannerImport').addEventListener('click', () => this.importDataFile());
      el.querySelector('#dfBannerDismiss').addEventListener('click', () => { el.hidden = true; });
    },

    importDataFile() {
      const st = S.state;
      this.confirm('استيراد office-data.json',
        'هيستبدل الأقسام (' + st.departments.length + ') والأشخاص (' + st.people.filter((p) => p.kind !== 'assistant').length + ') والمهام (' + st.tasks.length + ') اللي عندك دلوقتي ببيانات الملف. أي تعديل محلي عملته هيتمسح. العملاء المحتملون والإعدادات مش بيتلمسوا.',
        async () => {
          const r = await global.DataFile.importNow();
          if (!r.ok) return this.toast(r.error || 'الاستيراد فشل');
          this.dataFile.pending = false;
          this.dataFile.version = S.state.meta.fileVersion;
          this.dataFile.fileVersion = this.dataFile.fileVersion;
          const lf = global.DataFile.lastFile;
          this.dataFile.fileVersion = lf && lf.meta && lf.meta.version !== undefined ? lf.meta.version : null;
          this.dataFile.updatedAt = S.state.meta.fileUpdatedAt;
          this.rebuildScene();
          this.refresh();
          this.renderDataBanner();
          UI.sideEmpty();
          this.toast('تم الاستيراد من الملف');
        });
    },

    importLocalFile() {
      const input = document.getElementById('dataFileInput');
      if (!input) return;
      input.value = '';
      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const st = S.state;
        this.confirm('استيراد ملف من جهازك',
          'هيقرا الملف اللي اخترته (' + UI.esc(file.name) + ') ويستبدل الأقسام (' + st.departments.length + ') والأشخاص (' + st.people.filter((p) => p.kind !== 'assistant').length + ') والمهام (' + st.tasks.length + ') اللي عندك. الملف مش بيترفع لأي مكان، وبيتقرا هنا في المتصفح بس.',
          async () => {
            try {
              await global.DataFile.importFromFileObject(file);
              this.dataFile.pending = false;
              this.dataFile.version = S.state.meta.fileVersion;
              this.dataFile.fileVersion = S.state.meta.fileVersion;
              this.rebuildScene();
              this.refresh();
              UI.sideEmpty();
              this.toast('تم الاستيراد من ' + file.name);
            } catch (err) {
              this.toast('الملف مش صالح: ' + (err.message || err));
            }
          });
      };
      input.click();
    },

    exportSchema() {
      try {
        const blob = new Blob([JSON.stringify(global.DataFile.exportSchema(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'office-data.json';
        document.body.appendChild(a); a.click(); a.remove();
        this.toast('اتنزّل office-data.json');
      } catch (e) { this.toast('المتصفح منع التنزيل'); }
    },

    refresh() {
      this.applyBrand();
      this.renderDataBanner();
      UI.renderToday();
      UI.renderBoard();
      global.UI2.renderTeam();
      global.UI2.renderTasks();
      global.UI2.renderLeads();
      global.UI2.renderSettings();
      const chip = document.getElementById('viewerChipText');
      const v = this.viewerMode;
      chip.textContent = v.type === 'owner' ? 'المالك' : v.type === 'client'
        ? 'عميل: ' + (S.project(v.projectId) ? S.project(v.projectId).name : '—')
        : 'فريق: ' + (S.person(v.personId) ? S.person(v.personId).name : '—');
      if (S.state.settings.showLeads === false && this.view === 'leads') this.selectView('board');
    },

    cycleViewer() {
      const modes = [{ type: 'owner' }];
      S.state.people.filter((p) => p.kind !== 'owner').forEach((p) => modes.push({ type: 'person', personId: p.id }));
      S.state.projects.filter((p) => p.clientPortal).forEach((pr) => modes.push({ type: 'client', projectId: pr.id }));
      const cur = this.viewerMode;
      let idx = modes.findIndex((m) => m.type === cur.type && (m.personId || m.projectId) === (cur.personId || cur.projectId));
      idx = (idx + 1) % modes.length;
      this.viewerMode = Object.assign({ personId: null, projectId: null }, modes[idx]);
      const label = this.viewerMode.type === 'owner' ? 'وضع المالك: كل الصلاحيات'
        : this.viewerMode.type === 'client' ? 'وضع عرض العميل: بيشوف مهام مشروعه بس'
        : 'وضع عرض عضو الفريق: بيشوف اللي مسموح له بس';
      this.toast(label);
      this.refresh();
    },

    onPick(pick) {
      if (!pick) { UI.sideEmpty(); return; }
      if (pick.kind === 'person') this.openPerson(pick.id, true);
      else if (pick.kind === 'dept') this.openDept(pick.id);
      else if (pick.kind === 'board') this.openTodayBucket('review');
      else if (pick.kind === 'reception') this.openTodayBucket('today');
      else if (pick.kind === 'meeting') this.openMeeting();
    },

    openPerson(id, fromScene) {
      const p = S.person(id); if (!p) return;
      if (this.view !== 'office') this.selectView('office');
      if (p.kind === 'assistant' && global.AI) {
        this._aiOpen = true;
        document.getElementById('sideEmpty').hidden = true;
        const body = document.getElementById('sideBody');
        body.hidden = false;
        global.AI.render(body);
        if (global.AI.status === 'unknown') global.AI.probe().then(() => global.AI.renderAgain());
        if (fromScene) this.walkToPerson(id, true);
        return;
      }
      UI.renderPersonPanel(p);
      if (fromScene) this.walkToPerson(id, true);
    },

    openDept(id) {
      const d = S.dept(id); if (!d) return;
      if (this.view !== 'office') this.selectView('office');
      UI.renderDeptPanel(d);
    },

    walkToPerson(id, keep) {
      const av = (this.scene.avatars || []).find((a) => a.id === id);
      if (!av) return;
      this.controls.walkTo(av.x, av.z + 2.0);
      if (!keep) this.openPerson(id);
    },

    walkToDept(id) {
      const z = (this.scene.zones || []).find((x) => x.id === id);
      if (!z) return;
      this.controls.walkTo(z.x, z.z + z.d / 2 + 1.2);
    },

    openTask(id) {
      const t = S.task(id); if (!t) return;
      const p = S.person(t.ownerPersonId), d = S.dept(t.deptId), pr = S.project(t.projectId);
      const nexts = ['new', 'progress', 'review', 'done'];
      const steps = nexts.map((s) => '<button class="btn btn-sm' + (t.status === s ? ' btn-primary' : '') + '" data-move="' + s + '" type="button">' + UI.STATUS[s] + '</button>').join('');
      const handovers = (t.handovers || []).map((h) =>
        '<div class="card"><div class="card-title">' + UI.esc(S.dept(h.fromDept) ? S.dept(h.fromDept).name : '—') + ' ← ' + UI.esc(S.dept(h.toDept) ? S.dept(h.toDept).name : '—') + '</div>' +
        '<div class="card-meta">سلّم: ' + UI.esc(S.person(h.byPerson) ? S.person(h.byPerson).name : '—') + ' · صاحب الخطوة الجاية: ' + UI.esc(S.person(h.nextOwner) ? S.person(h.nextOwner).name : '—') + '</div>' +
        '<div class="card-note">' + UI.esc(h.what) + '</div></div>').join('');
      const updates = (t.updates || []).slice(-4).reverse().map((u) =>
        '<div class="card-note">• ' + UI.esc(u.text) + ' <span class="dim">(' + new Date(u.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ')</span></div>').join('');
      const m = global.Forms.openModal(t.title,
        '<div class="tc-meta" style="margin-bottom:12px">' +
          '<span class="status-pill s-' + t.status + '">' + UI.STATUS[t.status] + '</span>' +
          '<span class="badge">' + UI.esc(pr ? pr.name : 'بدون مشروع') + '</span>' +
          '<span class="badge">' + UI.esc(d ? d.name : '—') + '</span>' +
          '<span class="badge">' + UI.esc(UI.relDue(t)) + '</span>' +
          (t.demo ? '<span class="badge b-demo">بيانات تجريبية</span>' : '') +
        '</div>' +
        '<div class="section"><h4>المسؤول عن التسليم</h4><div>' + UI.esc(p ? p.name + ' — ' + (p.title || '') : 'غير معيّن') + '</div>' +
          (p && p.kind === 'agent' ? '<div class="card-note" style="margin-top:6px">المسؤول وكيل آلي. الحالة اللي فوق جاية من ملف البيانات، ومش دليل إن حد شاف أو نفّذ حاجة في التطبيق.</div>' : '') +
        '</div>' +
        '<div class="section"><h4>المخرج المطلوب</h4><div>' + UI.esc(t.output || '—') + '</div></div>' +
        (t.waitingOnOwner ? '<div class="card" style="border-color:#5a4620"><div class="card-title">مستني قرارك</div><div class="card-note">المهمة دي واقفة على موافقة المالك.</div></div>' : '') +
        '<div class="section"><h4>نقل الحالة</h4><div class="row-actions">' + steps + '</div></div>' +
        '<div class="section"><h4>التسليمات بين الأقسام</h4>' + (handovers || '<div class="muted">مفيش تسليمات مسجلة.</div>') + '</div>' +
        '<div class="section"><h4>آخر التحديثات</h4>' + (updates || '<div class="muted">مفيش تحديثات.</div>') + '</div>',
        '<button class="btn btn-primary" id="tkEdit" type="button">تعديل المهمة</button>' +
        '<button class="btn btn-ghost" id="tkHandover" type="button">تسليم لقسم تاني</button>' +
        '<button class="btn btn-ghost" id="tkClose" type="button">إغلاق</button>');
      m.body.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => {
        const to = b.getAttribute('data-move');
        const prev = t.status;
        t.status = to;
        t.updatedAt = new Date().toISOString();
        t.updates.push({ at: new Date().toISOString(), by: 'owner', text: 'الحالة اتغيّرت من «' + UI.STATUS[prev] + '» إلى «' + UI.STATUS[to] + '»' });
        if (to === 'done') t.waitingOnOwner = false;
        S.commit('task');
        global.Forms.closeModal();
        this.refresh();
        this.toast('المهمة بقت: ' + UI.STATUS[to]);
      }));
      m.foot.querySelector('#tkClose').addEventListener('click', () => global.Forms.closeModal());
      m.foot.querySelector('#tkEdit').addEventListener('click', () => global.Forms.taskModal(t.id));
      m.foot.querySelector('#tkHandover').addEventListener('click', () => global.Forms.handoverModal(t.id));
    },

    openTodayBucket(kind) {
      const b = S.todayBuckets();
      const vis = S.visibleTasks(this.viewerMode);
      const map = { late: b.late, today: b.today, owner: b.owner, review: b.review };
      const titles = { late: 'المتأخر', today: 'المستحق النهاردة', owner: 'مستني قرارك', review: 'بانتظار المراجعة' };
      const list = (map[kind] || []).filter((t) => vis.indexOf(t) >= 0);
      const m = global.Forms.openModal(titles[kind] + ' (' + list.length + ')',
        list.length ? list.map((t) => UI.taskCardHtml(t)).join('') : '<p class="muted">مفيش حاجة هنا دلوقتي.</p>',
        '<button class="btn btn-ghost" id="tbClose" type="button">إغلاق</button>');
      m.body.querySelectorAll('[data-task]').forEach((n) => n.addEventListener('click', () => {
        global.Forms.closeModal();
        this.openTask(n.getAttribute('data-task'));
      }));
      m.foot.querySelector('#tbClose').addEventListener('click', () => global.Forms.closeModal());
    },

    openMeeting() {
      const m = global.Forms.openModal('غرفة الاجتماعات',
        '<p class="muted">مساحة اجتماعات. مفيش ربط بكالندر، فالمتابعة هنا يدوية: اكتب قرارات الاجتماع كتحديث على المهام.</p>' +
        '<div class="section"><h4>مهام بانتظار المراجعة</h4>' +
        (S.state.tasks.filter((t) => t.status === 'review').map((t) => UI.taskCardHtml(t)).join('') || '<div class="muted">مفيش.</div>') + '</div>',
        '<button class="btn btn-ghost" id="mtClose" type="button">إغلاق</button>');
      m.body.querySelectorAll('[data-task]').forEach((n) => n.addEventListener('click', () => { global.Forms.closeModal(); this.openTask(n.getAttribute('data-task')); }));
      m.foot.querySelector('#mtClose').addEventListener('click', () => global.Forms.closeModal());
    },

    confirm(title, text, onYes) {
      const m = global.Forms.openModal(title, '<p class="muted">' + UI.esc(text) + '</p>',
        '<button class="btn btn-danger" id="cfYes" type="button">تأكيد</button><button class="btn btn-ghost" id="cfNo" type="button">إلغاء</button>');
      m.foot.querySelector('#cfNo').addEventListener('click', () => global.Forms.closeModal());
      m.foot.querySelector('#cfYes').addEventListener('click', () => { global.Forms.closeModal(); onYes(); });
    },

    deletePerson(id) {
      const p = S.person(id); if (!p) return;
      if (p.kind === 'owner') return this.toast('مينفعش تحذف المالك');
      const assigned = S.openTasksFor(id).length;
      this.confirm('حذف ' + p.name, 'هيتحذف الشخص.' + (assigned ? ' عنده ' + assigned + ' مهمة مفتوحة هتفضل موجودة بدون مسؤول.' : ''), () => {
        S.state.people = S.state.people.filter((x) => x.id !== id);
        if (this.viewerMode.personId === id) this.viewerMode = { type: 'owner', personId: null, projectId: null };
        S.commit('person');
        this.rebuildScene();
        this.refresh();
        UI.sideEmpty();
        this.toast('اتحذف الشخص');
      });
    },

    deleteDept(id) {
      const d = S.dept(id); if (!d) return;
      const people = S.state.people.filter((p) => p.deptId === id).length;
      const tasks = S.state.tasks.filter((t) => t.deptId === id).length;
      this.confirm('حذف قسم ' + d.name, 'هيتحذف القسم.' + (people ? ' فيه ' + people + ' شخص هيفضلوا بدون قسم.' : '') + (tasks ? ' و' + tasks + ' مهمة هتفضل بدون قسم.' : ''), () => {
        S.state.departments = S.state.departments.filter((x) => x.id !== id);
        S.commit('dept');
        this.rebuildScene();
        this.refresh();
        UI.sideEmpty();
        this.toast('اتحذف القسم');
      });
    },

    deleteProject(id) {
      const pr = S.project(id); if (!pr) return;
      this.confirm('حذف مشروع ' + pr.name, 'المهام هتفضل موجودة بدون مشروع.', () => {
        S.state.projects = S.state.projects.filter((x) => x.id !== id);
        S.state.tasks.forEach((t) => { if (t.projectId === id) t.projectId = ''; });
        S.commit('project');
        this.refresh();
        this.toast('اتحذف المشروع');
      });
    },

    deleteLead(id) {
      this.confirm('حذف العميل المحتمل', 'هيتحذف من القائمة.', () => {
        S.state.leads = S.state.leads.filter((x) => x.id !== id);
        S.commit('lead');
        this.refresh();
      });
    },

    wipeDemo() {
      this.confirm('حذف البيانات التجريبية', 'هتتشال كل المهام والأشخاص والأقسام التجريبية، وهيفضل المالك والقسم الأساسي.', async () => {
        await S.wipe();
        this.rebuildScene();
        this.refresh();
        UI.sideEmpty();
        this.toast('اتشالت البيانات التجريبية');
      });
    },

    resetAll() {
      this.confirm('إرجاع كل حاجة للبداية', 'هيتم استبدال كل البيانات بالنسخة التجريبية الأصلية.', async () => {
        await S.reset(true);
        this.rebuildScene();
        this.refresh();
        this.toast('رجعت للبداية');
      });
    },

    exportData() {
      try {
        const blob = new Blob([JSON.stringify(S.state, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'office-backup.json';
        document.body.appendChild(a); a.click(); a.remove();
        this.toast('اتعمل ملف النسخة الاحتياطية');
      } catch (e) { this.toast('المتصفح منع التنزيل — جرّب من متصفح تاني'); }
    },

    setSave(state) {
      const el = document.getElementById('savePill');
      if (!el) return;
      const map = { ready: 'جاهز', saving: 'بيحفظ…', saved: 'محفوظ ✓', error: 'مشكلة في الحفظ' };
      el.textContent = map[state] || '';
      el.className = 'save-pill' + (state === 'saving' ? ' is-saving' : state === 'saved' ? ' is-saved' : '');
    },

    toast(msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.hidden = false;
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => { el.hidden = true; }, 2200);
    }
  };

  global.App = App;
  document.addEventListener('DOMContentLoaded', () => { App.init().catch((e) => { console.error(e); }); });
})(window);
