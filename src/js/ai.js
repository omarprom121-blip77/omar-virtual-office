/* ai.js — المساعد الآلي: يتكلم مع السيرفر المحلي، ومستحيل يدّعي إنه رد من غير سيرفر */
(function (global) {
  'use strict';
  const S = global.Store;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const AI = {
    status: 'unknown',      // unknown | online | offline
    models: [],
    current: null,
    messages: [],           // {role:'user'|'assistant'|'notice', text, at}
    busy: false,
    lastError: '',
    checked: false,

    /* ---------- connection ---------- */
    async probe(force) {
      if (this.checked && !force) return this.status;
      this.checked = true;
      try {
        const res = await fetch('api/models', { headers: { 'Accept': 'application/json' } });
        if (!res.ok) throw new Error('http ' + res.status);
        const data = await res.json();
        if (!data || !Array.isArray(data.models)) throw new Error('bad shape');
        this.models = data.models;
        const usable = data.models.filter((m) => m.configured);
        this.current = (usable[0] || data.models[0] || {}).model || null;
        this.status = 'online';
      } catch (err) {
        this.status = 'offline';
        this.models = [];
        this.current = null;
      }
      return this.status;
    },

    online() { return this.status === 'online'; },
    configured() { return this.models.some((m) => m.configured); },

    /* ---------- context: اللي المساعد بيشوفه من الشغل الحقيقي ---------- */
    context() {
      const st = S.state;
      const tasks = st.tasks.slice(0, 60).map((t) => {
        const p = S.person(t.ownerPersonId);
        const d = S.dept(t.deptId);
        const pr = S.project(t.projectId);
        return '- ' + t.title + ' | الحالة: ' + (global.UI ? global.UI.STATUS[t.status] : t.status) +
          ' | المسؤول: ' + (p ? p.name : 'بدون') +
          ' | القسم: ' + (d ? d.name : 'بدون') +
          ' | المشروع: ' + (pr ? pr.name : 'بدون') +
          ' | الاستحقاق: ' + (t.dueDate || 'بدون') +
          ' | المخرج: ' + (t.output || 'بدون') +
          (t.waitingOnOwner ? ' | مستني قرار المالك' : '');
      }).join('\n');
      const people = st.people.map((p) => '- ' + p.name + ' (' + (p.title || '') + ') — ' + (S.dept(p.deptId) ? S.dept(p.deptId).name : 'بدون قسم')).join('\n');
      const today = S.util.todayISO();
      return [
        'اسم المكتب: ' + st.brand.name + ' — ' + st.brand.field,
        'تاريخ النهاردة: ' + today,
        'الأشخاص:\n' + people,
        'المهام (' + st.tasks.length + '):\n' + (tasks || 'مفيش مهام'),
        'المتأخر: ' + st.tasks.filter((t) => S.isLate(t)).length + ' | النهاردة: ' + st.tasks.filter((t) => S.isToday(t)).length + ' | بانتظار المراجعة: ' + st.tasks.filter((t) => t.status === 'review').length
      ].join('\n\n');
    },

    /* ---------- chat ---------- */
    async send(text) {
      const msg = String(text || '').trim();
      if (!msg || this.busy) return;
      this.messages.push({ role: 'user', text: msg, at: Date.now() });
      this.busy = true;
      this.renderAgain();
      try {
        const res = await fetch('api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: this.current,
            messages: [
              { role: 'system', content: this.context() },
              ...this.messages.filter((m) => m.role === 'user' || m.role === 'assistant').slice(-8).map((m) => ({ role: m.role, content: m.text }))
            ]
          })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.reply) {
          if (res.status === 404 || res.status === 405) {
            this.status = 'offline';
            this.lastError = 'مفيش سيرفر محلي';
            this.messages.push({
              role: 'notice',
              text: 'مفيش سيرفر محلي هنا (النسخة اللي على الإنترنت واجهة بس). شغّل python3 server.py على جهازك وافتح localhost:8000، ومش هتلاقي رد من غير كده.',
              at: Date.now()
            });
          } else {
            const err = (data && (data.message || data.error)) || ('HTTP ' + res.status);
            this.lastError = err;
            this.messages.push({ role: 'notice', text: 'المساعد ما قدرش يرد: ' + err, at: Date.now() });
          }
        } else {
          this.status = 'online';
          this.messages.push({ role: 'assistant', text: data.reply, at: Date.now(), model: data.model });
        }
      } catch (err) {
        this.status = 'offline';
        this.lastError = 'مفيش سيرفر محلي';
        this.messages.push({
          role: 'notice',
          text: 'المساعد الآلي محتاج السيرفر المحلي. مفيش رد ولا تخمين هنا. شغّله على جهازك بالأوامر اللي تحت.',
          at: Date.now()
        });
      }
      this.busy = false;
      this.renderAgain();
    },

    /* ---------- rendering ---------- */
    mount: null,
    renderAgain() { if (this.mount) this.render(this.mount); },

    render(mountEl) {
      this.mount = mountEl;
      const offline = this.status === 'offline';
      const statusChip = offline
        ? '<span class="chip is-bad">مش متصل بالسيرفر</span>'
        : this.status === 'online' && this.configured()
          ? '<span class="chip is-live">متصل · ' + esc(this.models.find((m) => m.configured).provider) + '</span>'
          : this.status === 'online'
            ? '<span class="chip is-demo">السيرفر شغال بس مفيش مفتاح</span>'
            : '<span class="chip">بيتحقق…</span>';

      const models = this.models.length
        ? '<label class="field" style="margin:0 0 8px"><span>الموديل</span><select class="input" id="aiModel">' +
          this.models.map((m) => '<option value="' + esc(m.model) + '"' + (m.model === this.current ? ' selected' : '') + (m.configured ? '' : ' disabled') + '>' +
            esc(m.label) + (m.configured ? '' : ' — مفيش مفتاح') + '</option>').join('') + '</select></label>'
        : '';

      const msgs = this.messages.length ? this.messages.map((m, i) => {
        if (m.role === 'notice') return '<div class="ai-note">' + esc(m.text) + '</div>';
        const mine = m.role === 'user';
        return '<div class="ai-msg ' + (mine ? 'is-me' : 'is-ai') + '">' + esc(m.text) +
          (!mine ? '<div class="ai-msg-foot"><button class="btn btn-sm" data-ai-task="' + i + '" type="button">حوّلها لمهمة</button></div>' : '') +
          '</div>';
      }).join('') : '<div class="ai-note">اكتب سؤال عن شغلك — زي: «إيه المتأخر عندي؟» أو «اقترح خطة الأسبوع الجاي».</div>';

      const help = offline ? (
        '<div class="card" style="border-color:#5a2b2b">' +
        '<div class="card-title">المساعد محتاج السيرفر المحلي</div>' +
        '<div class="card-note">النسخة اللي على الإنترنت (GitHub Pages) مالهاش سيرفر، فمفيش رد هنا. شغّل النسخة المحلية:</div>' +
        '<pre class="ai-code">cd omar-virtual-office\npython3 server.py</pre>' +
        '<div class="card-note">وبعدها افتح <b>http://localhost:8000</b>. المفتاح بيتحط في ملف <b>.env</b> جانب <b>server.py</b>، ومش بيتبعت للمتصفح.</div>' +
        '<div class="row-actions"><button class="btn btn-sm" id="aiRetry" type="button">جرّب الاتصال تاني</button></div>' +
        '</div>'
      ) : '';

      mountEl.innerHTML =
        '<div class="side-head">' +
          '<div class="side-avatar" style="background:#63b3ed">AI</div>' +
          '<div><div class="side-name">المساعد الآلي</div>' +
          '<div class="side-role">مساعد آلي — مش موظف ومش شخص حقيقي</div>' +
          '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + statusChip + '</div></div>' +
        '</div>' +
        help +
        models +
        '<div class="ai-log" id="aiLog">' + msgs + '</div>' +
        '<div class="ai-compose">' +
          '<textarea class="input" id="aiInput" rows="2" placeholder="اكتب للمساعد… (Enter للإرسال)"></textarea>' +
          '<button class="btn btn-primary" id="aiSend" type="button"' + (this.busy ? ' disabled' : '') + '>' + (this.busy ? 'بيبعت…' : 'إرسال') + '</button>' +
        '</div>' +
        '<div class="dim" style="margin-top:8px">المساعد بيشوف مهامك وأشخاصك من الحالة الحالية. هو بيقترح بس — مفيش أي إرسال أو تعديل خارجي بيحصل من عنده.</div>';

      const log = mountEl.querySelector('#aiLog');
      if (log) log.scrollTop = log.scrollHeight;

      const input = mountEl.querySelector('#aiInput');
      const send = () => { const v = input.value; input.value = ''; this.send(v); };
      mountEl.querySelector('#aiSend').addEventListener('click', send);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
      });
      const sel = mountEl.querySelector('#aiModel');
      if (sel) sel.addEventListener('change', () => { this.current = sel.value; this.renderAgain(); });
      const retry = mountEl.querySelector('#aiRetry');
      if (retry) retry.addEventListener('click', async () => { this.checked = false; await this.probe(true); this.renderAgain(); });
      mountEl.querySelectorAll('[data-ai-task]').forEach((b) => b.addEventListener('click', () => {
        const m = this.messages[parseInt(b.getAttribute('data-ai-task'), 10)];
        if (!m) return;
        const firstLine = m.text.split('\n').map((s) => s.replace(/^[-•*\d.\s]+/, '').trim()).filter(Boolean)[0] || m.text;
        global.Forms.taskModal(null, { title: firstLine.slice(0, 90), output: m.text.slice(0, 300) });
      }));
    }
  };

  global.AI = AI;
})(window);
