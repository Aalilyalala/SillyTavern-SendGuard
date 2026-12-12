  const DIAGNOSTIC_LOG_LIMIT = 60;
  const DIAGNOSTIC_DEDUP_MS = 5000;
  let lastAcceptedBodyFingerprint = '';
  let lastAcceptedBodyAt = 0;

  const STATS_KEY = 'TH_TOOL_GUARD_STATS_V15';
  let stats = loadStats();
  function emptyBlockStats(){return {tool:0,dup:0,role:0,token:0,size:0};}
  if(!stats.blocked)stats.blocked={tool:stats.tool||0,dup:stats.dup||0,role:stats.role||0,token:stats.token||0,size:stats.size||0};if(!stats.tested)stats.tested=emptyBlockStats();
  stats.outputChanged = Number(stats.outputChanged) || 0;
  stats.outputPreviewed = Number(stats.outputPreviewed) || 0;
  // v15：误拦放行一次（下一个目标请求跳过全部检查）
  let bypassNextRequest = false;

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function loadStats() {
    try {
      const raw = getHostWindow().localStorage?.getItem(STATS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.date === todayKey()) return parsed;
    } catch {}
    return { date: todayKey(), tool: 0, dup: 0, role: 0, token: 0, size: 0 };
  }

  function bumpStat(kind, testMode = false) {
    if (stats.date !== todayKey()) stats = { date: todayKey(), blocked: emptyBlockStats(), tested: emptyBlockStats(), outputChanged: 0, outputPreviewed: 0 };
    if (kind === 'output') {
      stats[testMode ? 'outputPreviewed' : 'outputChanged'] += 1;
    } else {
      const bucket = testMode ? stats.tested : stats.blocked;
      bucket[kind] = (bucket[kind] || 0) + 1;
    }
    try { getHostWindow().localStorage?.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
    updateStatsUI();
  }

  let statsNode = null;
  function updateStatsUI() {
    if (stats.date !== todayKey()) stats = { date: todayKey(), blocked: emptyBlockStats(), tested: emptyBlockStats(), outputChanged: 0, outputPreviewed: 0 };
    if (!statsNode) return;
    const labels = { tool: '工具调用', dup: '重复发送', token: 'Token超限或无法读取', size: '内容过大', role: '末尾消息', output: '输出上限' };
    const render = bucket => Object.entries(labels).map(([key,label]) => `${label} ${bucket?.[key] || 0}`).join(' · ');
    const blockedTotal = Object.values(stats.blocked || {}).reduce((sum,value) => sum + (Number(value) || 0), 0);
    const testedTotal = Object.values(stats.tested || {}).reduce((sum,value) => sum + (Number(value) || 0), 0);
    statsNode.replaceChildren();
    const title = statsNode.ownerDocument.createElement('strong'); title.textContent = `今日真正拦截 ${blockedTotal} 次`; statsNode.appendChild(title);
    const detail = statsNode.ownerDocument.createElement('div'); detail.textContent = render(stats.blocked); statsNode.appendChild(detail);
    const test = statsNode.ownerDocument.createElement('div'); test.textContent = `测试模式命中 ${testedTotal} 次（只提示，仍已发送）`; statsNode.appendChild(test);
    const testDetail = statsNode.ownerDocument.createElement('small'); testDetail.textContent = render(stats.tested); statsNode.appendChild(testDetail);
    const output = statsNode.ownerDocument.createElement('small'); output.textContent = `输出参数已修正 ${stats.outputChanged} 次 · 测试模式发现 ${stats.outputPreviewed} 次`; statsNode.appendChild(output);
  }


  let diagnosticLogs = [];
  let diagnosticLogNode = null;
  let requestSequence = 0;
  let lastFetchReplacementKey = '';
  let lastFetchReplacementAt = 0;

  function diagnosticTime() {
    try { return new Date().toLocaleTimeString('zh-CN', {hour12:false}); }
    catch { return new Date().toISOString().slice(11,19); }
  }

  function shortBodyFingerprint(text) {
    let h = 2166136261;
    const s = String(text ?? '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function getFetchIdentity(fn) {
    if (!fn) return 'none';
    try {
      if (!fn.__TH_TOOL_GUARD_ID__) {
        Object.defineProperty(fn, '__TH_TOOL_GUARD_ID__', {
          value: `fetch@${Math.random().toString(36).slice(2,8)}`,
          configurable: true
        });
      }
      return fn.__TH_TOOL_GUARD_ID__;
    } catch { return String(fn.name || 'fetch'); }
  }

  function diagnosticLog(message, meta = '') {
    diagnosticLogs.push(`[${diagnosticTime()}] ${message}${meta ? ` ${meta}` : ''}`);
    if (diagnosticLogs.length > DIAGNOSTIC_LOG_LIMIT) {
      diagnosticLogs.splice(0, diagnosticLogs.length - DIAGNOSTIC_LOG_LIMIT);
    }
    updateDiagnosticLogUI();
  }

  function updateDiagnosticLogUI() {
    if (!diagnosticLogNode) return;
    // Bug1 修复：日志框是 <pre>，没有 value 属性，必须写 textContent。
    diagnosticLogNode.textContent = diagnosticLogs.join('\n') || '还没有排错记录';
    diagnosticLogNode.scrollTop = diagnosticLogNode.scrollHeight;
  }

  // v15：导出诊断日志为 .txt 文件下载
  function downloadDiagnosticLogs() {
    try {
      const d = getHostDocument();
      const blob = new Blob([diagnosticLogs.join('\n') || '（暂无诊断日志）'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = d.createElement('a');
      a.href = url;
      a.download = `tool-guard-log-${todayKey()}.txt`;
      d.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      toast('success', '诊断日志已导出。');
    } catch (e) {
      toast('warning', `导出失败：${e?.message || e}`);
    }
  }

  async function copyDiagnosticLogs() {
    const text = diagnosticLogs.join('\n') || '（暂无诊断日志）';

    // 酒馆面板/iframe 经常处于“文档未聚焦”，Clipboard API 会直接抛异常。
    // 先走 textarea + execCommand，不依赖 navigator.clipboard 的焦点策略。
    try {
      const d = getHostDocument();
      const ta = d.createElement('textarea');
      ta.value = text;
      ta.readOnly = true;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      d.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = d.execCommand('copy');
      ta.remove();
      if (ok) {
        toast('success', '诊断日志已复制。');
        return;
      }
    } catch {}

    toast('warning', '当前酒馆页面禁止自动复制，请长按日志框→全选→复制。');
  }

  function clearDiagnosticLogs() {
    diagnosticLogs = [];
    updateDiagnosticLogUI();
  }

  function noteFetchReplacement(w) {
    const current = w?.fetch;
    const state = w?.[FETCH_STATE_KEY];
    if (!w || typeof current !== 'function') return false;

    // 自己的 wrapper 不算外部接管。
    if (current?.[FETCH_GUARD_MARK] === true) return false;

    const old = state?.guardedFetch || state?.upstream || originalFetch;
    if (!old || current === old) return false;

    const key = `${getFetchIdentity(old)}>${getFetchIdentity(current)}`;
    const now = Date.now();
    const dedup = key === lastFetchReplacementKey && now - lastFetchReplacementAt < DIAGNOSTIC_DEDUP_MS;
    if (!dedup) {
      lastFetchReplacementKey = key;
      lastFetchReplacementAt = now;
      diagnosticLog(`⚠ fetch 外部接管`, `${getFetchIdentity(old)} → ${getFetchIdentity(current)}`);
    }
    // Bug2 修复：返回 true 让调用方重新接管，而不是只记一条日志。
    return true;
  }

  function getHostWindow() {
    try {
      return window.parent && window.parent !== window ? window.parent : window;
    } catch {
      return window;
    }
  }

  function getHostDocument() {
    try {
      return getHostWindow().document || document;
    } catch {
      return document;
    }
  }

  /*
   * 配置持久化：
   * 脚本可能运行在扩展 iframe，而 SillyTavern 的页面刷新/重建后，
   * iframe 自己的 localStorage 上下文不一定与宿主页面一致。
   * 因此配置统一优先保存到宿主窗口的 localStorage，并保留当前窗口作为兜底。
   * 不使用 sessionStorage，确保完全退出/重新进入后仍能恢复。
   */
  function getConfigStorage() {
    const stores = [];
    try {
      const w = getHostWindow();
      if (w?.localStorage) stores.push(w.localStorage);
    } catch {}

    try {
      if (typeof localStorage !== 'undefined' && !stores.includes(localStorage)) {
        stores.push(localStorage);
      }
    } catch {}

    return stores;
  }

  function loadConfig() {
    const stores = getConfigStorage();

    for (const storage of stores) {
      try {
        const raw = storage.getItem(CONFIG_KEY);
        if (!raw) continue;

        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;

        const restored = { ...DEFAULTS, ...parsed };

        // 防止旧版本/异常值把设置 UI 恢复成不可用状态。
        restored.enabled = restored.enabled !== false;
        restored.hideApiTestButton = restored.hideApiTestButton !== false;
        restored.filterModelTokenOptions = restored.filterModelTokenOptions !== false;
        restored.blockOutOfRangeTokenRequests = restored.blockOutOfRangeTokenRequests !== false;
        restored.tokenCheckEnabled = restored.tokenCheckEnabled !== false;
        restored.lastRoleCheck = restored.lastRoleCheck === true;
        restored.lastRolePolicy =
          restored.lastRolePolicy === 'user_only' ? 'user_only' : 'user_or_system';

        // v15 新增项的恢复与容错
        const dw = Number(restored.duplicateWindowMs);
        restored.duplicateWindowMs = Number.isFinite(dw) && dw >= 0 ? Math.floor(dw) : 500;
        restored.blockToolCalls = restored.blockToolCalls !== false;
        restored.testMode = restored.testMode === true;
        restored.ignoreEmptyToolsArray = false;
        restored.autoFixLastRole = restored.autoFixLastRole === true;
        restored.themeFollowSystem = restored.themeFollowSystem !== false;

        return restored;
      } catch {}
    }

    return { ...DEFAULTS };
  }

  function saveConfig() {
    const serialized = JSON.stringify(config);
    let saved = false;

    for (const storage of getConfigStorage()) {
      try {
        storage.setItem(CONFIG_KEY, serialized);
        saved = true;
      } catch {}
    }

    if (!saved) {
      console.warn(`[TH Tool Guard ${VERSION}] 无法写入持久化配置：localStorage 不可用。`);
    }
  }

  function toast(type, message) {
    try {
      const w = getHostWindow();
      if (w.toastr?.[type]) {
        w.toastr[type](message, '工具调用检查', {
          timeOut: 3000,
          extendedTimeOut: 3000,
          closeButton: true,
        });
        return;
      }
    } catch {}
    console[type === 'error' ? 'error' : 'warn'](
      `[TH Tool Guard ${VERSION}] ${message}`
    );
  }

  function setStatus(text, danger = false) {
    if (statusNode) {
      statusNode.textContent = text;
      statusNode.classList.toggle('thtg-danger', danger);
    }
  }

  /*
   * 扫描“结构”，不扫描普通文本。
   * 因此 content 里写“tools/function calling”不会误报。
   */
