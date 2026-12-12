  function scanTools(root) {
    const found = [];
    const seen = new WeakSet();

    function walk(value, path) {
      if (!value || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);

      if (Array.isArray(value)) {
        value.forEach((item, i) => walk(item, `${path}[${i}]`));
        return;
      }

      for (const key of Object.keys(value)) {
        const next = `${path}.${key}`;

        if (TOOL_KEYS.has(key)) {
          // v15：可选拦截所有工具调用 / functions:[]（部分反代要求携带空数组）。
          if (
            config.ignoreEmptyToolsArray &&
            (key === 'tools' || key === 'functions') &&
            Array.isArray(value[key]) && value[key].length === 0
          ) continue;
          found.push(next);
          continue;
        }

        if (key === 'content' || key === 'prompt' || key === 'user_input') {
          continue;
        }

        if (MESSAGE_KEYS.has(key) && Array.isArray(value[key])) {
          value[key].forEach((message, i) => {
            if (!message || typeof message !== 'object') return;

            if (message.role === 'tool') {
              found.push(`${next}[${i}].role=tool`);
            }
            if ('tool_calls' in message) {
              found.push(`${next}[${i}].tool_calls`);
            }
            if ('tool_call_id' in message) {
              found.push(`${next}[${i}].tool_call_id`);
            }
          });
          continue;
        }

        if (value[key] && typeof value[key] === 'object') {
          walk(value[key], next);
        }
      }
    }

    walk(root, 'request');
    return [...new Set(found)];
  }
