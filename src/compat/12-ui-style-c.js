    const copyDiagnosticLogButton = uiRoot.querySelector('[data-copy-diagnostic-log]');
    copyDiagnosticLogButton?.addEventListener('click', copyDiagnosticLogs);
    const clearDiagnosticLogButton = uiRoot.querySelector('[data-clear-diagnostic-log]');
    clearDiagnosticLogButton?.addEventListener('click', clearDiagnosticLogs);
    const downloadDiagnosticLogButton = uiRoot.querySelector('[data-download-diagnostic-log]');
    downloadDiagnosticLogButton?.addEventListener('click', downloadDiagnosticLogs);
    updateDiagnosticLogUI();
    updateStatsUI();

    // v15：放行下一次
    bypassButtonNode = uiRoot.querySelector('[data-bypass-once]');
    bypassButtonNode?.addEventListener('click', () => {
      bypassNextRequest = true;
      setStatus('⚠ 下一次发送将不做检查，之后自动恢复');
      toast('warning', '已设置：下一次直接发送，不做检查；之后自动恢复。');
    });

    const enabled = uiRoot.querySelector('[data-enabled]');
    const hideApiTest = uiRoot.querySelector('[data-hide-api-test]');
    const tokenCheckEnabled = uiRoot.querySelector('[data-token-check-enabled]');
    const tokenFilter = uiRoot.querySelector('[data-token-filter]');
    const minInputTokens = uiRoot.querySelector('[data-min-input-tokens]');
    const maxInputTokens = uiRoot.querySelector('[data-max-input-tokens]');
    const lastRoleCheck = uiRoot.querySelector('[data-last-role-check]');
    const lastRolePolicy = uiRoot.querySelector('[data-last-role-policy]');
    const ignoreEmptyTools = uiRoot.querySelector('[data-ignore-empty-tools]');
    const dupWindow = uiRoot.querySelector('[data-dup-window]');
    const maxBodyBytes = uiRoot.querySelector('[data-max-body-bytes]');
    const themeFollow = uiRoot.querySelector('[data-theme-follow]');
    const autoFixLastRole = uiRoot.querySelector('[data-auto-fix-last-role]');
    const outputTokenEnabled = uiRoot.querySelector('[data-output-token-enabled]');
    const outputTokens = uiRoot.querySelector('[data-output-tokens]');
    const outputField = uiRoot.querySelector('[data-output-field]');
    const outputAddMissing = uiRoot.querySelector('[data-output-add-missing]');
    const outputTestOnly = uiRoot.querySelector('[data-output-test-only]');

    enabled.checked = !!config.enabled;
    hideApiTest.checked = config.hideApiTestButton !== false;
    tokenCheckEnabled.checked = config.tokenCheckEnabled !== false;
    tokenFilter.checked = !!config.filterModelTokenOptions;
    minInputTokens.value = config.minInputTokens ?? '';
    maxInputTokens.value = config.maxInputTokens ?? '';
    lastRoleCheck.checked = !!config.lastRoleCheck;
    lastRolePolicy.value = config.lastRolePolicy || 'user_or_system';
    ignoreEmptyTools.checked = config.blockToolCalls !== false;
    dupWindow.value = config.duplicateWindowMs ?? 500;
    maxBodyBytes.value = config.maxBodyBytes ?? '';
    themeFollow.checked = config.themeFollowSystem !== false;
    autoFixLastRole.checked = !!config.autoFixLastRole;
    outputTokenEnabled.checked = config.outputTokenEnabled === true;
    outputTokens.value = config.outputTokens ?? 4096;
    outputField.value = config.outputField || 'auto';
    outputAddMissing.checked = config.outputAddMissing !== false;
    outputTestOnly.checked = config.outputTestOnly === true;

    // v15：min/max 令牌填反时提示
    const validateTokenRange = () => {
      const lo = parsePositiveInteger(minInputTokens.value);
      const hi = parsePositiveInteger(maxInputTokens.value);
      if (lo !== null && hi !== null && lo > hi) {
        setStatus(`⚠ 最小令牌(${lo}) > 最大令牌(${hi})，所有请求都会被拦！`, true);
        toast('warning', '最小令牌大于最大令牌，请检查设置，否则所有请求都会被拦截。');
      }
    };

    enabled.addEventListener('change', () => { config.enabled = enabled.checked; saveConfig(); setStatus(config.enabled ? '✓ 已开启发送前检查' : '⚠ 已关闭发送前检查，用量仍会记录'); });
    hideApiTest.addEventListener('change', () => { config.hideApiTestButton = hideApiTest.checked; saveConfig(); removeApiTestButtons(); });
    tokenCheckEnabled.addEventListener('change', () => {
      config.tokenCheckEnabled = tokenCheckEnabled.checked;
      saveConfig();
      setStatus(config.tokenCheckEnabled ? '✓ 已开启本地 Token 计算' : '✓ 已关闭本地计算和 Token 上下限检查');
    });
    tokenFilter.addEventListener('change', () => { config.filterModelTokenOptions = tokenFilter.checked; saveConfig(); });
    minInputTokens.addEventListener('input', () => { config.minInputTokens = minInputTokens.value; saveConfig(); });
    maxInputTokens.addEventListener('input', () => { config.maxInputTokens = maxInputTokens.value; saveConfig(); });
    minInputTokens.addEventListener('change', validateTokenRange);
    maxInputTokens.addEventListener('change', validateTokenRange);
    ignoreEmptyTools.addEventListener('change', () => { config.blockToolCalls = ignoreEmptyTools.checked; config.ignoreEmptyToolsArray = false; saveConfig(); });
    dupWindow.addEventListener('input', () => {
      const n = parsePositiveInteger(dupWindow.value);
      config.duplicateWindowMs = n === null ? 500 : n;
      saveConfig();
    });
    maxBodyBytes.addEventListener('input', () => { config.maxBodyBytes = maxBodyBytes.value; saveConfig(); });
    themeFollow.addEventListener('change', () => { config.themeFollowSystem = themeFollow.checked; saveConfig(); applyGuardTheme(); });
    autoFixLastRole.addEventListener('change', () => { config.autoFixLastRole = autoFixLastRole.checked; saveConfig(); });
    lastRoleCheck.addEventListener('change', () => { config.lastRoleCheck = lastRoleCheck.checked; saveConfig(); setStatus(config.lastRoleCheck ? '✓ 末尾消息角色检测已启用' : '✓ 末尾消息角色检测已关闭'); });
    lastRolePolicy.addEventListener('change', () => { config.lastRolePolicy = lastRolePolicy.value; saveConfig(); });
    outputTokenEnabled.addEventListener('change', () => { config.outputTokenEnabled = outputTokenEnabled.checked; saveConfig(); setStatus(config.outputTokenEnabled ? '✓ 已开启固定输出 Token' : '✓ 已关闭固定输出 Token'); });
    outputTokens.addEventListener('input', () => { config.outputTokens = outputTokens.value; saveConfig(); });
    outputField.addEventListener('change', () => { config.outputField = outputField.value; saveConfig(); });
    outputAddMissing.addEventListener('change', () => { config.outputAddMissing = outputAddMissing.checked; saveConfig(); });
    outputTestOnly.addEventListener('change', () => { config.outputTestOnly = outputTestOnly.checked; saveConfig(); });

    removeApiTestButtons();
    applyGuardTheme();
    setStatus('✓ 已准备好，可以正常聊天了');
    return true;
  }

  // 用固定周期的轻量定时器取代 MutationObserver：
  // 每次 tick 只做两件便宜的事——确认设置面板已挂载、在小容器内清一次测试按钮。
  // 开销恒定，不随聊天记录长度或流式输出频率增长。
