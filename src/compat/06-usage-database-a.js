const UsageV16 = (() => {
  'use strict';
  const DB_NAME = 'tavern-usage-v16';
  const STORE = 'requests';
  const LIMIT = 2 * 1024 * 1024;
  const DAY = 86400000;
  let opening = null;
  let warned = false;
  const queues = new Map();
  const live = new Set();
  const count = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const host = () => typeof getHostWindow === 'function' ? getHostWindow() : window;
  const doc = () => typeof getHostDocument === 'function' ? getHostDocument() : document;
  function warn(error) {
    if (warned) return;
    warned = true;
    const message = '用量统计存储不可用，记录可能未保存；API 请求不受影响。';
    try { if (typeof toast === 'function') toast('warning', message); else host().alert(message); } catch (_) { /* UI may be gone. */ }
    try { console.warn('[UsageV16]', message, error); } catch (_) { /* no console */ }
  }
  function database() {
    if (opening) return opening;
    const attempt = new Promise((resolve, reject) => {
      let request;
      try { request = host().indexedDB.open(DB_NAME, 1); } catch (error) { reject(error); return; }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('startedAt', 'startedAt');
        }
      };
      let abandoned = false;
      request.onblocked = () => { abandoned = true; reject(new Error('IndexedDB upgrade blocked')); };
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onsuccess = () => {
        const db = request.result;
        if (abandoned) { db.close(); return; }
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
    });
    opening = attempt.catch(error => { opening = null; warn(error); throw error; });
    return opening;
  }
  async function transaction(mode, action) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      try {
        const request = action(tx.objectStore(STORE));
        if (request) request.onsuccess = () => { result = request.result; };
      } catch (error) { try { tx.abort(); } catch (_) {} reject(error); }
    });
  }
  function save(record) {
    if (!record || !record.id) return Promise.resolve();
    const snapshot = { ...record };
    const previous = queues.get(record.id) || Promise.resolve();
    const next = previous.then(() => transaction('readwrite', store => store.put(snapshot)))
      .catch(warn);
    queues.set(record.id, next);
    return next.then(() => { if (queues.get(record.id) === next) queues.delete(record.id); });
  }
  async function begin({ model, localInputTokens, inputSummary = null } = {}) {
    const now = Date.now();
    let id;
    try { id = host().crypto.randomUUID(); } catch (_) { id = `${now}-${Math.random().toString(36).slice(2)}`; }
    const record = {
      id, model: typeof model === 'string' ? model.slice(0, 256) : '',
      startedAt: now, updatedAt: now, finishedAt: null, status: 'pending',
      inputTokens: null, outputTokens: null, localInputTokens: count(localInputTokens),
      cacheReadInputTokens: null, cacheCreationInputTokens: null,
      schemaVersion: 2, inputSummary, sent: true, httpStatus: null, error: null
    };
    live.add(record);
    await save(record);
    return record;
  }
  async function finish(record, patch = {}) {
    if (!record) return;
    // Deliberate allowlist: never serialize arbitrary API objects or error messages.
    for (const key of ['inputTokens', 'outputTokens', 'localInputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens']) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) record[key] = count(patch[key]);
    }
    if (typeof patch.sent === 'boolean') record.sent = patch.sent;
    if (['pending', 'success', 'failed', 'aborted'].includes(patch.status)) record.status = patch.status;
    if (Number.isInteger(patch.httpStatus) && patch.httpStatus >= 0 && patch.httpStatus <= 599) record.httpStatus = patch.httpStatus;
    if (['http', 'stream', 'abort', 'buffer-limit', 'clone', 'json', null].includes(patch.error)) record.error = patch.error;
    record.updatedAt = Date.now();
    if (record.status !== 'pending') { record.finishedAt = record.updatedAt; live.delete(record); }
    await save(record);
  }
  function usageCollector(record) {
    const found = {};
    const claude = {};
    const assign = (key, value) => { const n = count(value); if (n !== null) found[key] = n; };
    function ingestUsage(usage, family) {
      if (!usage || typeof usage !== 'object') return;
      if (family === 'claude') {
        for (const key of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) {
          if (count(usage[key]) !== null) claude[key] = usage[key];
        }
        if (count(claude.input_tokens) !== null) {
          found.inputTokens = claude.input_tokens + (claude.cache_read_input_tokens || 0) + (claude.cache_creation_input_tokens || 0);
        }
        assign('outputTokens', claude.output_tokens);
        assign('cacheReadInputTokens', claude.cache_read_input_tokens);
        assign('cacheCreationInputTokens', claude.cache_creation_input_tokens);
      } else if (family === 'gemini') {
        assign('inputTokens', usage.promptTokenCount);
        if (count(usage.candidatesTokenCount) !== null) {
          found.outputTokens = usage.candidatesTokenCount + (count(usage.thoughtsTokenCount) || 0);
        }
        assign('cacheReadInputTokens', usage.cachedContentTokenCount);
      } else {
        assign('inputTokens', usage.prompt_tokens);
        assign('inputTokens', usage.input_tokens);
        assign('outputTokens', usage.completion_tokens);
        assign('outputTokens', usage.output_tokens);
        assign('cacheReadInputTokens', usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? usage.input_tokens_details?.cached_tokens);
      }
    }
    function ingest(value, eventType = '') {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value)) { value.forEach(item => ingest(item, eventType)); return; }
      const type = value.type || eventType;
      const isClaude = type === 'message_start' || type === 'message_delta' || value.type === 'message' ||
        value.usage?.cache_read_input_tokens !== undefined || value.usage?.cache_creation_input_tokens !== undefined ||
        value.stop_reason !== undefined;
      ingestUsage(value.message?.usage, 'claude');
      ingestUsage(value.usage, isClaude ? 'claude' : 'openai');
      ingestUsage(value.response?.usage, 'openai');
      ingestUsage(value.usageMetadata || value.usage_metadata, 'gemini');
      if (value.data) ingest(value.data, eventType);
      ingestUsage(value.meta?.usage, 'openai');
    }
    return { ingest, patch: () => ({ ...found }), persist: () => finish(record, found) };
  }
  async function observe(response, record, signal) {
    let reader;
    let onAbort;
    let aborted = false;
    let failure = null;
    const usage = usageCollector(record);
    const httpFailed = !response || response.ok === false || response.status >= 400;
    try {
      if (!record) return;
      // Clone synchronously before the first await: the host can start consuming immediately.
      let copy;
      try { copy = response.clone(); } catch (error) { failure = 'clone'; throw error; }
      await finish(record, { httpStatus: response?.status });
      if (signal?.aborted) { aborted = true; throw new Error('abort'); }
      if (!copy.body) {
        await finish(record, { status: httpFailed ? 'failed' : 'success', error: httpFailed ? 'http' : null });
        return;
      }
      reader = copy.body.getReader();
      onAbort = () => {
        aborted = true;
        // Do not await cancel(): a tee branch cancellation can wait for the original consumer.
        try { Promise.resolve(reader.cancel()).catch(() => {}); } catch (_) {}
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();
      const sse = /text\/event-stream/i.test(copy.headers.get('content-type') || '');
      let buffer = '';
      let trailingCR = false;
      function tooLarge(text) {
        if (text.length > LIMIT || encoder.encode(text).byteLength > LIMIT) {
          failure = 'buffer-limit';
          try { Promise.resolve(reader.cancel()).catch(() => {}); } catch (_) {}
          throw new Error('buffer-limit');
        }
      }
      function event(block) {
        tooLarge(block);
        const lines = block.split('\n');
        const data = [];
        let type = '';
        for (const line of lines) {
          if (line.startsWith(':')) continue;
          const colon = line.indexOf(':');
          const field = colon < 0 ? line : line.slice(0, colon);
          let value = colon < 0 ? '' : line.slice(colon + 1);
          if (value.startsWith(' ')) value = value.slice(1);
          if (field === 'data') data.push(value);
          if (field === 'event') type = value;
        }
        const text = data.join('\n');
        if (!text || text.trim() === '[DONE]') return;
        try { usage.ingest(JSON.parse(text), type); } catch (_) { /* non-JSON SSE events are permitted */ }
      }
      function consume(text, eof = false) {
        if (!sse) { buffer += text; tooLarge(buffer); return; }
        if (trailingCR) { text = '\r' + text; trailingCR = false; }
        if (!eof && text.endsWith('\r')) { trailingCR = true; text = text.slice(0, -1); }
        buffer += text.replace(/\r\n|\r/g, '\n');
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          event(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
        }
        tooLarge(buffer);
      }
      while (true) {
        const { value, done } = await reader.read();
        if (aborted) throw new Error('abort');
        if (done) break;
        consume(decoder.decode(value, { stream: true }));
      }
      consume(decoder.decode(), true);
      // SSE dispatch requires a blank line; an incomplete final event is intentionally ignored.
      if (!sse && buffer.trim()) {
        try { usage.ingest(JSON.parse(buffer)); } catch (error) { failure = 'json'; throw error; }
      }
      await finish(record, { ...usage.patch(), status: httpFailed ? 'failed' : 'success', error: httpFailed ? 'http' : null });
    } catch (_) {
      try {
        await finish(record, {
          ...usage.patch(), status: httpFailed ? 'failed' : aborted ? 'aborted' : 'failed',
          error: httpFailed ? 'http' : aborted ? 'abort' : failure || 'stream'
        });
      } catch (error) { warn(error); }
    } finally {
      try { if (onAbort) signal?.removeEventListener('abort', onAbort); } catch (_) {}
      try { reader?.releaseLock(); } catch (_) {}
    }
  }
