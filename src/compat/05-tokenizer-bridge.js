  const DeepSeekLocal = (() => {
    let worker, readyPromise, serial = 0;
    const pending = new Map();
    function reset(error) {
      worker?.terminate(); worker = null; readyPromise = null;
      for (const job of pending.values()) { clearTimeout(job.timer); job.reject(error); }
      pending.clear();
    }
    function init() {
      if (readyPromise) return readyPromise;
      readyPromise = new Promise((resolve, reject) => {
        let url;
        const timer = setTimeout(() => { const e = new Error('DeepSeek 分词器加载超时'); reject(e); reset(e); }, 60000);
        try {
          url = URL.createObjectURL(new Blob([DEEPSEEK_WORKER_SOURCE], { type: 'text/javascript' }));
          worker = new Worker(url);
          worker.onmessage = ({ data }) => {
            if (data.ready) { clearTimeout(timer); URL.revokeObjectURL(url); resolve(); return; }
            const job = pending.get(data.id); if (!job) return;
            pending.delete(data.id); clearTimeout(job.timer);
            if (data.error) job.reject(new Error(data.error)); else job.resolve(data.count);
          };
          worker.onerror = e => {
            clearTimeout(timer); URL.revokeObjectURL(url);
            const error = new Error(e.message || 'DeepSeek Worker 被浏览器阻止');
            reject(error); reset(error);
          };
        } catch (e) { clearTimeout(timer); if (url) URL.revokeObjectURL(url); reject(e); queueMicrotask(() => reset(e)); }
      });
      return readyPromise;
    }
    async function count(text) {
      await init(); const id = ++serial;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reset(new Error('DeepSeek 分词超时，请缩短请求或重试')), 120000);
        pending.set(id, { resolve, reject, timer });
        worker.postMessage({ id, text });
      });
    }
    return { count, dispose: () => reset(new Error('插件已卸载')) };
  })();

  function serializeReferenceInput(root) {
    // Intentionally NOT a DeepSeek chat template: Gemini/Claude proxy requests have
    // different templates. Count visible message roles/text as a labelled reference.
    const parts = [];
    const messages = getMessageArrays(root);
    if (messages.length) for (const { value } of messages) collectTokenText(value, parts);
    else collectTokenText(root, parts);
    if (messages.length && root.system) collectTokenText(root.system, parts);
    return parts.join('\n');
  }

/* V16 request accounting. Insert inside the host IIFE; no response bodies or secrets are stored. */
