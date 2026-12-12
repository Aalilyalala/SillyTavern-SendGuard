  function maintenanceTick() {
    const d = getHostDocument();
    if (!d?.body) return;
    try {
      if (!d.getElementById('th-tool-guard-settings')) {
        createSettingsUI();
      }
      // 某些宿主/扩展初始化流程可能在本脚本之后重新设置 window.fetch。
      // 发现上游已换，只重新把“当前 fetch”包在最外层；不会触碰数据库的其他逻辑。
      const w = getHostWindow();
      if (w && typeof w.fetch === 'function' && noteFetchReplacement(w)) {
        // Bug2 修复：真正重新接管——把新 fetch 当作上游重新包一层。
        try { delete w[FETCH_STATE_KEY]; } catch { w[FETCH_STATE_KEY] = undefined; }
        installFetchGuard();
      installRealmAdapters(); installXHRAdapters();
        diagnosticLog('✓ 已重新接管 fetch');
      }
      installRealmAdapters(); installXHRAdapters();
      removeApiTestButtons();
      updateStatsUI();
    } catch (error) {
      console.warn('[TH Tool Guard] maintenance tick failed:', error);
    }
  }

  function startMaintenanceLoop() {
    if (maintenanceTimer) return;
    maintenanceTick();
    maintenanceTimer = setInterval(maintenanceTick, MAINTENANCE_INTERVAL_MS);
  }

  function boot() {
    try {
      hostWindow = getHostWindow();
      hostDocument = getHostDocument();

      // 将旧位置读到的配置同步到宿主 localStorage，后续重进直接从稳定位置恢复。
      saveConfig();

      // Final fetch is the only enforcement layer; no redundant Tavern event hooks.
      installFetchGuard();
      installRealmAdapters(); installXHRAdapters();
      installApiTestButtonClickGuard();
      installThemeWatcher();
      startMaintenanceLoop();
      const dispose = () => {
        clearInterval(maintenanceTimer); DeepSeekLocal.dispose(); activeGuard = null; disposeRealmAdapters(); disposeXHRAdapters();
        clickController?.abort();
        try { delete getHostDocument().__TH_TOOL_GUARD_TEST_CLICK_GUARD__; } catch {}
        if (themeHandler) {
          themeMedia?.removeEventListener?.('change', themeHandler);
          themeMedia?.removeListener?.(themeHandler);
        }
        uiRoot?.remove();
        config.hideApiTestButton = false; removeApiTestButtons();
      };
      hostWindow.__TH_GUARD_V18_DISPOSE__ = dispose;
      window.addEventListener('pagehide', dispose, { once: true });

      installed = true;

      diagnosticLog('防火墙已安装；页面诊断日志已启用');
      console.info(`[TH Tool Guard ${VERSION}] installed`);
    } catch (error) {
      toast('error', `安装失败：${error?.message || error}`);
    }
  }

  boot();
})();
