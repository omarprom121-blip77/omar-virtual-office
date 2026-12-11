/* datafile.js — قراءة office-data.json واستيراده، وتصدير الحالة بنفس الصيغة */
(function (global) {
  'use strict';
  const S = global.Store;

  const STATUS_MAP = {
    'new': 'new', 'جديد': 'new', 'todo': 'new',
    'progress': 'progress', 'in_progress': 'progress', 'قيد التنفيذ': 'progress', 'شغال': 'progress',
    'review': 'review', 'waiting_review': 'review', 'بانتظار المراجعة': 'review', 'مراجعة': 'review',
    'done': 'done', 'completed': 'done', 'مكتمل': 'done', 'خلص': 'done'
  };
  const AVAIL_MAP = {
    'available': 'available', 'متاح': 'available',
    'busy': 'busy', 'مشغول': 'busy',
    'away': 'away', 'خارج المكتب': 'away'
  };

  const slug = (s) => String(s || '').trim().toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'item';

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('الملف مش JSON صحيح.');
    const departments = Array.isArray(raw.departments) ? raw.departments : [];
    const people = Array.isArray(raw.people) ? raw.people : [];
    const tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    return {
      meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : {},
      departments: departments,
      people: people,
      tasks: tasks,
      empty: departments.length === 0 && people.length === 0 && tasks.length === 0
    };
  }

  function toState(raw) {
    const data = normalize(raw);
    const st = S.state;

    /* departments */
    const deptIds = {};
    const departments = data.departments.map((d, i) => {
      const name = String(d.name || d.title || ('قسم ' + (i + 1)));
      const id = d.id ? String(d.id) : 'dep-' + slug(name);
      deptIds[id] = id; deptIds[name] = id;
      return {
        id: id,
        name: name,
        color: d.color || ['#f0b429', '#63b3ed', '#3ddc97', '#c7b3ff', '#ffb454'][i % 5],
        responsibilities: Array.isArray(d.responsibilities) ? d.responsibilities.slice() : []
      };
    });
    const deptOf = (v) => {
      if (!v) return departments.length ? departments[0].id : '';
      const key = String(v).trim();
      return deptIds[key] || deptIds[slug(key)] || (departments.find((d) => slug(d.name) === slug(key)) || {}).id || '';
    };

    /* people */
    const personIds = {};
    const people = data.people.map((p, i) => {
      const name = String(p.name || ('شخص ' + (i + 1)));
      const id = p.id ? String(p.id) : 'p-' + slug(name);
      personIds[id] = id; personIds[name] = id;
      const kindRaw = String(p.kind || 'human').toLowerCase();
      const kind = kindRaw === 'agent' || kindRaw === 'assistant' ? 'agent' : 'human';
      return {
        id: id,
        name: name,
        title: String(p.role || p.title || (kind === 'agent' ? 'وكيل آلي' : '')),
        deptId: deptOf(p.department || p.dept || p.department_id),
        kind: kind,
        isDemo: false,
        status: AVAIL_MAP[String(p.status || 'available').toLowerCase()] || AVAIL_MAP[p.status] || 'available',
        responsibilities: Array.isArray(p.responsibilities) ? p.responsibilities.slice() : [],
        note: String(p.note || (kind === 'agent' ? 'وكيل آلي — الشغل المنسوب له جاي من ملف البيانات، مش تنفيذ حقيقي جوه التطبيق.' : '')),
        perms: { see: kind === 'agent' ? 'dept' : 'own', manage: false }
      };
    });
    const ownerOf = (v) => {
      if (!v) return '';
      const key = String(v).trim();
      return personIds[key] || personIds[slug(key)] || (people.find((p) => slug(p.name) === slug(key)) || {}).id || '';
    };

    /* projects derived from tasks */
    const projects = [];
    const projectIds = {};
    data.tasks.forEach((t) => {
      const name = String(t.project || '').trim();
      if (!name) return;
      const id = projectIds[name] || 'pr-' + slug(name);
      if (!projectIds[name]) {
        projectIds[name] = id;
        projects.push({ id: id, name: name, client: String(t.client || ''), clientPortal: !!t.client_portal });
      }
    });

    /* tasks */
    const tasks = data.tasks.map((t, i) => {
      const handovers = [];
      const pushHandover = (h) => {
        if (!h || typeof h !== 'object') return;
        handovers.push({
          at: h.at || h.date || data.meta.updated_at || new Date().toISOString(),
          fromDept: deptOf(h.from || h.from_department),
          toDept: deptOf(h.to || h.to_department),
          byPerson: ownerOf(h.by || h.handed_by),
          what: String(h.what || h.handed || ''),
          nextOwner: ownerOf(h.next_owner || h.next || h.owner_next)
        });
      };
      if (Array.isArray(t.handovers)) t.handovers.forEach(pushHandover);
      if (t.handover) pushHandover(t.handover);

      const owner = ownerOf(t.owner || t.assignee);
      const ownerPerson = people.find((p) => p.id === owner);
      const deptId = t.department ? deptOf(t.department) : (ownerPerson ? ownerPerson.deptId : (departments[0] || {}).id || '');
      const statusRaw = String(t.status || 'new').toLowerCase();
      return {
        id: t.id ? String(t.id) : 't-' + slug(t.title || ('task-' + i)) + '-' + i,
        title: String(t.title || 'مهمة بدون عنوان'),
        projectId: t.project ? (projectIds[String(t.project).trim()] || '') : '',
        deptId: deptId,
        ownerPersonId: owner,
        status: STATUS_MAP[statusRaw] || STATUS_MAP[t.status] || 'new',
        dueDate: String(t.due || t.due_date || ''),
        output: String(t.output || t.required_output || ''),
        waitingOnOwner: !!t.waiting_on_owner,
        clientVisible: t.client_visible === undefined ? true : !!t.client_visible,
        demo: false,
        handovers: handovers,
        updates: Array.isArray(t.updates) ? t.updates.map((u) => ({
          at: u.at || new Date().toISOString(),
          by: u.by || 'file',
          text: String(u.text || u.note || '')
        })) : (Array.isArray(t.notes) ? t.notes.map((n) => ({ at: new Date().toISOString(), by: 'file', text: String(n) })) : []),
        createdAt: t.created_at || data.meta.updated_at || new Date().toISOString(),
        updatedAt: t.updated_at || data.meta.updated_at || new Date().toISOString(),
        ownerIsAgent: !!(ownerPerson && ownerPerson.kind === 'agent')
      };
    });

    /* keep the AI employee avatar */
    if (!people.some((p) => p.kind === 'assistant') && st) {
      const ai = (st.people || []).find((p) => p.kind === 'assistant');
      if (ai) people.push(Object.assign({}, ai));
    }

    return {
      departments: departments,
      people: people,
      projects: projects,
      tasks: tasks,
      meta: {
        fileVersion: data.meta.version === undefined ? null : data.meta.version,
        fileUpdatedAt: data.meta.updated_at || null,
        fileNote: data.meta.note || '',
        importedAt: new Date().toISOString()
      }
    };
  }

  const DataFile = {
    url: 'office-data.json',
    localUrl: 'office-data.local.json',
    source: null,
    lastFile: null,
    lastError: '',

    async fetchFile() {
      for (const src of [this.localUrl, this.url]) {
        try {
          const res = await fetch(src + '?t=' + Date.now(), { cache: 'no-store' });
          if (!res.ok) { this.lastError = res.status === 404 ? 'مفيش ملف بيانات (' + src + ').' : ('HTTP ' + res.status); continue; }
          const raw = await res.json();
          this.lastFile = normalize(raw);
          this.lastFile.source = src;
          this.source = src;
          this.lastError = '';
          return this.lastFile;
        } catch (err) {
          this.lastError = 'مش قادر أقرا ' + src + ' (' + (err.message || 'خطأ') + ')';
        }
      }
      this.lastFile = null;
      return null;
    },

    /* استيراد من ملف على جهاز المستخدم — من غير أي رفع لأي مكان */
    async importFromFileObject(file) {
      const text = await file.text();
      const raw = JSON.parse(text);
      const norm = normalize(raw);
      if (norm.empty) throw new Error('الملف فاضي (مفيش أقسام ولا أشخاص ولا مهام).');
      this.applyFile(norm);
      this.lastFile = norm;
      this.source = file.name || 'ملف محلي';
      await S.saveNow();
      S.emit('datafile');
      return true;
    },

    /* استيراد كامل: بيستبدل الأقسام والأشخاص والمهام */
    applyFile(file) {
      const mapped = toState(file);
      const st = S.state;
      st.departments = mapped.departments.length ? mapped.departments : st.departments;
      st.people = mapped.people.length ? mapped.people : st.people;
      st.projects = mapped.projects;
      st.tasks = mapped.tasks;
      Object.assign(st.meta, mapped.meta);
      st.meta.seeded = false;
    },

    /* عند الإقلاع: لو مفيش بيانات محلية، ابذر من الملف. لو فيه، ما تلمسش حاجة */
    async bootstrap() {
      const file = await this.fetchFile();
      if (!file || file.empty) return { seeded: false, pending: false };
      const st = S.state;
      const untouchedDemo = st.meta.seeded === true &&
        (st.tasks || []).every((t) => t.demo) &&
        (st.people || []).every((p) => p.kind === 'owner' || p.kind === 'demo' || p.kind === 'assistant');
      const hasLocal = !untouchedDemo && ((st.tasks || []).length > 0 || (st.people || []).some((p) => p.kind !== 'assistant' && p.kind !== 'demo' && p.kind !== 'owner'));
      if (!hasLocal) {
        this.applyFile(file);
        await S.saveNow();
        S.emit('datafile');
        return { seeded: true, pending: false };
      }
      const changed = String(st.meta.fileVersion) !== String(file.meta.version === undefined ? null : file.meta.version) ||
        String(st.meta.fileUpdatedAt || '') !== String(file.meta.updated_at || '');
      return { seeded: false, pending: changed };
    },

    async importNow() {
      const file = await this.fetchFile();
      if (!file) return { ok: false, error: this.lastError };
      if (file.empty) return { ok: false, error: 'الملف موجود بس فاضي (مفيش أقسام ولا أشخاص ولا مهام).' };
      this.applyFile(file);
      await S.saveNow();
      S.emit('datafile');
      return { ok: true };
    },

    /* تصدير بصيغة office-data.json نفسه */
    exportSchema() {
      const st = S.state;
      const deptName = (id) => (S.dept(id) ? S.dept(id).name : '');
      return {
        meta: {
          version: (st.meta.fileVersion || 0) + 1,
          updated_at: new Date().toISOString(),
          note: 'اتصدّر من التطبيق — ' + st.brand.name
        },
        departments: st.departments.map((d) => ({ id: d.id, name: d.name, color: d.color, responsibilities: d.responsibilities || [] })),
        people: st.people.filter((p) => p.kind !== 'assistant').map((p) => ({
          id: p.id, name: p.name, role: p.title || '', department: deptName(p.deptId),
          kind: p.kind === 'agent' ? 'agent' : 'human', status: p.status,
          responsibilities: p.responsibilities || [], note: p.note || ''
        })),
        tasks: st.tasks.map((t) => ({
          id: t.id, title: t.title, project: S.project(t.projectId) ? S.project(t.projectId).name : '',
          owner: S.person(t.ownerPersonId) ? S.person(t.ownerPersonId).name : '',
          department: deptName(t.deptId), due: t.dueDate, status: t.status,
          output: t.output, waiting_on_owner: !!t.waitingOnOwner, client_visible: t.clientVisible !== false,
          handovers: (t.handovers || []).map((h) => ({
            at: h.at, from: deptName(h.fromDept), to: deptName(h.toDept),
            by: S.person(h.byPerson) ? S.person(h.byPerson).name : '',
            what: h.what, next_owner: S.person(h.nextOwner) ? S.person(h.nextOwner).name : ''
          }))
        }))
      };
    }
  };

  global.DataFile = DataFile;
})(window);
