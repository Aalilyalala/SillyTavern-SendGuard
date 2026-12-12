  function normalizeGenerationInput(root) {
    const messages = [], warnings = [], seen = new WeakSet();
    let format = 'unknown';
    function blocks(value, path) {
      if (typeof value === 'string') return [value];
      if (value == null) return [];
      if (Array.isArray(value)) return value.flatMap((v,i) => blocks(v, `${path}[${i}]`));
      if (typeof value !== 'object') return [];
      if (value.image_url || value.inlineData || value.fileData || /image|audio|video/.test(value.type || '')) { warnings.push('存在图片、音频等内容，仅计算文字'); return []; }
      if (typeof value.text === 'string') return [value.text];
      if (typeof value.thinking === 'string') return [value.thinking];
      if (typeof value.refusal === 'string') return [value.refusal];
      for (const key of ['content','parts','input_text']) if (key in value) return blocks(value[key], path+'.'+key);
      if (value.functionCall || value.functionResponse || value.type === 'tool_use') return [JSON.stringify(value)];
      warnings.push('未识别的消息内容块：'+path); return [];
    }
    function add(value, role, path) {
      messages.push({ role: role || 'unknown', textBlocks: blocks(value, path), sourcePath: path });
    }
    function walk(node, path, depth=0) {
      if (!node || typeof node !== 'object' || seen.has(node) || depth>12) return;
      seen.add(node);
      if (Array.isArray(node)) return;
      let found = false;
      for (const key of ['messages','chat','contents','input']) {
        const list=node[key]; if (!Array.isArray(list) || (key==='input' && !list.some(x=>x?.role))) continue;
        found=true; format=key==='contents'?'gemini':key==='input'?'responses':'chat';
        list.forEach((m,i)=> {
          if (typeof m==='string') add(m,'unknown',`${path}.${key}[${i}]`);
          else if (m) {
            add(m.content ?? m.parts ?? m.text ?? m, m.role==='model'?'assistant':m.role, `${path}.${key}[${i}]`);
            for (const extra of ['tool_calls','function_call']) if (m[extra] != null) messages[messages.length-1].textBlocks.push(JSON.stringify(m[extra]));
          }
        });
        break; // Aliases on the same object must not double-count.
      }
      for (const key of ['system','systemInstruction','system_instruction','instructions']) {
        if (node[key] != null) { add(node[key], 'system',path+'.'+key); found=true; }
      }
      if (!found && typeof node.prompt==='string') { add(node.prompt,'prompt',path+'.prompt'); format='text'; found=true; }
      // Descend only recognized request envelopes, not unrelated generation settings.
      if (!found) for (const key of ['body','request','payload','data','generate_data','generationData']) {
        let child=node[key];
        if (typeof child==='string') { try { child=JSON.parse(child); } catch {} }
        walk(child,path+'.'+key,depth+1);
      }
    }
    walk(root,'request');
    if (!messages.length) warnings.push('没有识别到完整消息，不能只用输入框文字代替');
    const summary={ messageCount:messages.length, systemMessageCount:0, userMessageCount:0, assistantMessageCount:0 };
    for(const m of messages) { const key=m.role==='system'||m.role==='developer'?'systemMessageCount':m.role==='user'?'userMessageCount':m.role==='assistant'?'assistantMessageCount':null; if(key) summary[key]++; }
    const toolDefinitions=[];
    const toolSeen=new WeakSet();
    function definitions(node,depth=0){
      if(!node || typeof node!=='object' || toolSeen.has(node) || depth>12)return;
      toolSeen.add(node);
      for(const key of ['tools','functions']) if(node[key]!=null)toolDefinitions.push(JSON.stringify(node[key]));
      for(const key of ['body','request','payload','data','generate_data','generationData']){
        let child=node[key];if(typeof child==='string'){try{child=JSON.parse(child)}catch{}}
        definitions(child,depth+1);
      }
    }
    definitions(root);
    const text=[...messages.map(m=>[m.role,...m.textBlocks].join('\n')),...toolDefinitions].join('\n');
    return { format, messages, warnings:[...new Set(warnings)], coverage:!messages.length?'unsupported':warnings.length?'partial':'complete', text, summary };
  }
  function detectToolStructures(root) {
    const found=[], seen=new WeakSet();
    const keys=new Set(['tools','tool_choice','tool_choice_type','functions','function_call','parallel_tool_calls','tool_calls','tool_call_id','functionDeclarations','function_declarations','functionCall','functionResponse','function_call','function_response','toolConfig','tool_config']);
    function walk(v,path,depth=0) {
      if (!v || typeof v!=='object' || seen.has(v) || depth>40) return;
      seen.add(v);
      if (['tool','function'].includes(v.role) || ['tool_use','tool_result','server_tool_use'].includes(v.type)) found.push(path);
      for(const [k,x] of Object.entries(v)) {
        if(keys.has(k)) found.push(path+'.'+k);
        // Don't parse ordinary text as JSON or match words in user prompts.
        if(x && typeof x==='object') walk(x,path+'.'+k,depth+1);
      }
    }
    walk(root,'request'); return [...new Set(found)];
  }
  function classifyGenerationURL(url) {
    try {
      const path=new URL(String(url),getHostWindow().location?.href).pathname;
      return /^\/api\/backends\/(chat-completions|text-completions)\/generate\/?$/.test(path) ||
        /\/(?:v\d+(?:beta)?\/)?(?:chat\/completions|messages|responses|completions)\/?$/.test(path) ||
        /\/models\/[^/]+:(?:streamGenerateContent|generateContent)$/.test(path);
    } catch { return false; }
  }

  // The worker source is embedded at build time; no CDN or runtime downloads.
