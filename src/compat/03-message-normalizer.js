  function getMessageArrays(root) {
    const result = [];
    const seen = new WeakSet();

    function walk(value, path) {
      if (!value || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);

      if (Array.isArray(value)) return;

      for (const key of Object.keys(value)) {
        if (MESSAGE_KEYS.has(key) && Array.isArray(value[key])) {
          result.push({ value: value[key], path: `${path}.${key}` });
          continue;
        }

        if (
          key !== 'content' &&
          key !== 'prompt' &&
          key !== 'user_input' &&
          value[key] &&
          typeof value[key] === 'object'
        ) {
          walk(value[key], `${path}.${key}`);
        }
      }
    }

    walk(root, 'request');
    return result;
  }

  function scanLastRole(root) {
    const arrays = getMessageArrays(root);
    for (const { value, path } of arrays) {
      if (!Array.isArray(value) || !value.length) continue;
      const last = value[value.length - 1];
      return {
        role: typeof last?.role === 'string' ? last.role : null,
        path: `${path}[${value.length - 1}]`,
      };
    }
    return null;
  }

  function lastRoleAllowed(role) {
    if (!role) return true;
    if (config.lastRolePolicy === 'user_only') return role === 'user';
    return role === 'user' || role === 'system';
  }

  function checkLastRole(root, source = '请求') {
    if (!config.lastRoleCheck) return null;
    const info = scanLastRole(root);
    if (!info || !info.role || lastRoleAllowed(info.role)) return null;

    const expected = config.lastRolePolicy === 'user_only'
      ? 'user'
      : 'user / system';

    return {
      ...info,
      message: `${source}末尾消息 role=${info.role}，不符合要求（要求：${expected}）。`,
      expected,
    };
  }

  // v15：拦截后在设置面板短暂高亮"放行下一次"按钮，提示用户可手动放行。
  let bypassButtonNode = null;
  function offerBypass() {
    try {
      if (!bypassButtonNode) return;
      bypassButtonNode.classList.add('thtg-bypass-hint');
      setTimeout(() => bypassButtonNode?.classList.remove('thtg-bypass-hint'), 6000);
    } catch {}
  }

  // v15：自动修复——从请求体中移除末尾不合规消息（仅当剩余末尾合规时才生效）。
  function tryFixLastRole(root) {
    try {
      const arrays = getMessageArrays(root);
      for (const { value } of arrays) {
        if (!Array.isArray(value) || value.length < 2) continue;
        const last = value[value.length - 1];
        if (typeof last?.role === 'string' && !lastRoleAllowed(last.role)) {
          value.pop();
          const newLast = value[value.length - 1];
          if (newLast && typeof newLast.role === 'string' && lastRoleAllowed(newLast.role)) {
            return true;
          }
          value.push(last); // 修不好就恢复原样，走拦截流程。
          return false;
        }
      }
    } catch {}
    return false;
  }

  // ==================== v15：亮暗主题跟随系统 ====================
  // 通过 prefers-color-scheme 侦测系统亮暗，切换本插件设置面板的配色。
  // 只影响本插件 UI，不改酒馆全局主题；PC 与移动端浏览器均支持该媒体查询。
  let themeMedia = null;
  function applyGuardTheme() {
    try {
      const d = getHostDocument();
      const rootEl = d.getElementById('th-tool-guard-settings');
      if (!rootEl) return;
      const mode = config.appearanceMode || (config.themeFollowSystem !== false ? 'auto' : 'dark');
      const dark = mode === 'dark' || (mode === 'auto' && (getHostWindow().matchMedia?.('(prefers-color-scheme: dark)').matches ?? true));
      const accent = /^#[0-9a-f]{6}$/i.test(config.accentColor || '') ? config.accentColor : '#7188ff';
      const rgb = [1,3,5].map(i => parseInt(accent.slice(i,i+2),16)).join(',');
      rootEl.style.setProperty('--tg-accent', accent); rootEl.style.setProperty('--tg-rgb', rgb);
      rootEl.classList.toggle('thtg-smooth',config.smoothMode===true);
      rootEl.classList.toggle('thtg-light', !dark);
      rootEl.classList.toggle('thtg-dark', dark);
    } catch {}
  }

  function installThemeWatcher() {
    try {
      const w = getHostWindow();
      if (typeof w.matchMedia !== 'function' || themeMedia) return;
      themeMedia = w.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyGuardTheme();
      themeHandler = handler;
      if (typeof themeMedia.addEventListener === 'function') themeMedia.addEventListener('change', handler);
      else if (typeof themeMedia.addListener === 'function') themeMedia.addListener(handler); // 旧版移动端 WebView 兼容
    } catch {}
  }

  function isTargetURL(url) {
    try {
      const parsed = new URL(String(url), getHostWindow().location?.href);
      return parsed.pathname === '/api/backends/chat-completions/generate';
    } catch {
      return String(url).includes('/api/backends/chat-completions/generate');
    }
  }

  async function readFetchBody(input, init) {
    try {
      if (init && Object.prototype.hasOwnProperty.call(init, 'body') && init.body != null) {
        if (typeof init.body === 'string') return { text: init.body };
        if (typeof init.body.text === 'function') return { text: await init.body.text() };
        return { text: null };
      }
      if (input && typeof input.clone === 'function' && typeof input.url === 'string') return { text: await input.clone().text() };
    } catch (error) { return { error }; }
    return { text: null };
  }

  function getTavernContext() {
    try {
      const w = getHostWindow();
      return w.SillyTavern?.getContext?.() || w.getContext?.() || null;
    } catch { return null; }
  }

  function collectTokenText(value, parts = []) {
    if (value == null) return parts;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') { parts.push(String(value)); return parts; }
    if (Array.isArray(value)) { for (const item of value) collectTokenText(item, parts); return parts; }
    if (typeof value === 'object') {
      const preferred = ['role', 'name', 'content', 'text', 'parts', 'input_text', 'input', 'system', 'prompt'];
      for (const key of preferred) if (key in value) collectTokenText(value[key], parts);
    }
    return parts;
  }

  // Normalize known message containers, never fall back to just user_input.
