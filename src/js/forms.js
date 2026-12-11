/* forms.js — نوافذ التعديل والإضافة (أشخاص، أقسام، مهام، عملاء، مشاريع) */
(function (global) {
  'use strict';
  const S = global.Store, U = S.util, UI = global.UI;
  const esc = UI.esc;

  const modal = () => document.getElementById('modal');
  function openModal(title, bodyHtml, footHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml || '';
    document.getElementById('modalBackdrop').hidden = false;
    return {
      body: document.getElementById('modalBody'),
      foot: document.getElementById('modalFoot')
    };
  }
  function closeModal() { document.getElementById('modalBackdrop').hidden = true; }
  function val(id) { const e = document.getElementById(id); return e ? e.value : ''; }
  function chk(id) { const e = document.getElementById(id); return e ? e.checked : false; }

  /* ---------------- person ---------------- */
  function personModal(id) {
    const p = id ? S.person(id) : null;
    const st = S.state;
    const deptOpts = st.departments.map((d) => '<option value="' + esc(d.id) + '"' + (p && p.deptId === d.id ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('');
    const kindOpts = [['employee', 'موظف حقيقي (بدون تسجيل دخول)'], ['agent', 'وكيل آلي (بياناته من office-data.json)'], ['demo', 'عضو تجريبي'], ['assistant', 'مساعد آلي (الشات)']]
      .map(([v, l]) => '<option value="' + v + '"' + (p && p.kind === v ? ' selected' : '') + '>' + l + '</option>').join('');
    const seeOpts = [['own', 'مهامه فقط'], ['dept', 'مهام قسمه'], ['all', 'كل المهام']]
      .map(([v, l]) => '<option value="' + v + '"' + (p && p.perms && p.perms.see === v ? ' selected' : '') + '>' + l + '</option>').join('');
    const m = openModal(p ? 'تعديل شخص' : 'إضافة شخص',
      '<div class="grid2">' +
        '<label class="field"><span>الاسم</span><input class="input" id="pName" value="' + esc(p ? p.name : '') + '" placeholder="اسم الشخص"></label>' +
        '<label class="field"><span>المسمى الوظيفي</span><input class="input" id="pTitle" value="' + esc(p ? p.title : '') + '" placeholder="مثال: مطوّر واجهات"></label>' +
      '</div>' +
      '<div class="grid2">' +
        '<label class="field"><span>القسم</span><select class="input" id="pDept">' + deptOpts + '</select></label>' +
        '<label class="field"><span>النوع</span><select class="input" id="pKind">' + kindOpts + '</select></label>' +
      '</div>' +
      '<label class="field"><span>المسؤوليات (سطر لكل مسؤولية)</span><textarea class="input" id="pResp" rows="3">' + esc(p && p.responsibilities ? p.responsibilities.join('\n') : '') + '</textarea></label>' +
      '<label class="field"><span>ملاحظة / حالة</span><input class="input" id="pNote" value="' + esc(p ? p.note || '' : '') + '" placeholder="مثال: مشغول بمراجعة عرض"></label>' +
      '<div class="grid2">' +
        '<label class="field"><span>الحالة (يدوية)</span><select class="input" id="pStatus">' +
          ['available', 'busy', 'away'].map((s) => '<option value="' + s + '"' + (p && p.status === s ? ' selected' : '') + '>' + UI.AVAIL[s] + '</option>').join('') +
        '</select></label>' +
        '<label class="field"><span>صلاحية الرؤية</span><select class="input" id="pSee">' + seeOpts + '</select></label>' +
      '</div>' +
      '<p class="dim">صلاحية الرؤية بتتطبق فعليًا لما تبدّل لوضع «عضو فريق» من الزر فوق.</p>',
      '<button class="btn btn-primary" id="pSave" type="button">حفظ</button><button class="btn btn-ghost" id="pCancel" type="button">إلغاء</button>');

    m.foot.querySelector('#pCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#pSave').addEventListener('click', () => {
      const name = val('pName').trim();
      if (!name) return global.App.toast('اكتب الاسم الأول');
      const data = {
        name: name, title: val('pTitle').trim(), deptId: val('pDept'), kind: val('pKind'),
        responsibilities: val('pResp').split('\n').map((s) => s.trim()).filter(Boolean),
        note: val('pNote').trim(), status: val('pStatus'),
        perms: { see: val('pSee'), manage: false }
      };
      data.isDemo = data.kind === 'demo';
      if (p) Object.assign(p, data);
      else S.state.people.push(Object.assign({ id: U.uid('p') }, data));
      S.commit('person');
      closeModal();
      global.App.refresh();
      global.App.toast(p ? 'تم تحديث الشخص' : 'تمت إضافة الشخص');
    });
  }

  /* ---------------- department ---------------- */
  function deptModal(id) {
    const d = id ? S.dept(id) : null;
    const PALETTE = global.UI2.PALETTE;
    const m = openModal(d ? 'تعديل قسم' : 'قسم جديد',
      '<label class="field"><span>اسم القسم</span><input class="input" id="dName" value="' + esc(d ? d.name : '') + '"></label>' +
      '<label class="field"><span>اللون</span><div class="swatches">' +
        PALETTE.map((c) => '<button class="swatch' + (d && d.color === c ? ' is-on' : '') + '" data-c="' + c + '" style="background:' + c + '" type="button"></button>').join('') +
      '</div><input type="hidden" id="dColor" value="' + esc(d ? d.color : PALETTE[0]) + '"></label>' +
      '<label class="field"><span>المسؤوليات (سطر لكل مسؤولية)</span><textarea class="input" id="dResp" rows="3">' + esc(d && d.responsibilities ? d.responsibilities.join('\n') : '') + '</textarea></label>',
      '<button class="btn btn-primary" id="dSave" type="button">حفظ</button><button class="btn btn-ghost" id="dCancel" type="button">إلغاء</button>');
    m.body.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => {
      m.body.querySelectorAll('[data-c]').forEach((x) => x.classList.remove('is-on'));
      b.classList.add('is-on');
      document.getElementById('dColor').value = b.getAttribute('data-c');
    }));
    m.foot.querySelector('#dCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#dSave').addEventListener('click', () => {
      const name = val('dName').trim();
      if (!name) return global.App.toast('اكتب اسم القسم');
      const data = { name: name, color: val('dColor'), responsibilities: val('dResp').split('\n').map((s) => s.trim()).filter(Boolean) };
      if (d) Object.assign(d, data);
      else S.state.departments.push(Object.assign({ id: U.uid('dep') }, data));
      S.commit('dept');
      closeModal();
      global.App.rebuildScene();
      global.App.refresh();
      global.App.toast(d ? 'تم تحديث القسم' : 'تمت إضافة القسم');
    });
  }

  /* ---------------- project ---------------- */
  function projectModal(id) {
    const pr = id ? S.project(id) : null;
    const m = openModal(pr ? 'تعديل مشروع' : 'مشروع جديد',
      '<label class="field"><span>اسم المشروع</span><input class="input" id="prName" value="' + esc(pr ? pr.name : '') + '"></label>' +
      '<label class="field"><span>العميل</span><input class="input" id="prClient" value="' + esc(pr ? pr.client || '' : '') + '"></label>' +
      '<label class="toggle"><input type="checkbox" id="prPortal"' + (pr && pr.clientPortal ? ' checked' : '') + '> بوابة عميل (يشوف مهام المشروع دي بس)</label>',
      '<button class="btn btn-primary" id="prSave" type="button">حفظ</button><button class="btn btn-ghost" id="prCancel" type="button">إلغاء</button>');
    m.foot.querySelector('#prCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#prSave').addEventListener('click', () => {
      const name = val('prName').trim();
      if (!name) return global.App.toast('اكتب اسم المشروع');
      const data = { name: name, client: val('prClient').trim(), clientPortal: chk('prPortal') };
      if (pr) Object.assign(pr, data);
      else S.state.projects.push(Object.assign({ id: U.uid('pr') }, data));
      S.commit('project');
      closeModal();
      global.App.refresh();
      global.App.toast('تم حفظ المشروع');
    });
  }

  /* ---------------- lead ---------------- */
  function leadModal(id) {
    const l = id ? S.state.leads.find((x) => x.id === id) : null;
    const stages = ['تواصل أول', 'اجتماع أول', 'عرض سعر', 'تفاوض', 'اتفقنا', 'مرفوض'];
    const m = openModal(l ? 'تعديل عميل محتمل' : 'عميل محتمل جديد',
      '<label class="field"><span>الاسم</span><input class="input" id="lName" value="' + esc(l ? l.name : '') + '"></label>' +
      '<div class="grid2">' +
        '<label class="field"><span>المرحلة</span><select class="input" id="lStage">' +
          stages.map((s) => '<option' + (l && l.stage === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>' +
        '<label class="field"><span>آخر تواصل</span><input class="input" type="date" id="lLast" value="' + esc(l && l.lastContact ? l.lastContact : U.todayISO()) + '"></label>' +
      '</div>' +
      '<label class="field"><span>الخطوة الجاية</span><input class="input" id="lAction" value="' + esc(l ? l.nextAction || '' : '') + '"></label>' +
      '<label class="field"><span>تاريخ الخطوة</span><input class="input" type="date" id="lDate" value="' + esc(l && l.nextDate ? l.nextDate : U.addDaysISO(2)) + '"></label>' +
      '<label class="field"><span>ملاحظة</span><input class="input" id="lNote" value="' + esc(l ? l.note || '' : '') + '"></label>',
      '<button class="btn btn-primary" id="lSave" type="button">حفظ</button><button class="btn btn-ghost" id="lCancel" type="button">إلغاء</button>');
    m.foot.querySelector('#lCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#lSave').addEventListener('click', () => {
      const name = val('lName').trim();
      if (!name) return global.App.toast('اكتب الاسم');
      const data = { name: name, stage: val('lStage'), lastContact: val('lLast'), nextAction: val('lAction').trim(), nextDate: val('lDate'), note: val('lNote').trim() };
      if (l) Object.assign(l, data);
      else S.state.leads.push(Object.assign({ id: U.uid('l') }, data));
      S.commit('lead');
      closeModal();
      global.App.refresh();
      global.App.toast('تم حفظ العميل المحتمل');
    });
  }

  function logContact(id) {
    const l = S.state.leads.find((x) => x.id === id);
    if (!l) return;
    const m = openModal('تسجيل تواصل — ' + l.name,
      '<label class="field"><span>إيه اللي حصل؟</span><input class="input" id="lcWhat" placeholder="مثال: بعتت العرض ورد إنه هيشوفه"></label>' +
      '<label class="field"><span>الخطوة الجاية</span><input class="input" id="lcNext" value="' + esc(l.nextAction || '') + '"></label>' +
      '<label class="field"><span>تاريخ الخطوة</span><input class="input" type="date" id="lcDate" value="' + esc(U.addDaysISO(3)) + '"></label>' +
      '<label class="field"><span>المرحلة بعد التواصل</span><select class="input" id="lcStage">' +
        ['تواصل أول', 'اجتماع أول', 'عرض سعر', 'تفاوض', 'اتفقنا', 'مرفوض'].map((s) => '<option' + (l.stage === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>',
      '<button class="btn btn-primary" id="lcSave" type="button">حفظ</button><button class="btn btn-ghost" id="lcCancel" type="button">إلغاء</button>');
    m.foot.querySelector('#lcCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#lcSave').addEventListener('click', () => {
      l.lastContact = U.todayISO();
      l.nextAction = val('lcNext').trim() || l.nextAction;
      l.nextDate = val('lcDate') || l.nextDate;
      l.stage = val('lcStage');
      const what = val('lcWhat').trim();
      if (what) l.note = (l.note ? l.note + ' · ' : '') + what;
      S.commit('lead');
      closeModal();
      global.App.refresh();
      global.App.toast('اتسجل التواصل');
    });
  }

  /* ---------------- task ---------------- */
  function taskModal(id, defaults) {
    const t = id ? S.task(id) : null;
    const st = S.state;
    const d = defaults || {};
    const deptOpts = st.departments.map((x) => '<option value="' + esc(x.id) + '"' +
      ((t ? t.deptId : d.deptId) === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
    const personOpts = '<option value="">— اختر —</option>' + st.people.map((p) => '<option value="' + esc(p.id) + '"' +
      ((t ? t.ownerPersonId : d.ownerPersonId) === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('');
    const projectOpts = '<option value="">بدون مشروع</option>' + st.projects.map((pr) => '<option value="' + esc(pr.id) + '"' +
      (t && t.projectId === pr.id ? ' selected' : '') + '>' + esc(pr.name) + '</option>').join('');
    const statusOpts = Object.keys(UI.STATUS).map((s) => '<option value="' + s + '"' + (t && t.status === s ? ' selected' : '') + '>' + UI.STATUS[s] + '</option>').join('');
    const m = openModal(t ? 'المهمة' : 'مهمة جديدة',
      '<label class="field"><span>عنوان المهمة</span><input class="input" id="tTitle" value="' + esc(t ? t.title : (d.title || '')) + '"></label>' +
      '<div class="grid2">' +
        '<label class="field"><span>المشروع</span><select class="input" id="tProject">' + projectOpts + '</select></label>' +
        '<label class="field"><span>القسم المسؤول</span><select class="input" id="tDept">' + deptOpts + '</select></label>' +
      '</div>' +
      '<div class="grid2">' +
        '<label class="field"><span>المسؤول عن التسليم (شخص واحد)</span><select class="input" id="tOwner">' + personOpts + '</select></label>' +
        '<label class="field"><span>تاريخ الاستحقاق</span><input class="input" type="date" id="tDue" value="' + esc(t ? t.dueDate : U.addDaysISO(3)) + '"></label>' +
      '</div>' +
      '<div class="grid2">' +
        '<label class="field"><span>الحالة</span><select class="input" id="tStatus">' + statusOpts + '</select></label>' +
        '<label class="field"><span>المخرج المطلوب</span><input class="input" id="tOutput" value="' + esc(t ? t.output || '' : (d.output || '')) + '" placeholder="مثال: لينك جاهز للتجربة"></label>' +
      '</div>' +
      '<label class="toggle"><input type="checkbox" id="tOwnerDecide"' + (t && t.waitingOnOwner ? ' checked' : '') + '> مستني قرار المالك (يظهر في «مستني قرارك»)</label>' +
      '<label class="toggle"><input type="checkbox" id="tClientVisible"' + (!t || t.clientVisible !== false ? ' checked' : '') + '> يظهر في بوابة العميل</label>' +
      (t ? '<div class="section"><h4>تحديث</h4><textarea class="input" id="tUpdate" rows="2" placeholder="إيه اللي حصل في المهمة؟"></textarea></div>' : ''),
      '<button class="btn btn-primary" id="tSave" type="button">' + (t ? 'حفظ التعديلات' : 'إضافة المهمة') + '</button>' +
      '<button class="btn btn-ghost" id="tCancel" type="button">إلغاء</button>' +
      (t ? '<button class="btn btn-ghost" id="tHandover" type="button">تسليم لقسم تاني</button><button class="btn btn-danger" id="tDelete" type="button">حذف</button>' : ''));

    m.foot.querySelector('#tCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#tSave').addEventListener('click', () => {
      const title = val('tTitle').trim();
      if (!title) return global.App.toast('اكتب عنوان المهمة');
      const owner = val('tOwner');
      if (!owner) return global.App.toast('اختار المسؤول عن التسليم');
      const data = {
        title: title, projectId: val('tProject'), deptId: val('tDept'), ownerPersonId: owner,
        dueDate: val('tDue'), status: val('tStatus'), output: val('tOutput').trim(),
        waitingOnOwner: chk('tOwnerDecide'), clientVisible: chk('tClientVisible')
      };
      if (t) {
        const prevStatus = t.status;
        Object.assign(t, data);
        t.updatedAt = new Date().toISOString();
        const note = val('tUpdate').trim();
        if (note) t.updates.push({ at: new Date().toISOString(), by: 'owner', text: note });
        if (prevStatus !== data.status) {
          t.updates.push({ at: new Date().toISOString(), by: 'owner', text: 'الحالة اتغيّرت من «' + UI.STATUS[prevStatus] + '» إلى «' + UI.STATUS[data.status] + '»' });
        }
      } else {
        S.state.tasks.push(Object.assign({
          id: U.uid('t'), handovers: [], updates: [{ at: new Date().toISOString(), by: 'owner', text: 'اتعملت المهمة' }],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), demo: false
        }, data));
      }
      S.commit('task');
      closeModal();
      global.App.refresh();
      global.App.toast(t ? 'تم حفظ المهمة' : 'تمت إضافة المهمة');
    });

    const del = m.foot.querySelector('#tDelete');
    if (del) del.addEventListener('click', () => {
      const idx = S.state.tasks.indexOf(t);
      if (idx >= 0) S.state.tasks.splice(idx, 1);
      S.commit('task');
      closeModal();
      global.App.refresh();
      global.App.toast('اتحذفت المهمة');
    });

    const ho = m.foot.querySelector('#tHandover');
    if (ho) ho.addEventListener('click', () => handoverModal(t.id));
  }

  function handoverModal(taskId) {
    const t = S.task(taskId);
    if (!t) return;
    const st = S.state;
    const deptOpts = st.departments.filter((d) => d.id !== t.deptId)
      .map((d) => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('');
    const personOpts = st.people.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + ' — ' + esc(S.dept(p.deptId) ? S.dept(p.deptId).name : '') + '</option>').join('');
    const m = openModal('تسليم المهمة لقسم تاني',
      '<p class="muted" style="margin-bottom:12px">التسليم بيتسجل في تاريخ المهمة: مين سلّم، إيه اللي اتسلّم، ومين صاحب الخطوة الجاية.</p>' +
      '<label class="field"><span>من قسم</span><input class="input" value="' + esc(S.dept(t.deptId) ? S.dept(t.deptId).name : '—') + '" disabled></label>' +
      '<label class="field"><span>إلى قسم</span><select class="input" id="hTo">' + deptOpts + '</select></label>' +
      '<label class="field"><span>اللي بيسلّم</span><select class="input" id="hBy">' + personOpts + '</select></label>' +
      '<label class="field"><span>اتسلّم إيه بالظبط</span><input class="input" id="hWhat" placeholder="مثال: ملف التصميم + بيانات المطعم"></label>' +
      '<label class="field"><span>صاحب الخطوة الجاية</span><select class="input" id="hNext">' + personOpts + '</select></label>',
      '<button class="btn btn-primary" id="hSave" type="button">تسجيل التسليم</button><button class="btn btn-ghost" id="hCancel" type="button">إلغاء</button>');
    m.foot.querySelector('#hCancel').addEventListener('click', closeModal);
    m.foot.querySelector('#hSave').addEventListener('click', () => {
      const to = val('hTo'); if (!to) return global.App.toast('اختار القسم اللي هيستلم');
      const what = val('hWhat').trim(); if (!what) return global.App.toast('اكتب اتسلّم إيه');
      const next = val('hNext');
      t.handovers.push({
        at: new Date().toISOString(), fromDept: t.deptId, toDept: to,
        byPerson: val('hBy'), what: what, nextOwner: next
      });
      t.deptId = to;
      if (next) t.ownerPersonId = next;
      t.updates.push({ at: new Date().toISOString(), by: 'owner', text: 'اتسلّمت للقسم: ' + (S.dept(to) ? S.dept(to).name : '') + ' — ' + what });
      t.updatedAt = new Date().toISOString();
      S.commit('task');
      closeModal();
      global.App.refresh();
      global.App.toast('اتسجل التسليم');
    });
  }

  global.Forms = { personModal, deptModal, projectModal, leadModal, logContact, taskModal, handoverModal, openModal, closeModal };
})(window);
