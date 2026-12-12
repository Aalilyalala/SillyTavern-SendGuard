  function createSettingsUI() {
    const d = getHostDocument();
    if (!d?.body) return false;

    const container =
      d.querySelector('#extensions_settings2') ||
      d.querySelector('#extensions_settings') ||
      d.querySelector('#extensions_settings2 .extensions_settings');
    if (!container) return false;

    // 清理可能残留的旧版本（v10 ~ v13）DOM，避免重复挂载。
    d.getElementById('th-tool-guard-settings')?.remove();
    d.getElementById('th-tool-guard-v13-settings')?.remove();
    d.getElementById('th-tool-guard-style')?.remove();
    d.getElementById('th-tool-guard-v10-style')?.remove();

    const style = d.createElement('style');
    style.id = 'th-tool-guard-style';
    style.textContent = `
      #th-tool-guard-settings { margin: 0; }
      #th-tool-guard-settings .inline-drawer-header {
        padding: 12px 14px;
        border-radius: 10px 10px 0 0;
      }
      #th-tool-guard-settings .inline-drawer-content {
        padding: 10px 12px 12px;
      }
      #th-tool-guard-settings .thtg-section {
        margin: 7px 0;
        padding: 11px 12px;
        border: 1px solid var(--SmartThemeBorderColor, rgba(127,127,127,.18));
        border-radius: 10px;
        background: var(--SmartThemeBlurTintColor, rgba(0,0,0,.045));
      }
      #th-tool-guard-settings .thtg-title {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 700;
        letter-spacing: .1px;
      }
      #th-tool-guard-settings .thtg-badge {
        margin-left: auto;
        font-size: .72em;
        opacity: .55;
        font-weight: 500;
      }
      #th-tool-guard-settings .thtg-row { margin: 7px 0; }
      #th-tool-guard-settings .thtg-row:last-child { margin-bottom: 0; }
      #th-tool-guard-settings select,
      #th-tool-guard-settings input[type=number] {
        width: 100%;
        box-sizing: border-box;
        margin-top: 5px;
      }
      #th-tool-guard-settings .thtg-help {
        opacity: .58;
        font-size: .8em;
        line-height: 1.45;
        margin-top: 5px;
      }
      #th-tool-guard-settings .thtg-fixed-policy {
        margin-top: 7px;
        padding: 8px 9px;
        border-radius: 8px;
        background: var(--SmartThemeBlurTintColor, rgba(0,0,0,.08));
        font-size: .9em;
      }
      #th-tool-guard-settings .thtg-status {
        margin-top: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: var(--SmartThemeBlurTintColor, rgba(0,0,0,.08));
        font-size: .88em;
      }
      #th-tool-guard-settings .thtg-danger { color: #ff7b8d; }

      /* v15：亮暗主题（跟随系统 prefers-color-scheme） */
      #th-tool-guard-settings.thtg-light .thtg-section {
        background: rgba(255,255,255,.65);
        border-color: rgba(0,0,0,.12);
        color: #1c1c1e;
      }
      #th-tool-guard-settings.thtg-light .thtg-fixed-policy,
      #th-tool-guard-settings.thtg-light .thtg-status {
        background: rgba(0,0,0,.06);
        color: #1c1c1e;
      }
      #th-tool-guard-settings.thtg-light [data-diagnostic-log] {
        background: rgba(0,0,0,.06) !important;
        color: #1c1c1e;
      }
      #th-tool-guard-settings.thtg-light .thtg-danger { color: #c62838; }
      #th-tool-guard-settings.thtg-dark .thtg-section {
        background: rgba(255,255,255,.04);
      }

      /* v15：放行按钮拦截时高亮提示 */
      #th-tool-guard-settings .thtg-bypass-hint {
        animation: thtg-pulse 1s ease-in-out 5;
        outline: 2px solid #ffb454;
      }
      @keyframes thtg-pulse { 50% { opacity: .45; } }

      /* v15：移动端适配——窄屏时按钮铺满整行、触控目标加大 */
      @media (max-width: 600px) {
        #th-tool-guard-settings .menu_button {
          display: block;
          width: 100%;
          box-sizing: border-box;
          margin: 5px 0;
          padding: 10px 12px;
          min-height: 42px;
        }
        #th-tool-guard-settings .inline-drawer-content { padding: 8px 8px 10px; }
        #th-tool-guard-settings input[type=checkbox] {
          transform: scale(1.15);
          margin-right: 6px;
        }
      }
    `;
    style.textContent += "/* Scoped glass surface. Solid translucent fallback remains readable without blur. */\n#th-tool-guard-settings {\n  --tg-accent: #7188ff; --tg-rgb: 113,136,255;\n  --tg-text: #edf0f8; --tg-muted: #b4bdce; --tg-surface: rgba(24,28,39,.93);\n  --tg-card: rgba(255,255,255,.055); --tg-border: rgba(224,232,255,.14);\n  --tg-field: rgba(8,12,21,.46); --tg-shadow: 0 14px 38px rgba(0,0,0,.18);\n  color: var(--tg-text); background: var(--tg-surface); border: 1px solid var(--tg-border);\n  border-radius: 24px; box-shadow: var(--tg-shadow); padding: 6px; margin-block: 12px;\n  font-size: 14px; line-height: 1.65; isolation: isolate; overflow-wrap: anywhere;\n  color-scheme: dark;\n}\n#th-tool-guard-settings.thtg-light {\n  --tg-text: #202838; --tg-muted: #536078; --tg-surface: rgba(246,248,255,.94);\n  --tg-card: rgba(255,255,255,.70); --tg-border: rgba(44,60,95,.14);\n  --tg-field: rgba(255,255,255,.88); --tg-shadow: 0 12px 35px rgba(42,58,90,.10);\n  color-scheme: light;\n}\n@supports ((backdrop-filter: blur(12px)) or (-webkit-backdrop-filter: blur(12px))) {\n  #th-tool-guard-settings { background: rgba(22,26,37,.76); backdrop-filter: blur(18px) saturate(125%); -webkit-backdrop-filter: blur(18px) saturate(125%); }\n  #th-tool-guard-settings.thtg-light { background: rgba(244,247,255,.78); }\n}\n#th-tool-guard-settings * { box-sizing: border-box; }\n#th-tool-guard-settings [hidden] { display: none !important; }\n#th-tool-guard-settings .inline-drawer-header { border: 0; background: transparent; padding: 14px 12px; border-radius: 18px; color: var(--tg-text); }\n#th-tool-guard-settings .inline-drawer-content { padding: 4px 7px 12px; }\n#th-tool-guard-settings .thtg-title { font-size: 15px; font-weight: 700; color: var(--tg-text); letter-spacing: .02em; }\n#th-tool-guard-settings .thtg-badge { display: inline-block; font-size: 10px; font-weight: 500; padding: 3px 9px; border-radius: 99px; background: rgba(var(--tg-rgb),.15); color: var(--tg-text); border: 1px solid rgba(var(--tg-rgb),.25); vertical-align: middle; }\n#th-tool-guard-settings .thtg-section,\n#th-tool-guard-settings section[data-usage-v16] {\n  background: var(--tg-card) !important; border: 1px solid var(--tg-border) !important;\n  border-radius: 20px !important; padding: 16px !important; margin: 0 0 12px !important;\n  color: var(--tg-text) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.045); font: inherit !important;\n}\n#th-tool-guard-settings .thtg-row { margin: 12px 0; }\n#th-tool-guard-settings label { color: var(--tg-text); font-size: 14px; font-weight: 550; }\n#th-tool-guard-settings .checkbox_label { display: flex; align-items: flex-start; gap: 10px; line-height: 1.5; }\n#th-tool-guard-settings input[type=checkbox] { accent-color: var(--tg-accent); width: 19px; height: 19px; flex: 0 0 19px; margin: 2px 0 0; transform: none; cursor: pointer; }\n#th-tool-guard-settings .thtg-help,\n#th-tool-guard-settings section[data-usage-v16] > p { color: var(--tg-muted); font-size: 12px !important; line-height: 1.75; opacity: 1 !important; margin: 7px 0 0; }\n#th-tool-guard-settings .thtg-fixed-policy,\n#th-tool-guard-settings .thtg-status { background: rgba(var(--tg-rgb),.09) !important; border: 1px solid rgba(var(--tg-rgb),.20); color: var(--tg-text); border-radius: 14px; padding: 12px; font-size: 12px; margin-block: 10px; }\n#th-tool-guard-settings input:not([type=checkbox]):not([type=color]),\n#th-tool-guard-settings select { width: 100%; min-width: 0; min-height: 44px; margin-top: 7px; padding: 10px 12px; border: 1px solid var(--tg-border); border-radius: 12px; background: var(--tg-field); color: var(--tg-text); font: inherit; box-shadow: none; outline: none; }\n#th-tool-guard-settings input::placeholder { color: var(--tg-muted); opacity: .8; }\n#th-tool-guard-settings button { font: inherit; border-radius: 12px; min-height: 42px; padding: 9px 13px; border: 1px solid var(--tg-border); background: var(--tg-field); color: var(--tg-text); cursor: pointer; box-shadow: none; text-shadow: none; transition: background .15s, border-color .15s; }\n#th-tool-guard-settings button:hover { background: rgba(var(--tg-rgb),.15); border-color: rgba(var(--tg-rgb),.6); }\n#th-tool-guard-settings :is(button,input,select):focus-visible { outline: 2px solid var(--tg-accent); outline-offset: 3px; }\n#th-tool-guard-settings [data-bypass-once] { width: 100%; background: rgba(var(--tg-rgb),.18); border-color: rgba(var(--tg-rgb),.45); font-weight: 650; }\n#th-tool-guard-settings [data-diagnostic-log] { background: var(--tg-field) !important; color: var(--tg-muted); border: 1px solid var(--tg-border); border-radius: 12px !important; padding: 12px !important; font-size: 11px !important; }\n#th-tool-guard-settings .thtg-color-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }\n#th-tool-guard-settings .thtg-color-row label { display: flex; align-items: center; gap: 12px; }\n#th-tool-guard-settings input[type=color] { width: 52px; height: 36px; padding: 3px; border: 1px solid var(--tg-border); border-radius: 10px; background: var(--tg-field); cursor: pointer; }\n#th-tool-guard-settings [data-accent-label] { font-size: 12px; color: var(--tg-muted); }\n#th-tool-guard-settings .thtg-swatches { display: flex; gap: 12px; flex-wrap: wrap; margin-block: 12px; }\n#th-tool-guard-settings button.thtg-swatch { width: 40px; min-height: 40px; padding: 0; border-radius: 50%; background: var(--swatch); border: 3px solid var(--tg-surface); outline: 1px solid var(--tg-border); }\n#th-tool-guard-settings button.thtg-swatch[aria-pressed=true] { outline: 2px solid var(--tg-text); outline-offset: 2px; }\n#th-tool-guard-settings section[data-usage-v16] h3 { font-size: 15px; margin: 0 0 12px; color: var(--tg-text); }\n#th-tool-guard-settings section[data-usage-v16] > div:first-of-type { display: grid !important; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px !important; }\n#th-tool-guard-settings section[data-usage-v16] select { grid-column: 1 / -1; }\n#th-tool-guard-settings section[data-usage-v16] input { margin-top: 0 !important; font-size: 12px !important; }\n#th-tool-guard-settings section[data-usage-v16] [aria-live] p { border-radius: 12px; border: 1px solid var(--tg-border); background: var(--tg-field); padding: 11px 12px; margin: 9px 0; font-size: 12px; line-height: 1.8; }\n#th-tool-guard-settings section[data-usage-v16] input:disabled { opacity: .45; }\n#th-tool-guard-settings .thtg-danger { color: #e86578 !important; }\n#th-tool-guard-settings.thtg-light .thtg-danger { color: #ae253c !important; }\n@media (max-width: 480px) {\n  #th-tool-guard-settings { border-radius: 20px; padding: 3px; }\n  #th-tool-guard-settings .thtg-section, #th-tool-guard-settings section[data-usage-v16] { padding: 13px !important; border-radius: 17px !important; }\n  #th-tool-guard-settings button { width: auto; margin: 2px 0; }\n}\n@media (prefers-reduced-motion: reduce) { #th-tool-guard-settings button { transition: none; } }\n@media (prefers-reduced-transparency: reduce) { #th-tool-guard-settings { backdrop-filter: none; -webkit-backdrop-filter: none; background: var(--tg-surface); } }\n\n#th-tool-guard-settings .thtg-authors { text-align: center; background: linear-gradient(135deg, rgba(var(--tg-rgb),.12), var(--tg-card)) !important; }\n#th-tool-guard-settings .thtg-author-heading { color: var(--tg-muted); font-size: 11px; letter-spacing: .12em; }\n#th-tool-guard-settings .thtg-author-signature { color: var(--tg-text); font-weight: 700; font-size: 17px; margin: 5px 0 17px; }\n#th-tool-guard-settings .thtg-author-list { display: flex; justify-content: center; gap: 38px; flex-wrap: wrap; }\n#th-tool-guard-settings .thtg-author { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; }\n#th-tool-guard-settings .thtg-author img { display: block; width: 64px; height: 64px; min-width: 64px; max-width: 64px; border-radius: 50%; object-fit: cover; aspect-ratio: 1; border: 2px solid var(--tg-border); outline: 3px solid rgba(var(--tg-rgb),.16); outline-offset: 3px; box-shadow: 0 6px 16px rgba(0,0,0,.12); }\n#th-tool-guard-settings .thtg-author figcaption { font-size: 12px; color: var(--tg-muted); }\n\n#th-tool-guard-settings .thtg-user-guide p,\n#th-tool-guard-settings .thtg-user-guide li { font-size: 12px; line-height: 1.85; color: var(--tg-muted); }\n#th-tool-guard-settings .thtg-user-guide .thtg-title:not(:first-child) { margin-top: 19px; font-size: 14px; }\n#th-tool-guard-settings .thtg-user-guide ul,\n#th-tool-guard-settings .thtg-user-guide ol { padding-left: 22px; margin: 10px 0; }\n#th-tool-guard-settings .thtg-user-guide li { margin: 9px 0; }\n#th-tool-guard-settings .thtg-user-guide b { color: var(--tg-text); font-weight: 650; }\n#th-tool-guard-settings .thtg-guide-tip { padding: 11px 13px; background: rgba(var(--tg-rgb),.10); border: 1px solid rgba(var(--tg-rgb),.22); border-radius: 12px; color: var(--tg-text); font-size: 12px; line-height: 1.8; }\n";
    style.textContent += '#th-tool-guard-settings.thtg-smooth {backdrop-filter:none;-webkit-backdrop-filter:none;background:var(--tg-surface);}';

    style.textContent += '#th-tool-guard-settings{position:relative;border-radius:30px;background:linear-gradient(135deg,rgba(32,38,58,.72),rgba(50,68,92,.42) 48%,rgba(33,46,62,.72));border:1px solid rgba(226,239,255,.24);box-shadow:0 20px 55px rgba(0,0,0,.24),inset 0 1px rgba(255,255,255,.16);backdrop-filter:blur(28px) saturate(155%);-webkit-backdrop-filter:blur(28px) saturate(155%);overflow:hidden;}#th-tool-guard-settings:before{content:"";position:absolute;inset:-35% 45% 58% -18%;z-index:-1;background:radial-gradient(circle,rgba(150,177,255,.28),transparent 68%);filter:blur(6px);pointer-events:none;}#th-tool-guard-settings:after{content:"";position:absolute;inset:58% -18% -35% 48%;z-index:-1;background:radial-gradient(circle,rgba(89,224,211,.22),transparent 68%);filter:blur(8px);pointer-events:none;}#th-tool-guard-settings .thtg-section{border-radius:23px!important;background:linear-gradient(145deg,rgba(255,255,255,.095),rgba(255,255,255,.035))!important;border-color:rgba(226,239,255,.18)!important;box-shadow:inset 0 1px rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.08)!important;}#th-tool-guard-settings input:not([type=checkbox]):not([type=color]),#th-tool-guard-settings select{border-radius:16px;min-height:46px;background:rgba(5,12,24,.30);border-color:rgba(226,239,255,.20);transition:border-color .2s,box-shadow .2s,transform .2s;}#th-tool-guard-settings input:not([type=checkbox]):focus,#th-tool-guard-settings select:focus{transform:translateY(-1px);box-shadow:0 0 0 4px rgba(var(--tg-rgb),.13),0 8px 18px rgba(0,0,0,.12);}'
    ;
    d.head.appendChild(style);

    uiRoot = d.createElement('div');
    uiRoot.id = 'th-tool-guard-settings';
    uiRoot.className = 'inline-drawer';
    uiRoot.innerHTML = `
      <div class="inline-drawer-toggle inline-drawer-header">
        <span class="thtg-title">发送检查 <span class="thtg-badge">SendGuard · ${VERSION}</span></span>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
      </div>
      <div class="inline-drawer-content">
        <div class="thtg-section">
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-enabled><span>开启发送前检查</span></label></div>
          <div class="thtg-fixed-policy"><b>不符合规则的请求会被暂停</b><div class="thtg-help">不确定怎么设置时，先只开启“发送检查”和“测试模式”。</div></div>
          <div class="thtg-row"><button type="button" class="menu_button" data-bypass-once>本次放行</button>
            <div class="thtg-help">被误拦时点这里，然后重新发送。只跳过下一次检查。</div></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-ignore-empty-tools><span>拦截工具调用</span></label>
            <div class="thtg-help">请求里有 tools、functions 等字段时暂停发送。关闭后不检查工具。</div></div>
          <div class="thtg-row"><label>防重复（毫秒）<input type="number" min="0" step="100" data-dup-window placeholder="500"></label><div class="thtg-help">500 = 半秒内不重复发送相同请求；填 0 关闭。</div></div>
          <div class="thtg-row"><label>请求大小上限（字节）<input type="number" min="0" step="1000" data-max-body-bytes placeholder="留空 = 不限制"></label><div class="thtg-help">只限制请求正文大小，不是字数，也不是 Token。</div></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-theme-follow><span>跟随系统主题</span></label>
            <div class="thtg-help">只改变本插件的颜色。</div></div>
        </div>

        <div class="thtg-section">
          <div class="thtg-title">其他设置</div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-hide-api-test><span>隐藏“测试消息”按钮</span></label>
          <div class="thtg-help">隐藏连接设置里的测试按钮，不影响正常聊天。</div></div>
        </div>

        <div class="thtg-section">
          <div class="thtg-title">输入 Token</div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-token-check-enabled><span>计算输入 Token</span></label>
            <div class="thtg-help">只用于参考和上下限检查，不等于账单用量。</div></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-token-filter><span>超出范围就暂停发送</span></label>
            <div class="thtg-help">需要同时打开“计算输入 Token”。留空表示不限制。</div></div>
          <div class="thtg-row"><label>最少 Token<input type="number" min="0" step="1" data-min-input-tokens placeholder="不限制"></label></div>
          <div class="thtg-row"><label>最多 Token<input type="number" min="0" step="1" data-max-input-tokens placeholder="不限制"></label></div>
        </div>

        <div class="thtg-section">
          <div class="thtg-title">输出 Token</div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-output-token-enabled><span>固定输出上限</span></label>
            <div class="thtg-help">发送前把输出上限统一改成下面的数字。</div></div>
          <div class="thtg-row"><label>最大输出 Token<input type="number" min="1" step="1" data-output-tokens placeholder="4096"></label></div>
          <div class="thtg-row"><label>接口格式<select data-output-field><option value="auto">自动判断</option><option value="max_tokens">max_tokens</option><option value="max_completion_tokens">max_completion_tokens</option><option value="gemini">Gemini</option></select></label></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-output-add-missing><span>没有上限时自动添加</span></label></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-output-test-only><span>测试：只提示，不修改</span></label></div>
          <div class="thtg-help">默认关闭。先打开“测试：只提示，不修改”确认无误，再关闭测试并开启固定上限。</div>
        </div>

        <div class="thtg-section">
          <div class="thtg-title">消息顺序</div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-last-role-check><span>检查最后一条消息</span></label></div>
          <div class="thtg-row"><label>允许的角色
            <select data-last-role-policy><option value="user_or_system">用户或系统</option><option value="user_only">仅用户</option></select>
          </label></div>
          <div class="thtg-row"><label class="checkbox_label"><input type="checkbox" data-auto-fix-last-role><span>自动删除不符合的末条消息</span></label>
            <div class="thtg-help">谨慎开启。它可能改变发给模型的内容，但不会删除聊天记录。</div></div>
        </div>

        <div class="thtg-section">
          <div class="thtg-title">统计与排错</div>
          <div class="thtg-help">查看拦截次数、Token 用量和发送错误。不会保存聊天正文或密钥。</div>
          <pre data-diagnostic-log style="max-height:220px;overflow:auto;white-space:pre-wrap;word-break:break-all;margin:7px 0 6px;padding:8px;border-radius:7px;background:rgba(0,0,0,.12);font-size:.76em;line-height:1.35;">还没有排错记录</pre>
          <button type="button" class="menu_button" data-copy-diagnostic-log>复制记录</button>
          <button type="button" class="menu_button" data-clear-diagnostic-log>清空排错记录</button>
          <button type="button" class="menu_button" data-download-diagnostic-log>保存为文本文件</button>
        </div>

        <div class="thtg-status" data-stats aria-live="polite">今日拦截分类</div>
        <div class="thtg-status" data-status>正在加载，请稍等…</div>
      </div>
    `;
    container.appendChild(uiRoot);
    UsageV16.mount(uiRoot);
    mountAppearance(uiRoot);
    mountInputSummary(uiRoot);
    const authorFooter = d.createElement('footer');
    authorFooter.className = 'thtg-section thtg-authors';
    authorFooter.setAttribute('aria-label', '插件维护者');
    authorFooter.textContent = '维护者：Starlight · 基于原 v18 功能整理';
    uiRoot.querySelector('.inline-drawer-content').appendChild(authorFooter);

    uiRoot.querySelector('.inline-drawer-content').insertAdjacentHTML('beforeend', "<section class=\"thtg-section thtg-user-guide\" aria-label=\"插件介绍与使用方法\">\n  <div class=\"thtg-title\">插件做什么？</div>\n  <p>发送前检查请求，拦截工具调用和重复发送；还可以限制输入 Token、固定输出 Token，并统计用量。</p>\n  <div class=\"thtg-guide-tip\">输入 Token = 发给模型的内容；输出 Token = 模型最多生成的内容。两者都不是字数。</div>\n  <div class=\"thtg-title\">第一次使用</div>\n  <ol>\n    <li><b>打开“发送检查”。</b>不确定时先打开“测试模式”，只提示、不拦截。</li>\n    <li><b>防重复填 500。</b>表示 500 毫秒内不重复发送相同请求；填 0 关闭。</li>\n    <li><b>限制输入长度。</b>打开“计算输入 Token”和“超出范围就暂停发送”，再填写最少/最多 Token。</li>\n    <li><b>其他选项不懂就保持关闭或留空。</b>尤其谨慎使用“自动删除不符合的末条消息”。</li>\n    <li><b>正常聊天。</b>插件会在请求发出前自动处理。</li>\n  </ol>\n  <div class=\"thtg-title\">被拦截怎么办？</div>\n  <p>看提示确认原因；如果确定没问题，点“本次放行”，再重新发送。它只跳过下一次检查，不会自动重发。</p>\n  <p>不想拦截工具调用，就关闭“拦截工具调用”。其他规则不受影响。</p>\n  <div class=\"thtg-title\">怎么看用量？</div>\n  <p>在“用量统计”里选择日期并刷新。结束日期当天也会统计。</p>\n  <ul>\n    <li><b>平均每次 Token：</b>只计算拿到了用量数字的调用。没拿到数字不代表没消耗，也不会按 0 算。</li>\n    <li><b>平均每天调用：</b>包含所选范围内没使用的日子；“只算用过的日子”则不包含这些天。</li>\n    <li><b>服务器返回：</b>优先看这一项；中转站没有返回用量时，插件无法知道实际用了多少。</li>\n    <li><b>本地估算：</b>用内置 DeepSeek 分词器算的参考值，不保证和 Gemini、Claude 或中转站的收费数字一样。</li>\n  </ul>\n  <div class=\"thtg-title\">注意事项</div>\n  <ul>\n    <li>只能记录安装后、经过已接入入口的请求，不能代替中转站账单。</li>\n    <li>失败或取消不代表一定不收费，最终以服务商账单为准。</li>\n    <li>记录保存在当前浏览器和酒馆地址；清理网站数据后可能丢失，建议定期导出。</li>\n    <li>插件不保存聊天正文或密钥；清空记录后无法恢复。</li>\n    <li>发送异常时，在“统计与排错”里复制或保存记录。</li>\n  </ul>\n  <div class=\"thtg-guide-tip\">推荐顺序：打开发送检查 → 测试模式确认 → 再启用需要的限制。</div>\n</section>\n");
    statusNode = uiRoot.querySelector('[data-status]');
    statsNode = uiRoot.querySelector('[data-stats]');
    diagnosticLogNode = uiRoot.querySelector('[data-diagnostic-log]');
