# SillyTavern SendGuard

SillyTavern 发送检查插件：拦截危险请求、限制输入 Token、固定输出 Token，并统计用量。

## 功能

- 发送检查：拦截工具调用、重复发送、超大请求和不符合要求的末条消息。
- 测试模式：只提示，不拦截，方便先确认规则。
- 输入 Token：计算输入 Token，并按最少/最多值限制发送。
- 输出 Token：统一设置 `max_tokens`、`max_completion_tokens` 或 Gemini 的 `maxOutputTokens`。
- 用量统计：读取接口返回的输入/输出用量，并保存到当前浏览器。
- 液态玻璃界面：圆润卡片、半透明渐变、柔和阴影、移动端适配。

## 下载和导入

不要把仓库主页地址粘到酒馆下载框：

```text
https://github.com/Aalilyalala/SillyTavern-SendGuard
```

这是网页地址，不是插件文件地址。

请使用下面的 JSON 直链：

```text
https://raw.githubusercontent.com/Aalilyalala/SillyTavern-SendGuard/main/dist/sillytavern-send-guard-v19.1.json
```

也可以打开下面的文件页面，点右上角下载：

[下载 sillytavern-send-guard-v19.1.json](https://github.com/Aalilyalala/SillyTavern-SendGuard/blob/main/dist/sillytavern-send-guard-v19.1.json)

如果酒馆仍然下载失败，请先在浏览器打开 Raw 直链，确认能看到以 `{` 开头的 JSON 文本，再复制完整直链。另一种方法是先下载 JSON 文件，再在酒馆的脚本设置中选择“导入文件”。

## 第一次使用

1. 打开“发送检查”。
2. 先打开“测试模式”，只提示、不拦截。
3. 如果需要，打开“固定输出上限”，填写最大输出 Token，例如 `4096`。
4. 确认几次请求没有问题后，关闭“测试：只提示，不修改”。
5. 被误拦时点“本次放行”，再重新发送。

### 输出 Token 怎么设置

- “自动判断”：自动识别 OpenAI 兼容接口或 Gemini。
- “最大输出 Token”：例如填 `4096`。
- “没有上限时自动添加”：请求没有输出字段时，自动补上。
- “测试：只提示，不修改”：只显示发现的差异，不改变真正发送的请求。

输出 Token 是请求上限，不是实际账单。实际用量以接口返回和服务商账单为准。

## 开发

```bash
npm run build
npm run check-lines
npm test
```

`src/compat/` 是按功能切开的源码片段，构建时按文件名顺序合并成一个可导入脚本。每个源码/config 文件不超过 300 行。`assets/deepseek-worker/part-*.jsfrag` 是独立的第三方分词器资源片段，不参与业务代码修改。

构建结果：

```text
dist/sillytavern-send-guard-v19.1.json
```

## 隐私和许可证

插件不主动上传聊天正文、密钥或用量记录。记录保存在当前 SillyTavern 地址的浏览器 IndexedDB/localStorage 中。

项目自己的代码使用 MIT License。`assets/deepseek-worker/` 内的分词器来自原 v18 输入，请在二次发布前确认上游许可证和归属信息。
