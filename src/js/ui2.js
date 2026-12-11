/* ui2.js — شاشات الفريق والمهام والعملاء والإعدادات */
(function (global) {
  'use strict';
  const S = global.Store, U = S.util, UI = global.UI;
  const esc = UI.esc;

  /* ---------------- team ---------------- */
  function renderTeam() {
    const grid = document.getElementById('peopleGrid');
    if (!grid) return;
    const manage = global.App.canManage();
    const viewer = global.App.viewer();
    let people = S.state.people;
    if (viewer.type === 'person') people = people.filter((p) => p.id === viewer.personId);
    if (!people.length) {
      grid.innerHTML = '<div class="panel"><p class="muted">مفيش أشخاص. اضغط «+ إضافة شخص».</p></div>';
      return;
    }
    grid.innerHTML = people.map((p) => {
      const d = S.dept(p.deptId);
      const open = S.openTasksFor(p.id).length;
      const kind = p.kind === 'demo' ? '<span class="badge b-demo">تجريبي</span>'
        : p.kind === 'assistant' ? '<span class="badge">مساعد آلي' + (p.assistantConnected ? ' مربوط' : ' غير مربوط') + '</span>'
        : p.kind === 'agent' ? '<span class="badge b-agent">وكيل آلي</span>'
        : '<span class="badge">موظف</span>';
      return '<div class="person-card" data-person="' + esc(p.id) + '">' +
        '<div class="pc-head">' + UI.avatarHtml(p) +
        '<div><div class="pc-name">' + esc(p.name) + '</div><div class="pc-role">' + esc(p.title || '') + '</div></div></div>' +
        '<div class="pc-tags">' + kind +
        '<span class="badge">' + esc(d ? d.name : 'بدون قسم') + '</span>' +
        '<span class="badge">' + esc(UI.AVAIL[p.status] || 'متاح') + '</span></div>' +
        '<div class="pc-foot">' + open + ' مهمة مفتوحة' + (p.isDemo ? ' · عضو تجريبي' : '') + '</div>' +
        (manage ? '<div class="row-actions">' +
          '<button class="btn btn-sm" data-edit="' + esc(p.id) + '" type="button">تعديل</button>' +
          (p.kind === 'demo' ? '<button class="btn btn-sm btn-danger" data-del="' + esc(p.id) + '" type="button">حذف العضو التجريبي</button>' : '') +
          '</div>' : '') +
        '</div>';
    }).join('');
    grid.querySelectorAll('[data-person]').forEach((n) => n.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit],[data-del]')) return;
      global.App.openPerson(n.getAttribute('data-person'));
    }));
    grid.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => global.Forms.personModal(b.getAttribute('data-edit'))));
    grid.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => global.App.deletePerson(b.getAttribute('data-del'))));
    const sub = document.getElementById('teamSub');
    const demo = S.state.people.filter((p) => p.kind === 'demo').length;
    if (sub) sub.textContent = S.state.people.length + ' شخص · ' + demo + ' منهم أعضاء تجريبيون (تقدر تحذفهم من هنا)';
  }

  /* ---------------- tasks table ---------------- */
  function renderTasks() {
    const body = document.getElementById('taskTableBody');
    if (!body) return;
    const st = document.getElementById('taskFilterStatus').value;
    const dep = document.getElementById('taskFilterDept').value;
    const sel = document.getElementById('taskFilterDept');
    if (sel.options.length <= 1) {
      S.state.departments.forEach((d) => {
        const o = document.createElement('option'); o.value = d.id; o.textContent = d.name; sel.appendChild(o);
      });
    }
    let list = S.visibleTasks(global.App.viewer());
    if (st) list = list.filter((t) => t.status === st);
    if (dep) list = list.filter((t) => t.deptId === dep);
    list = list.slice().sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    body.innerHTML = list.length ? list.map((t) => {
      const p = S.person(t.ownerPersonId), d = S.dept(t.deptId), pr = S.project(t.projectId);
      return '<tr data-task="' + esc(t.id) + '">' +
        '<td><b>' + esc(t.title) + '</b>' + (t.demo ? ' <span class="badge b-demo">تجريبي</span>' : '') + '</td>' +
        '<td>' + esc(pr ? pr.name : '—') + '</td>' +
        '<td>' + esc(p ? p.name : 'غير معيّن') + '</td>' +
        '<td>' + esc(d ? d.name : '—') + '</td>' +
        '<td>' + esc(UI.relDue(t)) + '</td>' +
        '<td><span class="status-pill s-' + esc(t.status) + '">' + esc(UI.STATUS[t.status]) + '</span></td>' +
        '<td class="muted">' + esc(t.output || '—') + '</td>' +
        '<td><button class="btn btn-sm" data-open="' + esc(t.id) + '" type="button">فتح</button></td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="8" class="muted" style="padding:18px">مفيش مهام مطابقة.</td></tr>';
    body.querySelectorAll('[data-task]').forEach((tr) => tr.addEventListener('click', () => global.App.openTask(tr.getAttribute('data-task'))));
  }

  /* ---------------- leads ---------------- */
  function renderLeads() {
    const wrap = document.getElementById('leadsList');
    if (!wrap) return;
    const list = S.state.leads;
    wrap.innerHTML = list.length ? list.map((l) => {
      const due = l.nextDate ? U.daysBetween(U.todayISO(), l.nextDate) : null;
      const dueTxt = due == null ? 'بدون موعد' : due < 0 ? 'متأخر ' + Math.abs(due) + ' يوم' : due === 0 ? 'النهاردة' : 'بعد ' + due + ' يوم';
      return '<div class="lead-card">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">' +
        '<b>' + esc(l.name) + '</b><span class="lead-stage">' + esc(l.stage || 'جديد') + '</span></div>' +
        '<div class="muted" style="margin-top:6px">آخر تواصل: ' + esc(l.lastContact ? UI.fmtDate(l.lastContact) : '—') + '</div>' +
        '<div style="margin-top:6px;font-size:13px">الخطوة الجاية: ' + esc(l.nextAction || '—') + '</div>' +
        '<div class="muted" style="font-size:12px">' + esc(dueTxt) + (l.nextDate ? ' (' + esc(UI.fmtDate(l.nextDate)) + ')' : '') + '</div>' +
        (l.note ? '<div class="card-note">' + esc(l.note) + '</div>' : '') +
        '<div class="row-actions">' +
        '<button class="btn btn-sm" data-edit-lead="' + esc(l.id) + '" type="button">تعديل</button>' +
        '<button class="btn btn-sm" data-log-lead="' + esc(l.id) + '" type="button">سجّل تواصل</button>' +
        (global.App.canManage() ? '<button class="btn btn-sm btn-danger" data-del-lead="' + esc(l.id) + '" type="button">حذف</button>' : '') +
        '</div></div>';
    }).join('') : '<div class="panel"><p class="muted">مفيش عملاء محتملين. ضيف أول واحد.</p></div>';
    wrap.querySelectorAll('[data-edit-lead]').forEach((b) => b.addEventListener('click', () => global.Forms.leadModal(b.getAttribute('data-edit-lead'))));
    wrap.querySelectorAll('[data-log-lead]').forEach((b) => b.addEventListener('click', () => global.Forms.logContact(b.getAttribute('data-log-lead'))));
    wrap.querySelectorAll('[data-del-lead]').forEach((b) => b.addEventListener('click', () => global.App.deleteLead(b.getAttribute('data-del-lead'))));
  }

  /* ---------------- settings ---------------- */
  const PALETTE = ['#f0b429', '#3ddc97', '#63b3ed', '#c7b3ff', '#ffb454', '#ff6b6b', '#2dd4bf', '#f472b6'];
  function renderSettings() {
    const wrap = document.getElementById('settingsWrap');
    if (!wrap) return;
    if (!global.App.canManage()) {
      wrap.innerHTML = '<div class="panel"><h3>الإعدادات للمالك فقط</h3><p class="muted">إنت دلوقتي في وضع عرض ' +
        (global.App.viewer().type === 'client' ? 'عميل' : 'عضو فريق') + '. ارجع لوضع المالك من الزر فوق عشان تعدّل.</p></div>';
      return;
    }
    const st = S.state;
    const sw = (cur, key) => PALETTE.map((c) => '<button class="swatch' + (c === cur ? ' is-on' : '') + '" data-swatch="' + key + '" data-color="' + c + '" style="background:' + c + '" type="button" aria-label="' + c + '"></button>').join('');
    wrap.innerHTML =
      '<div class="panel"><h3>هوية المكتب</h3><p class="muted">أي تعديل هنا يتحفظ فورًا ويظهر في المكتب 3D.</p>' +
        '<div class="grid2">' +
          '<label class="field"><span>اسم الشركة</span><input class="input" id="setName" value="' + esc(st.brand.name) + '"></label>' +
          '<label class="field"><span>المجال / الخدمات</span><input class="input" id="setField" value="' + esc(st.brand.field) + '"></label>' +
        '</div>' +
        '<label class="field"><span>سطر تعريفي</span><input class="input" id="setTagline" value="' + esc(st.brand.tagline || '') + '"></label>' +
        '<label class="field"><span>لون الهوية</span><div class="swatches">' + sw(st.brand.accent, 'accent') + '</div></label>' +
        '<label class="field"><span>لون الحوائط</span><div class="swatches">' + sw(st.brand.wall, 'wall') + '</div></label>' +
        '<label class="field"><span>لون الأرضية</span><div class="swatches">' + sw(st.brand.floor, 'floor') + '</div></label>' +
        '<label class="field"><span>شكل تخطيط المكتب</span><select class="input" id="setLayout">' +
          '<option value="open"' + (st.brand.layout === 'open' ? ' selected' : '') + '>مفتوح (أقسام متجاورة)</option>' +
          '<option value="rows"' + (st.brand.layout === 'rows' ? ' selected' : '') + '>صفوف (قسمين فوق وتلاتة تحت)</option>' +
          '<option value="u"' + (st.brand.layout === 'u' ? ' selected' : '') + '>حرف U (الأقسام على الجوانب)</option>' +
        '</select></label>' +
      '</div>' +

      '<div class="panel"><h3>الأقسام</h3><p class="muted">كل قسم له لون ومكان في المكتب. تقدر تضيف أو تحذف.</p>' +
        st.departments.map((d) => '<div class="list-row"><span class="dot" style="background:' + esc(d.color) + '"></span>' +
          '<div class="grow"><b>' + esc(d.name) + '</b><div class="dim">' + S.state.people.filter((p) => p.deptId === d.id).length + ' شخص · ' + S.deptTasks(d.id).filter((t) => t.status !== 'done').length + ' مهمة مفتوحة</div></div>' +
          '<button class="btn btn-sm" data-edit-dept="' + esc(d.id) + '" type="button">تعديل</button>' +
          '<button class="btn btn-sm btn-danger" data-del-dept="' + esc(d.id) + '" type="button">حذف</button></div>').join('') +
        '<div class="row-actions"><button class="btn btn-sm btn-primary" id="addDept" type="button">+ قسم جديد</button></div>' +
      '</div>' +

      '<div class="panel"><h3>الأشخاص</h3><p class="muted">الأعضاء التجريبيون مكتوب عليهم «تجريبي». عدّل الاسم والدور، أو احذفهم واستبدلهم بالفريق الحقيقي.</p>' +
        st.people.map((p) => '<div class="list-row">' + UI.avatarHtml(p, 'xs') +
          '<div class="grow"><b>' + esc(p.name) + '</b> <span class="dim">' + esc(p.title || '') + '</span>' +
          (p.kind === 'demo' ? ' <span class="badge b-demo">تجريبي</span>' : '') +
          '<div class="dim">' + esc(S.dept(p.deptId) ? S.dept(p.deptId).name : 'بدون قسم') + ' · صلاحية الرؤية: ' + esc(p.perms && p.perms.see === 'all' ? 'كل المهام' : p.perms && p.perms.see === 'dept' ? 'مهام القسم' : 'مهامه فقط') + '</div></div>' +
          '<button class="btn btn-sm" data-edit-person="' + esc(p.id) + '" type="button">تعديل</button>' +
          '<button class="btn btn-sm btn-danger" data-del-person="' + esc(p.id) + '" type="button">حذف</button></div>').join('') +
        '<div class="row-actions"><button class="btn btn-sm btn-primary" id="addPerson" type="button">+ شخص جديد</button></div>' +
      '</div>' +

      '<div class="panel"><h3>المشاريع</h3><p class="muted">كل مهمة بتتربط بمشروع. مشروع العميل هو اللي بيظهر في بوابة العميل.</p>' +
        (st.projects.length ? st.projects.map((pr) => '<div class="list-row"><div class="grow"><b>' + esc(pr.name) + '</b><div class="dim">' + esc(pr.client || 'بدون عميل') + ' · ' + S.state.tasks.filter((t) => t.projectId === pr.id).length + ' مهمة' + (pr.clientPortal ? ' · بوابة عميل مفعّلة' : '') + '</div></div>' +
          '<button class="btn btn-sm" data-edit-project="' + esc(pr.id) + '" type="button">تعديل</button>' +
          '<button class="btn btn-sm btn-danger" data-del-project="' + esc(pr.id) + '" type="button">حذف</button></div>').join('') : '<p class="muted">مفيش مشاريع.</p>') +
        '<div class="row-actions"><button class="btn btn-sm btn-primary" id="addProject" type="button">+ مشروع جديد</button></div>' +
      '</div>' +

      '<div class="panel"><h3>الأهداف والقسم الظاهر</h3>' +
        '<label class="toggle"><input type="checkbox" id="setShowLeads"' + (st.settings.showLeads ? ' checked' : '') + '> إظهار قسم «العملاء المحتملون» (شيل العلامة لو مش بتشتغل بالمبيعات)</label>' +
        '<label class="field"><span>الأهداف الثلاثة (سطر لكل هدف)</span><textarea class="input" id="setGoals" rows="3">' + esc((st.goals || []).join('\n')) + '</textarea></label>' +
      '</div>' +

      '<div class="panel"><h3>بيانات المكتب من ملف</h3>' +
        '<p class="muted">التطبيق بيقرا <b>office-data.local.json</b> من جهازك الأول (لو موجود، ومش بيتعمله commit)، وبعده <b>office-data.json</b> من الريبو وهو ملف نموذج فاضي. بيانات الشغل الحقيقية متحطش في الريبو أبدًا — الريبو ده عام. لو مفيش بيانات محلية، بيبذر منها أول مرة. تعديلاتك المحلية بتتحفظ في المتصفح وبتفضل هي الأولى — والاستيراد بيستبدلها لما تطلبه.</p>' +
        '<div class="list-row"><div class="grow"><b>حالة الملف</b><div class="dim">' + esc(global.App.dataFileSummary()) + '</div></div></div>' +
        '<div class="row-actions">' +
        '<button class="btn btn-sm btn-primary" id="dfLocalImport" type="button">استيراد ملف من جهازي…</button>' +
        '<button class="btn btn-sm" id="dfImport" type="button">استيراد من ملف الريبو</button>' +
        '<button class="btn btn-sm" id="dfExport" type="button">تصدير بياناتك بصيغة office-data.json</button>' +
        '</div>' +
        '<div class="dim" style="margin-top:8px">الاستيراد بيستبدل: الأقسام (' + st.departments.length + ') والأشخاص (' + st.people.filter((p) => p.kind !== 'assistant').length + ') والمهام (' + st.tasks.length + '). العملاء المحتملون مش بيتلمسوا.</div>' +
      '</div>' +

      '<div class="panel"><h3>الربط والتكاملات</h3><p class="muted">كل الحاجات دي غير مربوطة فعليًا. مكتوب جنب كل واحدة إنها متوقفة، ومحدش بيبعت رسالة أو بينشر حاجة من غير موافقة.</p>' +
        st.integrations.map((i) => '<div class="list-row"><div class="grow"><b>' + esc(i.name) + '</b><div class="dim">' + esc(i.note) + '</div></div>' +
          '<button class="btn btn-sm" disabled type="button">' + (i.on ? 'مربوط' : 'غير مربوط') + '</button></div>').join('') +
      '</div>' +

      '<div class="panel"><h3>البيانات</h3><p class="muted">الحفظ بيحصل في المتصفح على الجهاز ده (IndexedDB). يعني لو فتحت من موبايل تاني أو متصفح تاني هتلاقي نسخة فاضية — مفيش مزامنة سحابية لسه.</p>' +
        '<div class="row-actions">' +
        '<button class="btn btn-sm" id="exportData" type="button">تصدير نسخة JSON</button>' +
        '<button class="btn btn-sm btn-danger" id="wipeDemo" type="button">حذف كل البيانات التجريبية</button>' +
        '<button class="btn btn-sm btn-danger" id="resetAll" type="button">إرجاع كل حاجة للبداية</button>' +
        '</div><div class="dim" style="margin-top:8px">مساحة الحفظ الحالية: <b id="backendLabel">' + esc(S.backend) + '</b></div>' +
      '</div>';

    const save = (reason) => { S.commit(reason || 'settings'); global.App.refresh(); };
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('change', fn); };
    bind('setName', (e) => { st.brand.name = e.target.value.trim() || 'مكتبي'; save(); });
    bind('setField', (e) => { st.brand.field = e.target.value; save(); });
    bind('setTagline', (e) => { st.brand.tagline = e.target.value; save(); });
    bind('setLayout', (e) => { st.brand.layout = e.target.value; global.App.rebuildScene(); save(); });
    bind('setShowLeads', (e) => { st.settings.showLeads = e.target.checked; save(); });
    bind('setGoals', (e) => { st.goals = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean); save(); });
    wrap.querySelectorAll('[data-swatch]').forEach((b) => b.addEventListener('click', () => {
      st.brand[b.getAttribute('data-swatch')] = b.getAttribute('data-color');
      if (b.getAttribute('data-swatch') === 'accent') document.documentElement.style.setProperty('--accent', b.getAttribute('data-color'));
      global.App.rebuildScene(); save();
    }));
    const addDept = document.getElementById('addDept'); if (addDept) addDept.addEventListener('click', () => global.Forms.deptModal(null));
    const addPerson = document.getElementById('addPerson'); if (addPerson) addPerson.addEventListener('click', () => global.Forms.personModal(null));
    const addProject = document.getElementById('addProject'); if (addProject) addProject.addEventListener('click', () => global.Forms.projectModal(null));
    wrap.querySelectorAll('[data-edit-dept]').forEach((b) => b.addEventListener('click', () => global.Forms.deptModal(b.getAttribute('data-edit-dept'))));
    wrap.querySelectorAll('[data-del-dept]').forEach((b) => b.addEventListener('click', () => global.App.deleteDept(b.getAttribute('data-del-dept'))));
    wrap.querySelectorAll('[data-edit-person]').forEach((b) => b.addEventListener('click', () => global.Forms.personModal(b.getAttribute('data-edit-person'))));
    wrap.querySelectorAll('[data-del-person]').forEach((b) => b.addEventListener('click', () => global.App.deletePerson(b.getAttribute('data-del-person'))));
    wrap.querySelectorAll('[data-edit-project]').forEach((b) => b.addEventListener('click', () => global.Forms.projectModal(b.getAttribute('data-edit-project'))));
    wrap.querySelectorAll('[data-del-project]').forEach((b) => b.addEventListener('click', () => global.App.deleteProject(b.getAttribute('data-del-project'))));
    const dfl = document.getElementById('dfLocalImport');
    if (dfl) dfl.addEventListener('click', () => global.App.importLocalFile());
    const dfi = document.getElementById('dfImport');
    if (dfi) dfi.addEventListener('click', () => global.App.importDataFile());
    const dfe = document.getElementById('dfExport');
    if (dfe) dfe.addEventListener('click', () => global.App.exportSchema());
    const exp = document.getElementById('exportData');
    if (exp) exp.addEventListener('click', () => global.App.exportData());
    const wipe = document.getElementById('wipeDemo');
    if (wipe) wipe.addEventListener('click', () => global.App.wipeDemo());
    const reset = document.getElementById('resetAll');
    if (reset) reset.addEventListener('click', () => global.App.resetAll());
  }

  global.UI2 = { renderTeam, renderTasks, renderLeads, renderSettings, PALETTE };
})(window);
