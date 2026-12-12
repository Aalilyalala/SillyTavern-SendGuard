  function installFetchGuard() {
    const w = getHostWindow();
    if (typeof w?.fetch !== 'function' || w.fetch === activeGuard) return;
    const upstream = w.fetch;
    const guarded = createGenerationGuard(w, upstream, () => activeGuard === guarded);
    activeGuard = guarded;
    Object.defineProperty(guarded, FETCH_GUARD_MARK, { value: true });
    w[FETCH_STATE_KEY] = { host: w, upstream, guardedFetch: guarded };
    w.fetch = guarded;
    diagnosticLog('✓ v17 网络守卫已安装');
  }
  function createGenerationGuard(w, upstream, isActive) {
    return async function(input, init) {
      // Earlier wrappers in a chain forward without inspecting or accounting twice.
      if (!isActive() || init?.[FORWARD_MARK]) return Reflect.apply(upstream, w, [input, init]);
      const url = typeof input === 'string' || input instanceof URL ? String(input) : input?.url || '';
      if (!classifyGenerationURL(url)) return Reflect.apply(upstream, w, [input, init]);
      const permit = bypassNextRequest; bypassNextRequest = false;
      const signal = init?.signal ?? input?.signal;
      const id = ++requestSequence;
      let body = null, localTokens = null, reservation = null, normalized = null, outputPolicy = null, role = null;
      const fail = (kind, message) => {
        if (config.testMode) {
          if (kind) bumpStat(kind, true);
          setStatus('🧪 测试模式：本来会拦截，但这次仍会发送：' + message, true);
          toast('warning', '测试模式命中：' + message + '；本次仍会发送。');
          diagnosticLog(`#${id} 🧪 测试命中（未拦截）${kind || 'request'}：${message}`);
          return false;
        }
        if (kind) bumpStat(kind, false);
        offerBypass(); setStatus('⛔ ' + message, true); toast('error', message);
        diagnosticLog(`#${id} ⛔ ${message}`);
        throw new Error('[TH Tool Guard] ' + message);
      };
      try {
        if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
        const result = await readFetchBody(input, init);
        try { if (result.text != null) body = JSON.parse(result.text); } catch {}
        if (body && typeof body === 'object') {
          outputPolicy = applyOutputTokenPolicy(body, url);
          if (outputPolicy.changed) {
            bumpStat('output', config.outputTestOnly === true);
            diagnosticLog('#' + id + ' 输出上限 ' + outputPolicy.field + ': ' + outputPolicy.before + ' → ' + outputPolicy.after + (config.outputTestOnly ? '（仅提示）' : ''));
          }
        }
        if (config.enabled && !permit) {
          if ((result.error || result.text == null) && fail(null, '最终请求正文不可读') === false) { /* test mode: continue without inspecting unavailable body */ } else if (result.error || result.text == null) return;
          if (!body || typeof body !== 'object' || Array.isArray(body)) { if (fail(null, '最终请求必须是 JSON 对象') !== false) return; }
          const maxBytes = parsePositiveInteger(config.maxBodyBytes);
          const bytes = new TextEncoder().encode(outputPolicy?.changed && !config.outputTestOnly ? JSON.stringify(body) : result.text).length;
          if (maxBytes !== null && bytes > maxBytes) { if (fail('size', `正文 ${bytes} 字节，超过 ${maxBytes}`) !== false) return; }
          const tools = config.blockToolCalls !== false ? detectToolStructures(body) : [];
          if (tools.length && fail('tool', '请求包含工具结构：' + tools.slice(0, 5).join('、')) !== false) return;
          role = checkLastRole(body, '最终请求');
          if (role) {
            if (!config.autoFixLastRole || !tryFixLastRole(body) || checkLastRole(body)) { if (fail('role', role.message) !== false) return; }
            const text = JSON.stringify(body);
            if (input && typeof input.clone === 'function' && typeof input.url === 'string') {
              input = new w.Request(new w.Request(input, init), { body: text }); init = undefined;
            } else init = { ...init, body: text };
          }
          // Exact final-body keys, independent reservations: no hash collision or shared rollback.
          const finalText = role || (outputPolicy?.changed && !config.outputTestOnly) ? JSON.stringify(body) : result.text;
          const now = performance.now(), windowMs = Math.max(0, Number(config.duplicateWindowMs) || 0);
          for (const [key, entry] of duplicateReservations) if (now - entry.at >= windowMs && !entry.pending) duplicateReservations.delete(key);
          if (windowMs) {
            const old = duplicateReservations.get(finalText);
            if (old && (old.pending || now - old.at < windowMs) && fail('dup', `相同请求正在检查或在 ${windowMs}ms 内重复发送`) !== false) return;
            reservation = { key: finalText, at: now, pending: true };
            duplicateReservations.set(finalText, reservation);
          }
        }
        if (body) {
          normalized = normalizeGenerationInput(body);
          diagnosticLog(`#${id} 输入检查`, `${normalized.format}；共 ${normalized.summary.messageCount} 条，系统 ${normalized.summary.systemMessageCount}，用户 ${normalized.summary.userMessageCount}，角色 ${normalized.summary.assistantMessageCount}；${normalized.coverage}`);
          updateInputSummary(normalized);
        }
        if (body && config.tokenCheckEnabled && !permit && config.enabled) {
          if (normalized.coverage === 'unsupported' && fail('token', '无法识别完整提示词，已暂停发送，避免只计算输入框内容。可手动放行。') !== false) return;
          const limitsActive = config.filterModelTokenOptions && config.blockOutOfRangeTokenRequests && (parsePositiveInteger(config.minInputTokens) !== null || parsePositiveInteger(config.maxInputTokens) !== null);
          if (normalized.coverage === 'partial' && limitsActive && fail('token', '提示词含未完整识别的内容，无法可靠检查 Token 上下限。可手动放行。') !== false) return;
          try { localTokens = await DeepSeekLocal.count(normalized.text); }
          catch (e) { if (fail('token', 'DeepSeek 本地分词失败：' + e.message + '。可使用放行下一次。') !== false) return; }
          if (config.filterModelTokenOptions && config.blockOutOfRangeTokenRequests) {
            const min = parsePositiveInteger(config.minInputTokens), max = parsePositiveInteger(config.maxInputTokens);
            if ((min !== null && localTokens < min) || (max !== null && localTokens > max)) { if (fail('token', `DeepSeek 本地参考输入 ${localTokens} Token，不在允许范围内`) !== false) return; }
          }
        }
        if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
      } catch (e) {
        if (reservation && duplicateReservations.get(reservation.key) === reservation) duplicateReservations.delete(reservation.key);
        throw e;
      }
      const record = await UsageV16.begin({ model: body?.model || body?.model_name || '', localInputTokens: localTokens, inputSummary: normalized ? { ...normalized.summary, coverage: normalized.coverage, format: normalized.format } : null });
      if (signal?.aborted) {
        if (reservation) duplicateReservations.delete(reservation.key);
        await UsageV16.finish(record, { status: 'aborted', sent: false, finishedAt: Date.now() });
        throw new DOMException('请求已取消', 'AbortError');
      }
      if (reservation) {
        reservation.pending = false; reservation.at = performance.now();
        const held = reservation;
        setTimeout(() => {
          if (duplicateReservations.get(held.key) === held) duplicateReservations.delete(held.key);
        }, Math.max(0, Number(config.duplicateWindowMs) || 0));
      }
      if (body && outputPolicy?.changed && !config.outputTestOnly && !role) {
           const text = JSON.stringify(body);
           if (input && typeof input.clone === 'function' && typeof input.url === 'string') {
             input = new w.Request(new w.Request(input, init), { body: text }); init = undefined;
           } else init = { ...init, body: text };
         }
       const forwardInit = { ...init, [FORWARD_MARK]: true };
      // Marker is carried by init through cooperating wrappers; unknown RequestInit
      // fields are ignored by browser fetch. Inactive older v16 guards also bypass.
      diagnosticLog(`#${id} → 上游${permit ? '（单次放行）' : ''}`);
      try {
        const response = await Reflect.apply(upstream, w, [input, forwardInit]);
        UsageV16.observe(response, record, signal);
        return response;
      } catch (e) {
        if (reservation && duplicateReservations.get(reservation.key) === reservation) duplicateReservations.delete(reservation.key);
        await UsageV16.finish(record, { status: signal?.aborted || e?.name === 'AbortError' ? 'aborted' : 'failed', finishedAt: Date.now() });
        diagnosticLog(`#${id} 上游异常 ${e?.name || 'Error'}`);
        throw e;
      }
    };

  }

  const realmAdapters = new Map();
