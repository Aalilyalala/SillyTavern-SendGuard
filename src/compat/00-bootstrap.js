(() => {
  'use strict';
  const DEEPSEEK_WORKER_SOURCE = __STSG_TOKENIZER_SOURCE__;

  // v16: local DeepSeek-V3 tokenizer; local counts are references, not billing.
  // Official tokenizer revision: e815299b0bcbac849fa540c768ef21845365c9eb
  // @huggingface/tokenizers 0.2.0 (Apache-2.0); see accompanying notices.
  const VERSION = 'v19.1';
  const FETCH_STATE_KEY = '__TH_TOOL_GUARD_FETCH_STATE_V16__';
  const FETCH_GUARD_MARK = '__TH_TOOL_GUARD_FETCH_MARK_V16__';
  const CONFIG_KEY = 'TH_TOOL_GUARD_V13'; // 与旧版本共用同一存储键，保证配置无缝延续。

  const DEFAULTS = {
    enabled: true,
    // API 界面辅助：自动隐藏测试按钮。
    hideApiTestButton: true,

    // 模型下拉子选项输入令牌范围过滤。空值表示不设该边界。
    filterModelTokenOptions: true,
    minInputTokens: '',
    maxInputTokens: '',

    // 超出输入令牌范围时：不隐藏选项，而是在实际发送请求时直接拦截。
    blockOutOfRangeTokenRequests: true,
    tokenCheckEnabled: true,

    lastRoleCheck: false,
    lastRolePolicy: 'user_or_system', // user_or_system | user_only

    // v15 新增配置
    duplicateWindowMs: 500,     // 防重复窗口毫秒数；0 = 关闭
    blockToolCalls: true,
    ignoreEmptyToolsArray: false, // 拦截所有工具调用（部分反代需要）
    maxBodyBytes: '',           // 正文字节上限；空 = 不限制
    autoFixLastRole: false,
    // v19：把请求中的输出上限统一为用户指定值。
    outputTokenEnabled: false,
    outputTokens: 4096,
    outputField: 'auto',
    outputAddMissing: true,
    outputTestOnly: false,     // 末尾 role 不符时自动移除后放行（默认关）
    appearanceMode: 'auto', accentColor: '#7188ff',
    themeFollowSystem: true,    // 跟随系统亮暗主题
  };

  const TOOL_KEYS = new Set([
    'tools',
    'tool_choice',
    'tool_choice_type',
    'function_call',
    'functions',
    'parallel_tool_calls',
    'tool_calls',
    'tool_call_id',
    'recipient',
  ]);

  const MESSAGE_KEYS = new Set(['messages', 'chat']);

  // 设置/连接类抽屉的常见容器，用于把 DOM 扫描范围限定在小范围内，
  // 完全避开体积随对话增长的聊天记录区域。找不到时兜底为 document.body。
  const SCOPE_SELECTORS = [
    '#right-nav-panel',
    '#rm_api_block',
    '#api_connections',
    '#api_connection',
    '#api_connection_settings',
    '#extensions_settings2',
    '#extensions_settings',
  ];

  const MAINTENANCE_INTERVAL_MS = 5000;

  try { getHostWindow().__TH_GUARD_V18_DISPOSE__?.(); getHostWindow().__TH_GUARD_V17_DISPOSE__?.(); getHostWindow().__TH_GUARD_V16_DISPOSE__?.(); } catch {}
  let clickController = null, themeHandler = null;
  let config = loadConfig();
  let hostWindow = null;
  let hostDocument = null;
  let originalFetch = null;
  let settingsListener = null;
  let promptListener = null;
  let toolPerformedListener = null;
  let uiRoot = null;
  let statusNode = null;
  let installed = false;
  let maintenanceTimer = null;

  // ==================== 网络诊断 ====================
  // 只记录请求生命周期元数据，不记录 prompt、API Key 或完整请求体。
