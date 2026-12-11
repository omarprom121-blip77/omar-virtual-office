/* store.js — الحالة، الحفظ الحقيقي (IndexedDB + احتياطي localStorage)، والبيانات التجريبية */
(function (global) {
  'use strict';

  const KEY = 'omar-office-state-v1';
  const DB_NAME = 'omar-office';
  const DB_STORE = 'kv';

  const uid = (p) => (p || 'id') + '-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

  function todayISO() {
    const d = new Date();
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
  }
  function addDaysISO(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
  }
  const DAY = 86400000;
  function daysBetween(a, b) {
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / DAY);
  }

  /* ---------------- demo seed ---------------- */
  function seed() {
    const depts = [
      { id: 'dep-mgmt', name: 'الإدارة', color: '#f0b429', responsibilities: ['الموافقة على العروض والأسعار', 'متابعة أهداف الشهر', 'قرارات التسليم للعميل'] },
      { id: 'dep-ops', name: 'التشغيل', color: '#63b3ed', responsibilities: ['تنظيم التذاكر والملفات', 'متابعة المواعيد', 'تنسيق بين الأقسام'] },
      { id: 'dep-prod', name: 'التنفيذ والتسليم', color: '#3ddc97', responsibilities: ['بناء الموقع/المنصة', 'التجربة قبل التسليم', 'النشر على الاستضافة'] },
      { id: 'dep-sales', name: 'التسويق والمبيعات', color: '#c7b3ff', responsibilities: ['التواصل مع العملاء الجدد', 'عرض الأعمال', 'متابعة العروض'] },
      { id: 'dep-care', name: 'خدمة العميل', color: '#ffb454', responsibilities: ['الرد على أسئلة العميل', 'استلام ملاحظات التعديل', 'متابعة بعد التسليم'] }
    ];

    const people = [
      { id: 'p-me', name: 'أنا', title: 'المالك', deptId: 'dep-mgmt', kind: 'owner', isDemo: false,
        responsibilities: ['إدارة المشاريع والعروض', 'الموافقة النهائية قبل التسليم'],
        status: 'busy', note: 'الوضع الحالي: مراجعة عروض الأسبوع',
        perms: { see: 'all', manage: true } },
      { id: 'p-ops', name: 'منسّق التشغيل', title: 'منسق تشغيل', deptId: 'dep-ops', kind: 'demo', isDemo: true,
        responsibilities: ['فتح تذكرة لكل مشروع جديد', 'تجميع الملفات من العميل', 'تذكير الفريق بالمواعيد'],
        status: 'available', note: 'عضو تجريبي — عدّله أو احذفه من الإعدادات',
        perms: { see: 'dept', manage: false } },
      { id: 'p-dev', name: 'مطوّر التنفيذ', title: 'مطوّر واجهات', deptId: 'dep-prod', kind: 'demo', isDemo: true,
        responsibilities: ['تنفيذ صفحات الموقع', 'تجربة الموقع على الموبايل', 'تسليم نسخة للمراجعة'],
        status: 'busy', note: 'عضو تجريبي — عدّله أو احذفه من الإعدادات',
        perms: { see: 'own', manage: false } },
      { id: 'p-sales', name: 'مسؤول المبيعات', title: 'مسؤول تواصل', deptId: 'dep-sales', kind: 'demo', isDemo: true,
        responsibilities: ['متابعة العملاء المحتملين', 'إرسال عرض السعر', 'تسجيل نتيجة كل تواصل'],
        status: 'away', note: 'عضو تجريبي — عدّله أو احذفه من الإعدادات',
        perms: { see: 'dept', manage: false } },
      { id: 'p-care', name: 'مسؤول خدمة العميل', title: 'خدمة عميل', deptId: 'dep-care', kind: 'demo', isDemo: true,
        responsibilities: ['الرد على العميل', 'تحويل طلبات التعديل لمهمة', 'تأكيد التسليم النهائي'],
        status: 'available', note: 'عضو تجريبي — عدّله أو احذفه من الإعدادات',
        perms: { see: 'own', manage: false } }
    ];

    people.push({
      id: 'p-ai', name: 'المساعد الآلي', title: 'مساعد آلي (AI)', deptId: 'dep-mgmt', kind: 'assistant', isDemo: false,
      assistantConnected: false,
      responsibilities: ['يقرا مهام المكتب ويقترح خطوات', 'يرد على أسئلتك عن الشغل الحالي', 'مش بيبعت ولا بيعدّل أي حاجة لوحده'],
      status: 'available', note: 'مساعد آلي حقيقي بيشتغل من السيرفر المحلي بمفتاحك. مش موظف ومش شخص.',
      perms: { see: 'all', manage: false }
    });

    const projects = [
      { id: 'pr-1', name: 'موقع مطعم البيتزا', client: 'عميل تجريبي', clientPortal: true, demo: true },
      { id: 'pr-2', name: 'منصة مدرّس', client: 'عميل تجريبي ٢', clientPortal: true, demo: true }
    ];

    const t = (o) => Object.assign({
      id: uid('task'), projectId: 'pr-1', deptId: 'dep-prod', ownerPersonId: 'p-me',
      status: 'new', dueDate: addDaysISO(2), output: 'رابط جاهز للتجربة',
      waitingOnOwner: false, clientVisible: true, demo: true, handovers: [], updates: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    }, o);

    const tasks = [
      t({ id: 't-1', title: 'تسليم الصفحة الرئيسية للمراجعة', deptId: 'dep-prod', ownerPersonId: 'p-dev',
          status: 'review', dueDate: addDaysISO(0), output: 'لينك صفحة رئيسية شغالة على الموبايل',
          updates: [{ at: new Date().toISOString(), by: 'p-dev', text: 'الصفحة خلصت وجاهزة للمراجعة.' }] }),
      t({ id: 't-2', title: 'تجميع صور المنيو من العميل', deptId: 'dep-ops', ownerPersonId: 'p-ops',
          status: 'progress', dueDate: addDaysISO(-1), output: 'مجلد صور كامل',
          updates: [{ at: new Date().toISOString(), by: 'p-ops', text: 'استلمت ٤ صور، ناقص صور الأكل.' }] }),
      t({ id: 't-3', title: 'إرسال عرض السعر لمنصة المدرّس', deptId: 'dep-sales', ownerPersonId: 'p-sales',
          status: 'new', dueDate: addDaysISO(1), output: 'عرض سعر PDF', projectId: 'pr-2' }),
      t({ id: 't-4', title: 'تجربة الموقع على موبايل قبل التسليم', deptId: 'dep-prod', ownerPersonId: 'p-me',
          status: 'new', dueDate: addDaysISO(3), output: 'تقرير تجربة مختصر', waitingOnOwner: true }),
      t({ id: 't-5', title: 'رد على أسئلة العميل عن مواعيد التسليم', deptId: 'dep-care', ownerPersonId: 'p-care',
          status: 'done', dueDate: addDaysISO(-3), output: 'رسالة رد مؤكدة' })
    ];
    tasks[0].handovers = [{
      at: new Date().toISOString(), fromDept: 'dep-ops', toDept: 'dep-prod',
      byPerson: 'p-ops', what: 'ملف التصميم + بيانات المطعم', nextOwner: 'p-dev'
    }];

    const leads = [
      { id: 'l-1', name: 'مطعم — عميل محتمل', stage: 'عرض سعر', lastContact: addDaysISO(-2),
        nextAction: 'متابعة الرد على العرض', nextDate: addDaysISO(1), note: 'مهتم بموقع + صفحة طلبات' },
      { id: 'l-2', name: 'مدرّس لغة', stage: 'اجتماع أول', lastContact: addDaysISO(-5),
        nextAction: 'إرسال نموذج منصة مشابهة', nextDate: addDaysISO(0), note: '' }
    ];

    return {
      v: 1,
      brand: {
        name: 'عمر بيبني', field: 'تصميم وتطوير مواقع', tagline: 'مكتب افتراضي لإدارة الشغل اليومي',
        accent: '#f0b429', wall: '#46536b', floor: '#2b3648', layout: 'open'
      },
      goals: ['متابعة التسليم', 'تنظيم الفريق', 'إدارة المبيعات'],
      departments: depts,
      people: people,
      projects: projects,
      tasks: tasks,
      leads: leads,
      settings: { showLeads: true, showIntegrations: true },
      integrations: [
        { id: 'gcal', name: 'Google Calendar', on: false, note: 'غير مربوط — التذكير بالمواعيد يدوي' },
        { id: 'crm', name: 'CRM', on: false, note: 'غير مربوط — العملاء المحتملون محفوظين هنا فقط' },
        { id: 'tasks', name: 'إدارة مهام خارجية', on: false, note: 'غير مربوط — المهام هنا فقط' },
        { id: 'files', name: 'التخزين السحابي', on: false, note: 'غير مربوط — مفيش رفع ملفات' }
      ],
      meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), seeded: true, fileVersion: null, fileUpdatedAt: null, importedAt: null }
    };
  }

  /* ---------------- persistence ---------------- */
  let dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error('no-idb'));
      const req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb-error'));
      req.onblocked = () => reject(new Error('idb-blocked'));
    });
    return dbPromise;
  }

  function idbGet() {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    }));
  }
  function idbSet(value) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(value, KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    }));
  }
  function idbClear() {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    }));
  }
  function lsGet() { try { const raw = global.localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function lsSet(v) { try { global.localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } }

  const store = {
    state: null,
    backend: 'none',
    listeners: [],
    subscribe(fn) { this.listeners.push(fn); },
    emit(reason) { this.listeners.forEach((fn) => { try { fn(this.state, reason); } catch (e) { console.error(e); } }); },

    async load() {
      let data = null;
      try { data = await idbGet(); if (data) this.backend = 'indexeddb'; } catch (e) { /* fall through */ }
      if (!data) { data = lsGet(); if (data) this.backend = 'localStorage'; }
      if (!data || !data.departments) {
        data = seed();
        this.state = data;
        await this.saveNow();
      } else {
        this.state = migrate(data);
        this.backend = this.backend === 'none' ? 'memory' : this.backend;
      }
      return this.state;
    },

    async saveNow() {
      this.state.meta.updatedAt = new Date().toISOString();
      let ok = false;
      try { await idbSet(this.state); ok = true; this.backend = 'indexeddb'; } catch (e) { /* ignore */ }
      const lsOk = lsSet(this.state);
      if (!ok && lsOk) { ok = true; this.backend = 'localStorage'; }
      return ok;
    },

    async reset(keepBrand) {
      const brand = this.state ? this.state.brand : null;
      const fresh = seed();
      if (keepBrand && brand) fresh.brand = brand;
      this.state = fresh;
      await this.saveNow();
      this.emit('reset');
    },

    async wipe() {
      this.state = seed();
      this.state.people = this.state.people.filter((p) => p.kind === 'owner');
      this.state.tasks = [];
      this.state.leads = [];
      this.state.projects = [];
      this.state.departments = this.state.departments.filter((d) => d.id === 'dep-mgmt');
      this.state.meta.seeded = false;
      await this.saveNow();
      this.emit('wipe');
    },

    commit(reason) { this.emit(reason || 'update'); scheduleSave(); },

    /* --------- selectors --------- */
    person(id) { return this.state.people.find((p) => p.id === id) || null; },
    dept(id) { return this.state.departments.find((d) => d.id === id) || null; },
    project(id) { return this.state.projects.find((p) => p.id === id) || null; },
    task(id) { return this.state.tasks.find((t) => t.id === id) || null; },
    tasksFor(personId) { return this.state.tasks.filter((t) => t.ownerPersonId === personId); },
    openTasksFor(personId) { return this.tasksFor(personId).filter((t) => t.status !== 'done'); },
    deptTasks(deptId) { return this.state.tasks.filter((t) => t.deptId === deptId); },

    isLate(t) { return t.status !== 'done' && t.dueDate && t.dueDate < todayISO(); },
    isToday(t) { return t.status !== 'done' && t.dueDate === todayISO(); },
    waitingOwner(t) { return t.status !== 'done' && t.waitingOnOwner; },

    todayBuckets() {
      const list = this.state.tasks;
      return {
        late: list.filter((t) => this.isLate(t)),
        today: list.filter((t) => this.isToday(t)),
        owner: list.filter((t) => this.waitingOwner(t)),
        review: list.filter((t) => t.status === 'review')
      };
    },

    /* visibility for the current viewer mode */
    visibleTasks(viewer) {
      const all = this.state.tasks;
      if (!viewer || viewer.type === 'owner') return all;
      if (viewer.type === 'person') {
        const p = this.person(viewer.personId);
        if (!p) return [];
        const mode = (p.perms && p.perms.see) || 'own';
        if (mode === 'all') return all;
        if (mode === 'dept') return all.filter((t) => t.deptId === p.deptId);
        return all.filter((t) => t.ownerPersonId === p.id);
      }
      if (viewer.type === 'client') {
        return all.filter((t) => t.projectId === viewer.projectId && t.clientVisible !== false);
      }
      return all;
    }
  };

  let saveTimer = null;
  let saveState = 'idle';
  function scheduleSave() {
    saveState = 'saving';
    store.emit('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const ok = await store.saveNow();
      saveState = ok ? 'saved' : 'error';
      store.emit(saveState);
    }, 250);
  }

  function migrate(data) {
    data.v = data.v || 1;
    data.brand = Object.assign({ name: 'مكتبي', field: '', tagline: '', accent: '#f0b429', wall: '#46536b', floor: '#2b3648', layout: 'open' }, data.brand || {});
    data.goals = data.goals || [];
    data.settings = Object.assign({ showLeads: true, showIntegrations: true }, data.settings || {});
    data.integrations = data.integrations || [];
    data.projects = data.projects || [];
    data.leads = data.leads || [];
    data.people = (data.people || []).map((p) => Object.assign({ status: 'available', perms: { see: 'own', manage: false }, responsibilities: [], isDemo: p.kind === 'demo' }, p));
    data.tasks = (data.tasks || []).map((t) => Object.assign({ handovers: [], updates: [], waitingOnOwner: false, clientVisible: true }, t));
    data.departments = data.departments || [];
    if (!data.people.some((p) => p.kind === 'assistant')) {
      data.people.push({
        id: 'p-ai', name: 'المساعد الآلي', title: 'مساعد آلي (AI)', deptId: (data.departments[0] || {}).id || '', kind: 'assistant',
        isDemo: false, assistantConnected: false, status: 'available',
        responsibilities: ['يقرا مهام المكتب ويقترح خطوات', 'يرد على أسئلتك عن الشغل الحالي', 'مش بيبعت ولا بيعدّل أي حاجة لوحده'],
        note: 'مساعد آلي حقيقي بيشتغل من السيرفر المحلي بمفتاحك. مش موظف ومش شخص.',
        perms: { see: 'all', manage: false }
      });
    }
    data.meta = data.meta || {};
    ['fileVersion', 'fileUpdatedAt', 'importedAt'].forEach((k) => { if (!(k in data.meta)) data.meta[k] = null; });
    return data;
  }

  store.util = { uid, todayISO, addDaysISO, daysBetween, seed, migrate };
  global.Store = store;
})(window);
