# DeepSeek 视觉识别偶发失败 — 排查与修复记录

> 记录一次「拍照识别豆袋偶发失败」的完整排查过程：从现象到根因、到修复、到验证。
> 结论先行：**DeepSeek 是推理模型，思考模式默认开启，思考过程吃光了输出额度，导致最终答案（JSON）为空。关闭思考模式 + 强制 JSON 输出即可解决。**

---

## 1. 问题现象

用户给豆子「拍豆袋识别」时，识别偶发失败，页面提示：

```
两种识别都不可用。大模型错误：识别失败：Unexpected end of JSON input；OCR 错误：Uncaught NetworkError: Failed to execute 'importScripts' ... worker.min.js failed to load.
```

拆开看是两个独立的错误：

| 错误 | 含义 |
|---|---|
| `Unexpected end of JSON input` | 大模型（DeepSeek）返回的答案是空的，`JSON.parse('')` 解析空字符串时报的错 |
| `worker.min.js ... failed to load` | 本地 OCR 兜底也废了：tesseract.js 的 worker 脚本从 jsdelivr CDN 加载，本机访问 jsdelivr 不通 |

两个都失败，所以显示「两种识别都不可用」。其中**第一个（大模型）是本次要解决的核心问题**，第二个是网络环境导致的独立问题。

---

## 2. 背景：识别链路长什么样

拍照识别不是前端直接调大模型，而是经过本地代理转发的（因为浏览器直连大模型 API 有 CORS 限制）：

```
浏览器（前端 llm.ts）
   │  POST /recognize（图片转成 data URL）
   ▼
本地代理（server/proxy.mjs，127.0.0.1:8787）
   │  POST chat/completions（Bearer key + 图片）
   ▼
DeepSeek API（deepseek-flash，OpenAI 兼容端点）
```

代理做的事很简单：读本地 `.env` 里的 key → 把图片转发给 DeepSeek → 把返回的 `content` 剥掉 markdown 代码块 → 解析成 JSON 返回给前端。

---

## 3. 排查过程（时间线）

| 步骤 | 做了什么 | 结论 |
|---|---|---|
| 1 | 用户报告「大模型不可用、OCR 差」，先怀疑是预览面板内置浏览器访问不到本地代理 | 部分正确：预览面板确实有这个问题，但换成系统浏览器后仍失败 |
| 2 | 用户反馈「第一包豆子识别成功、第二包失败两次」 | 判断是偶发，先怀疑 `max_tokens` 不够（推理模型思考占额度），从 600 调到 2000 |
| 3 | 用户仍报告「两种识别都不可用」 | 说明 `max_tokens` 不是根因，需要拿到**具体错误** |
| 4 | 改前端提示，把 `catch` 里的具体错误信息暴露出来（不再笼统显示「大模型不可用」） | 拿到关键错误：`Unexpected end of JSON input` |
| 5 | 用程序生成一张「模拟豆袋」图（10 个字段的中文），直接打代理测试 | 后端 200、字段全对 → 后端没问题，问题在 DeepSeek 偶发返回空 |
| 6 | 搜索 DeepSeek 官方文档 | 找到根因：`deepseek-flash` 的 thinking 模式默认开启 |

---

## 4. 排查方法（用了哪些手段）

1. **端到端复现**：不经过浏览器，用 Node 直接 `fetch` 本地代理，排除浏览器/网络干扰，锁定「代理 → DeepSeek」这一段。
2. **构造测试样本**：用 Python + pymupdf（fitz）生成一张含 10 个中文字段的「模拟豆袋」图片，作为稳定的测试输入。
3. **暴露真实错误**：把前端 `catch (error)` 里原本丢弃的 `error.message` 显示出来。这一步最关键——之前只显示笼统的「大模型不可用」，看不到真正报错，就一直猜。
4. **查官方文档**：确认 DeepSeek 的推理模型有 `thinking`（思考）开关，以及 `response_format` 的 JSON 输出能力。

---

## 5. 根因分析

**DeepSeek `deepseek-flash` 是推理模型，`thinking` 模式默认开启。**

- 它会先输出一大段「思考过程」（`reasoning_content`），再输出最终答案（`content`）。
- 思考过程和答案**共用同一个 `max_tokens` 预算**。
- 当思考把预算吃光时，`finish_reason` 变成 `length`，`content` 就是**空字符串**。
- 代理拿到空 `content`，`JSON.parse('')` 就抛 `Unexpected end of JSON input`。

为什么是「偶发」？因为同一张图，模型的思考长度每次不同；简单图思考短、答案来得及输出就成功，复杂图思考长、预算耗尽就失败。这解释了「第一包成功、第二包失败」的随机性。

---

## 6. 修改方法

改 `server/proxy.mjs` 里发给 DeepSeek 的请求体，加两个参数：

**修改前：**
```js
body: JSON.stringify({
  model: MODEL,
  messages: [ /* ... */ ],
  max_tokens: 2000,
  temperature: 0.1,
}),
```

**修改后：**
```js
body: JSON.stringify({
  model: MODEL,
  messages: [ /* ... */ ],
  max_tokens: 2000,
  temperature: 0.1,
  thinking: { type: 'disabled' },        // 关掉思考模式，直接出答案
  response_format: { type: 'json_object' }, // 强制输出合法 JSON
}),
```

两个参数各自的作用：

| 参数 | 作用 |
|---|---|
| `thinking: { type: 'disabled' }` | 关闭思考模式。思考不再消耗输出额度，答案直接生成，又快又省 token |
| `response_format: { type: 'json_object' }` | 强制模型输出 JSON，减少格式漂移 |

> 注意：DeepSeek 的 JSON 输出要求 system prompt 里出现「json」字样并给出 JSON 示例，本项目提示词已经满足。

---

## 7. 验证结果

关闭思考后，用同一张模拟豆袋图**连续测 3 次**：

| 次数 | HTTP | 耗时 | 结果 |
|---|---|---|---|
| 1 | 200 | 1.6s | 豆名等 10 字段全部正确 |
| 2 | 200 | 0.9s | 同上 |
| 3 | 200 | 0.9s | 同上 |

用户用真实豆袋照片重试，识别恢复正常。

---

## 8. 遗留问题（OCR 兜底）

> 后续更新（2026-12-05）：OCR worker、WASM 和中文语言包已改为本站资源，本节记录的 CDN 加载问题已解决。以下内容保留为当时的排查记录。

另一个错误「`worker.min.js ... failed to load`」尚未修复，但**不影响使用**：

- tesseract.js 的 worker 脚本和中文语言包默认从 jsdelivr CDN 加载；
- 本机访问 jsdelivr 不通（curl 实测失败），所以 OCR 兜底彻底用不了；
- 大模型识别修好后，OCR 只是兜底，用不上；
- 若想彻底解决，需把 tesseract 的 worker、core wasm、`chi_sim.traineddata` 语言包**本地打包**进项目（语言包下载同样受网络限制）。

---

## 9. 经验教训（预防同类问题）

1. **用推理模型别把 `max_tokens` 调得太紧**——思考会占预算，答案可能为空。要么关思考，要么给足预算。
2. **空 `content` + `finish_reason = length` = 预算太小**，不是模型拒答。
3. **前端 `catch` 一定要把 `error.message` 显示出来**，笼统的「失败」提示会让人一直猜错方向。
4. **DeepSeek 推理模型可能拒绝 `temperature` / `top_p`**，如果报 400 优先考虑移除这些参数。
5. **排查要分层**：先绕开浏览器直接测代理，锁定问题在哪一段，再对症下药。
