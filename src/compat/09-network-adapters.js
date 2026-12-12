  function installRealmAdapters() {
    const host=getHostWindow();
    const candidates=[host];
    for(const frame of host.document.querySelectorAll('iframe')) {
      try { if(frame.contentWindow?.document && frame.contentWindow!==window) candidates.push(frame.contentWindow); } catch {}
    }
    if(window!==host) candidates.push(window);
    for(const realm of candidates) {
      if(realm===host || typeof realm.fetch!=='function') continue;
      const old=realmAdapters.get(realm);
      if(old?.guard===realm.fetch) continue;
      const upstream=realm.fetch;
      const guard=createGenerationGuard(realm,upstream,()=>realmAdapters.get(realm)?.guard===guard);
      realmAdapters.set(realm,{guard,upstream}); realm.fetch=guard;
    }
  }
  function disposeRealmAdapters() {
    for(const [realm,state] of realmAdapters) { try { if(realm.fetch===state.guard) realm.fetch=state.upstream; } catch {} }
    realmAdapters.clear();
  }
  let latestInputSummary=null;
  function updateInputSummary(input) {
    latestInputSummary=input;
    const node=getHostDocument().querySelector('[data-input-summary]'); if(!node)return;
    const s=input.summary;
    node.textContent=`最近一次读取：${s.messageCount} 条消息（系统 ${s.systemMessageCount} · 用户 ${s.userMessageCount} · 角色 ${s.assistantMessageCount}）。`+
      (input.coverage==='complete'?'已识别文字内容；请与提示词查看器核对消息条数。':`读取不完整：${input.warnings.join('；')}`);
  }
  function mountInputSummary(root) {
    const node=getHostDocument().createElement('div');node.className='thtg-status';node.dataset.inputSummary='1';
    node.textContent='尚未读取生成请求。发送后会在这里显示读取到的消息条数，帮助排查预设是否漏算。';
    root.querySelector('.inline-drawer-content').prepend(node);
    if(latestInputSummary)updateInputSummary(latestInputSummary);
  }

  const xhrAdapters = new Map();
  function installXHRAdapters() {
    for(const realm of [getHostWindow(), ...realmAdapters.keys()]) {
      const proto=realm.XMLHttpRequest?.prototype;
      if(!proto || xhrAdapters.has(proto)) continue;
      const open=proto.open, send=proto.send, abort=proto.abort, states=new WeakMap();
      function wrappedOpen(method,url,async=true,...rest) {
        const old=states.get(this);old?.controller?.abort();
        states.set(this,{method,url:String(url),async:async!==false});
        return Reflect.apply(open,this,[method,url,async,...rest]);
      }
      function wrappedAbort() { states.get(this)?.controller?.abort();return Reflect.apply(abort,this,[]); }
      function wrappedSend(body) {
        const xhr=this, state=states.get(xhr);
        if(!state || !state.async || !classifyGenerationURL(state.url)) {
          if(state && !state.async && classifyGenerationURL(state.url) && config.enabled) throw new Error('本插件不支持同步生成请求；请改用异步请求。');
          return Reflect.apply(send,xhr,[body]);
        }
        if(state.pending) throw new realm.DOMException('请求已发送','InvalidStateError');
        state.pending=true;state.controller=new realm.AbortController();
        const upstream=async(_input,init)=>new Promise((resolve,reject)=>{
          let settled=false;
          const cleanup=()=>{xhr.removeEventListener('loadend',onEnd);state.controller.signal.removeEventListener('abort',onAbort);};
          const onAbort=()=>{ if(settled)return;settled=true;cleanup();reject(new DOMException('取消发送','AbortError')); };
          const onEnd=()=>{
            if(settled)return;settled=true;cleanup();
            if(!xhr.status){reject(new Error('XHR network error'));return;}
            try{
              const headers=new Headers();for(const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)){const i=line.indexOf(':');if(i>0)headers.append(line.slice(0,i),line.slice(i+1).trim());}
              let data=xhr.responseType==='json'?JSON.stringify(xhr.response):xhr.responseType===''||xhr.responseType==='text'?xhr.responseText:xhr.response;
              resolve(new Response([204,205,304].includes(xhr.status)?null:data,{status:xhr.status,headers}));
            }catch(e){reject(e);}
          };
          xhr.addEventListener('loadend',onEnd);state.controller.signal.addEventListener('abort',onAbort,{once:true});
          try{Reflect.apply(send,xhr,[init.body]);}catch(e){settled=true;cleanup();reject(e);}
        });
        const guard=createGenerationGuard(realm,upstream,()=>xhrAdapters.has(proto));
        guard(state.url,{method:state.method,body,signal:state.controller.signal}).catch(error=>{
          diagnosticLog('XHR 生成请求未完成',error?.name || 'Error');
          // Native XHR events occur normally after send. For a preflight rejection,
          // dispatch error/loadend so callers do not wait indefinitely.
          if(xhr.readyState===1){xhr.dispatchEvent(new realm.ProgressEvent(state.controller.signal.aborted?'abort':'error'));xhr.dispatchEvent(new realm.ProgressEvent('loadend'));}
        });
      }
      proto.open=wrappedOpen;proto.send=wrappedSend;proto.abort=wrappedAbort;
      xhrAdapters.set(proto,{open,send,abort,wrappedOpen,wrappedSend,wrappedAbort});
    }
  }
  function disposeXHRAdapters(){for(const [p,s] of xhrAdapters){if(p.open===s.wrappedOpen)p.open=s.open;if(p.send===s.wrappedSend)p.send=s.send;if(p.abort===s.wrappedAbort)p.abort=s.abort;}xhrAdapters.clear();}

  function handleSettingsReady(generateData) {
    if (!config.enabled || !generateData || typeof generateData !== 'object') return;
    // 设置层不做任何自动修复、删除或预拦截提示；最终 fetch 是唯一裁决点。
    setStatus('✓ 等待最终请求检查');
  }

  function handlePromptReady(eventData) {
    if (!config.enabled || !eventData || eventData.dryRun) return;
    // prompt 阶段不篡改内容；最终 fetch 统一检查并决定是否发送。
  }

  function installEventHooks() {
    if (settingsListener) return;

    settingsListener = handleSettingsReady;
    eventMakeLast(tavern_events.CHAT_COMPLETION_SETTINGS_READY, settingsListener);

    promptListener = handlePromptReady;
    eventMakeLast(tavern_events.CHAT_COMPLETION_PROMPT_READY, promptListener);

    try {
      toolPerformedListener = calls => {
        if (Array.isArray(calls) && calls.length) {
          toast('error', `警告：已经进入工具执行阶段，共 ${calls.length} 个调用。`);
          setStatus(`已执行 ${calls.length} 个工具调用`, true);
        }
      };

      eventOn(tavern_events.TOOL_CALLS_PERFORMED, toolPerformedListener);
    } catch {
      // 某些版本/兼容层没有这个事件时，不影响主防火墙。
    }
  }

  // ------------------------------------------------------------------
  // 以下为 UI 维护部分：v14 重写核心。
  // 不再用 MutationObserver 监听整页/聊天区，改为固定周期的轻量扫描，
  // 且扫描范围限定在设置抽屉等小容器内，与聊天记录长度、流式速率解耦。
  // ------------------------------------------------------------------

  function normalizeUiText(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  const TEST_BUTTON_SELECTOR = '#test_api_button, #test_message_button, #test_message, [data-action="test-message"], [data-action="test_message"]';
  function isTestMessageLabel(el) {
    if (!el || el.nodeType !== 1 || el.closest('#th-tool-guard-settings, #chat, .mes')) return false;
    if (el.matches(TEST_BUTTON_SELECTOR)) return true;
    const values=[el.textContent, el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-i18n'), el.getAttribute('value')].map(normalizeUiText);
    return values.some(text => /^(test\s*message|send\s*test\s*message|发送测试消息|测试消息|发送测试信息|测试信息)$/.test(text) || /^(?:\[[^\]]+\])?test message$/.test(text));
  }

  function isApiConnectionsElement(el) {
    if (!el || !(el instanceof (getHostWindow().Element))) return false;
    const root = el.closest('#api_connection, #api_connection_settings, .api_connection, .api_connection_settings, [id*="api_connection" i]');
    if (root) return true;

    // 用 textContent 代替 innerText：语义上同样能匹配到关键词，
    // 但不会触发浏览器强制回流（innerText 需要先计算渲染布局）。
    let node = el.parentElement;
    for (let i = 0; node && i < 12; i++, node = node.parentElement) {
      const text = normalizeUiText(node.textContent).slice(0, 1800);
      if ((text.includes('api connections') || text.includes('api connection') ||
           text.includes('chat completion source') || text.includes('chat completion') ||
           text.includes('提示词后处理') || text.includes('prompt post-processing')) &&
          (text.includes('api key') || text.includes('model') || text.includes('endpoint') ||
           text.includes('提示词后处理') || text.includes('prompt post-processing'))) {
        return true;
      }
    }
    return false;
  }

  function getClickableAncestor(el) {
    if (!(el instanceof (getHostWindow().Element))) return null;
    const selector = 'button, input[type="button"], input[type="submit"], a, [role="button"], .menu_button, [onclick]';
    if (el.matches(selector)) return el;
    return el.closest(selector);
  }

  function isApiTestButton(el) {
    if (!(el instanceof (getHostWindow().Element)) || !isTestMessageLabel(el)) return false;

    const clickable = getClickableAncestor(el);
    const target = clickable || el;
    const context = isApiConnectionsElement(target) || isApiConnectionsElement(el);

    // 当前版本的按钮位于“提示词后处理”附近；只要能确认它是 Test Message，
    // 就不再依赖旧版 API 容器 ID。对于非按钮文本节点，向上寻找真正的可点击祖先。
    return context || !!clickable;
  }

  const hiddenButtons = new Map();
  function hideApiTestTarget(target) {
    if (!(target instanceof (getHostWindow().Element))) return false;
    try {
      if (!hiddenButtons.has(target)) hiddenButtons.set(target, {
        hidden: target.hidden, aria: target.getAttribute('aria-hidden'),
        styles: ['display','visibility','pointer-events'].map(name => [name, target.style.getPropertyValue(name), target.style.getPropertyPriority(name)])
      });
      target.dataset.thToolGuardHiddenTestMessage = '1';
      target.setAttribute('aria-hidden', 'true');
      target.hidden = true;
      target.style.setProperty('display', 'none', 'important');
      target.style.setProperty('visibility', 'hidden', 'important');
      target.style.setProperty('pointer-events', 'none', 'important');
      return true;
    } catch {
      return false;
    }
  }

  // 找一个体积小、大概率包含设置/连接面板的容器作为扫描范围，
  // 从根本上避开体积随聊天记录无限增长的消息列表区域。
  function getScanRoots(d) {
    const roots=[];
    for(const selector of SCOPE_SELECTORS){for(const node of d.querySelectorAll(selector)){if(!roots.some(root=>root.contains(node)))roots.push(node);}}
    return roots;
  }
  function removeApiTestButtons() {
    if (!config.hideApiTestButton) {
      for (const [node,saved] of hiddenButtons) {
        for(const [name,value,priority] of saved.styles){if(value)node.style.setProperty(name,value,priority);else node.style.removeProperty(name);}
        if(saved.aria===null)node.removeAttribute('aria-hidden');else node.setAttribute('aria-hidden',saved.aria);
        node.hidden=saved.hidden;delete node.dataset.thToolGuardHiddenTestMessage;
      }
      hiddenButtons.clear();return 0;
    }
    const d=getHostDocument();if(!d?.body)return 0;
    for(const node of hiddenButtons.keys())if(!node.isConnected)hiddenButtons.delete(node);
    const candidates=new Set(d.querySelectorAll(TEST_BUTTON_SELECTOR));
    for(const root of getScanRoots(d))for(const el of root.querySelectorAll('button,input[type=button],input[type=submit],a,[role=button],.menu_button,[onclick],[data-i18n]'))candidates.add(el);
    let count=0;
    for(const el of candidates){
      if(!isTestMessageLabel(el))continue;
      const target=getClickableAncestor(el)||el;
      if(hideApiTestTarget(target))count++;
    }
    return count;
  }

  function installApiTestButtonClickGuard() {
    const d = getHostDocument();
    if (!d || d.__TH_TOOL_GUARD_TEST_CLICK_GUARD__) return;
    d.__TH_TOOL_GUARD_TEST_CLICK_GUARD__ = true;

    // 这是真正的功能性防线：哪怕按钮还没被扫描隐藏，点击也会被拦截。
    // 这是一个恒定开销的委托监听器，与页面大小无关。
    clickController = new (getHostWindow().AbortController)();
    d.addEventListener('click', (event) => {
      if (!config.hideApiTestButton) return;
      try {
        const target = event.target instanceof (getHostWindow().Element) ? event.target : null;
        if (!target) return;
        const clickable = getClickableAncestor(target);
        if (!clickable) return;
        if (!isApiTestButton(clickable) && !isTestMessageLabel(clickable)) return;

        event.preventDefault();
        // 不使用 stopImmediatePropagation：星数据库也在 document capture 阶段监听点击。
        // 我们只取消默认动作，避免把数据库的保存/同步监听一起掐死。
        event.stopPropagation();
        hideApiTestTarget(clickable);
      } catch (error) {
        console.warn('[TH Tool Guard] test button click guard:', error);
      }
    }, { capture: true, signal: clickController.signal });
  }
