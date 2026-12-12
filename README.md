# SillyTavern SendGuard

SillyTavern 的发送检查、用量统计与输出 Token 管理插件。项目代号：`SillyTavern-SendGuard`。

v19 在保留原 v18 主要能力的基础上增加：

- 固定输出 Token 上限：处理 OpenAI 兼容接口的 `max_tokens`、`max_completion_tokens`，以及 Gemini 的 `generationConfig.maxOutputTokens`。
- 输出 Token 测试模式：只记录和提示差异，不改写真实请求。
- 输出上限改写统计。
- 测试模式下区分“本来会拦截”和“真正拦截”。
- 液态毛细玻璃风格设置面板：柔和渐变、半透明卡片、圆润控件、移动端适配、减少透明度/减少动画兼容。
- 继续保留原版的请求检查、XHR/fetch 接管、DeepSeek 本地参考 Token、IndexedDB 用量统计、SSE 用量读取和诊断日志。

## 使用

直接导入 [dist/sillytavern-send-guard-v19.json](dist/sillytavern-send-guard-v19.json)。新功能默认关闭，升级后先打开“测试模式”，确认日志和请求参数符合预期，再关闭测试模式并开启实际输出上限。

固定输出 Token 的规则：

1. 请求已有 `max_completion_tokens` 时，自动模式优先修改它，并删除冲突的 `max_tokens`。
2. 否则修改 `max_tokens`。
3. Gemini 请求修改 `generationConfig.maxOutputTokens`。
4. 请求缺少字段时，只有打开“缺少字段时自动补充”才会补上。
5. “只提示，不实际修改请求”打开时，插件会显示差异但不会改变发出的正文。
6. 总开关“发送前检查”关闭时，原有拦截规则不拦截；固定输出设置仍按自己的开关工作。

输出 Token 是请求参数上限，不等于服务器最终实际生成的 Token。实际用量优先以接口返回和中转站账单为准。

## 开发

```bash
npm run build
npm run check-lines
npm test
```

`src/compat/` 是按功能边界切开的兼容源码片段，构建时按文件名顺序拼回一个 IIFE。每个源码/config 文件不超过 300 行；`assets/deepseek-worker/part-*.jsfrag` 是按大小切开的独立第三方压缩资源，不参与业务代码阅读和修改。

构建结果只有一个用户导入文件：

```text
dist/sillytavern-send-guard-v19.json
```

正常开发只需要修改 `src/compat/` 后执行 `npm run build`。公开仓库不包含个人聊天、头像或 API 配置。

## 安全与隐私

插件不主动上传聊天正文、密钥或用量记录。用量记录在当前 SillyTavern 地址的浏览器 IndexedDB 中，配置和分类统计在 localStorage 中。公开仓库前请检查诊断导出、个人头像、API 地址和密钥，不要提交个人备份。

发布前请确认 `assets/deepseek-worker/` 内分词器片段的上游许可证和归属信息。项目自己的代码使用 MIT License；第三方分词器不因本项目许可证而改变许可证。
