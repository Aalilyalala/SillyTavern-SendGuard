  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function parseDate(text) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const [year, month, day] = text.split('-').map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return dateKey(date) === text ? date : null;
  }
  // Calendar serials, not elapsed local milliseconds: DST days remain one day.
  const serial = date => {
    const utc = new Date(0);
    utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    utc.setUTCHours(0, 0, 0, 0);
    return utc.getTime() / DAY;
  };
  async function all() { return (await transaction('readonly', store => store.getAll())) || []; }
  async function inRange(first, exclusive) {
    const db = await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readonly');
      const range=host().IDBKeyRange.bound(+first,+exclusive,false,true);
      const req=tx.objectStore(STORE).index('startedAt').getAll(range);
      req.onsuccess=()=>resolve(req.result || []); req.onerror=()=>reject(req.error);
    });
  }
  function mount(root) {
    const d = root?.ownerDocument || doc();
    if (!root || typeof root.appendChild !== 'function') return null;
    const existing = root.querySelector('[data-usage-v16]');
    if (existing) return existing;
    const panel = d.createElement('section');
    panel.dataset.usageV16 = 'true';
    panel.style.cssText = 'padding:12px;margin:10px 0;border:1px solid currentColor;border-radius:8px;font:inherit;color:inherit;';
    function element(tag, text, parent = panel) {
      const el = d.createElement(tag);
      if (text !== undefined) el.textContent = text;
      parent.appendChild(el);
      return el;
    }
    element('h3', '请求与 Token 统计');
    const controls = element('div');
    controls.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center';
    const select = element('select', undefined, controls);
    select.setAttribute('aria-label', '统计范围');
    for (const [value, label] of [['today', '今日'], ['7', '近7日'], ['30', '近30日'], ['month', '本月'], ['custom', '自定义']]) {
      const option = element('option', label, select); option.value = value;
    }
    const start = element('input', undefined, controls);
    const end = element('input', undefined, controls);
    start.type = end.type = 'date';
    start.setAttribute('aria-label', '开始日期'); end.setAttribute('aria-label', '结束日期（含）');
    start.value = end.value = dateKey(new Date());
    const refresh = element('button', '刷新', controls);
    const exportButton = element('button', '导出 JSON', controls);
    const clear = element('button', '清空记录', controls);
    for (const button of [refresh, exportButton, clear]) button.type = 'button';
    const summary = element('div');
    summary.setAttribute('aria-live', 'polite');
    element('p', '本地平均值只使用新版确认已完整识别文字的记录。旧版或部分读取的估算不混入平均值；旧记录仍会保留在导出文件中。页面刷新前未完成的请求，状态可能无法确认。');
    const note = element('p', '输入/输出均值分别只除以各自有效样本数，未知不计为零。Claude 输入含缓存读写；Gemini 输出含已报告的思考 Token。本地估算不混入服务端用量。导出包含全部记录；清空会终止当前记录的统计保存，但不取消 API。');
    note.style.cssText = 'font-size:0.85em;opacity:0.8';
    let generation = 0;
    function range() {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      let first = new Date(today), last = new Date(today);
      if (select.value === 'custom') { first = parseDate(start.value); last = parseDate(end.value); }
      else if (select.value === 'month') first.setDate(1);
      else if (select.value !== 'today') first.setDate(first.getDate() - Number(select.value) + 1);
      if (!first || !last || first > last) throw new Error('请选择有效日期范围，结束日不得早于开始日。');
      const exclusive = new Date(last); exclusive.setDate(exclusive.getDate() + 1);
      return { first, last, exclusive, days: serial(last) - serial(first) + 1 };
    }
    const format = n => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
    async function render() {
      const current = ++generation;
      start.disabled = end.disabled = select.value !== 'custom';
      try {
        const r = range();
        const records = (await inRange(r.first,r.exclusive)).filter(item => item.sent !== false);
        if (current !== generation) return;
        summary.replaceChildren();
        element('p', `${dateKey(r.first)} 至 ${dateKey(r.last)}（含结束日），${r.days} 个日历日`, summary);
        const statuses = { success: 0, failed: 0, aborted: 0, pending: 0 };
        const activeDays = new Set();
        for (const item of records) {
          if (item.status in statuses) statuses[item.status]++;
          activeDays.add(dateKey(new Date(item.startedAt)));
        }
        element('p', `发送 ${records.length} 次；成功 ${statuses.success}，失败 ${statuses.failed}，中止 ${statuses.aborted}，待完成 ${statuses.pending}`, summary);
        element('p', `日均调用 ${format(records.length / r.days)}；活跃日 ${activeDays.size}，活跃日均 ${activeDays.size ? format(records.length / activeDays.size) : '—'}`, summary);
        for (const [key, label] of [['inputTokens', '服务端输入'], ['outputTokens', '服务端输出'], ['localInputTokens', '本地输入估算（独立）']]) {
          const values = records.filter(item => key !== 'localInputTokens' || item.inputSummary?.coverage === 'complete').map(item => count(item[key])).filter(value => value !== null);
          const total = values.reduce((a, b) => a + b, 0);
          const coverage = records.length ? `${format(values.length / records.length * 100)}%` : '—';
          element('p', `${label}：总量 ${values.length ? format(total) : '—'}；每次均值 ${values.length ? format(total / values.length) : '—'}；有效样本 ${values.length}/${records.length}，覆盖率 ${coverage}`, summary);
        }
      } catch (error) {
        if (current !== generation) return;
        summary.textContent = error.message?.startsWith('请选择') ? error.message : '无法读取统计，请检查浏览器存储权限后刷新。';
        if (!error.message?.startsWith('请选择')) warn(error);
      }
    }
    select.addEventListener('change', render);
    start.addEventListener('change', render); end.addEventListener('change', render);
    refresh.addEventListener('click', render);
    exportButton.addEventListener('click', async () => {
      try {
        const records = await all();
        const w = d.defaultView || host();
        const blob = new w.Blob([JSON.stringify({ version: 16, exportedAt: new Date().toISOString(), records }, null, 2)], { type: 'application/json' });
        const url = w.URL.createObjectURL(blob);
        const link = element('a'); link.href = url; link.download = `usage-v16-${dateKey(new Date())}.json`;
        link.click(); link.remove();
        w.setTimeout(() => w.URL.revokeObjectURL(url), 1000);
      } catch (error) { warn(error); }
    });
    clear.addEventListener('click', async () => {
      try {
        if (!(d.defaultView || host()).confirm('确认清空全部用量记录？此操作不可撤销，当前请求之后也不会重新写入。')) return;
        // Disable future saves from live objects, then drain writes already queued before clearing.
        for (const record of live) { record.id = null; }
        live.clear();
        await Promise.all([...queues.values()]);
        await transaction('readwrite', store => store.clear());
        await render();
      } catch (error) { warn(error); }
    });
    root.appendChild(panel);
    void render();
    return panel;
  }
  function blocked() { /* Blocked requests are intentionally not counted as sent. */ }
  return { begin, finish, observe, mount, blocked };
})();

  const duplicateReservations = new Map();
  let activeGuard = null;
  const FORWARD_MARK = '__th_guard_v16_forward__';

  function applyOutputTokenPolicy(body, url) {
    if (!config.outputTokenEnabled) return { changed: false, field: '', before: null, after: null };
    const value = parsePositiveInteger(config.outputTokens);
    if (!value) return { changed: false, field: '', before: null, after: null };
    const text = String(url || '');
    const target = config.outputTestOnly === true ? JSON.parse(JSON.stringify(body)) : body;
    if (config.outputField === 'gemini' || (config.outputField === 'auto' && /gemini|generativelanguage/i.test(text))) {
      target.generationConfig = target.generationConfig && typeof target.generationConfig === 'object' ? target.generationConfig : {};
      const before = target.generationConfig.maxOutputTokens ?? null;
      target.generationConfig.maxOutputTokens = value;
      return { changed: before !== value, field: 'generationConfig.maxOutputTokens', before, after: value };
    }
    let field = config.outputField;
    if (field === 'auto') field = Object.hasOwn(body, 'max_completion_tokens') ? 'max_completion_tokens' : 'max_tokens';
    const exists = Object.hasOwn(target, field);
    if (!exists && config.outputAddMissing !== true) return { changed: false, field, before: null, after: null };
    const before = target[field] ?? null;
    target[field] = value;
    const conflict = field === 'max_completion_tokens' ? Object.hasOwn(target, 'max_tokens') : Object.hasOwn(target, 'max_completion_tokens');
    if (field === 'max_completion_tokens' && conflict) delete target.max_tokens;
    if (field === 'max_tokens' && conflict) delete target.max_completion_tokens;
    return { changed: before !== value || !exists || conflict, field, before, after: value };
  }
