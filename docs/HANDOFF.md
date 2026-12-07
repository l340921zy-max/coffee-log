# 交接文档：咖啡豆仓 PWA（给接手继续修改的 AI）

> 写于 2026-11-26（覆盖 11-25 旧版），2026-12-07 已同步公开部署、OCR 本地化与仓库状态。目标：让新 AI 读完这份文档就能直接接着改，不用重新拷问用户、不用重新读全部代码。
> 项目根目录：`C:\Users\lizi0921\WorkBuddy\2026-11-25-13-08-33\coffee-log`
> 用户是编程新手，协作有明确偏好——**第 2 节必读**。

---

## 1. 项目是什么 / 硬约束

这是用户的 **vibe coding 课程作业**，一个本地优先的咖啡豆仓管理 PWA。作业要求（`vibe coding作业要求.pdf`）里的硬约束已经决定了选题，不要重新讨论：

- 明确**真实问题 + 目标用户**：用户本人是高频手冲用户，豆仓管理（库存/养豆期/消耗）是真实需求。
- **课程之外的具体目标**：GitHub 开源 + 服务真实用户（本人 + 2 位手冲同伴）。竞赛是次级 stretch goal。
- 评分看**实际价值与完成质量**，不按功能数量或代码量加分。
- 截止约 **2026-12-20**，单人开发。
- 验证方案：**7 天真实使用对照**，目标单条记录 ≤10 秒、不断档。

产品标语已定为 **「快点记录，慢慢喝咖啡」**。

---

## 2. 用户画像与协作偏好（必读）

- **中文交流**，偏好详细、透彻、结构化、带表格的回复。不要模板腔（"首先/其次/总之"），要自然本科生语气。
- **编程新手**。给操作步骤要傻瓜化（双击哪个文件、点哪个按钮），别假设他懂 CLI、环境变量、浏览器差异。
- **协作流程**：先方案后代码——先读代码摸清现状 → 一次列全方案/评审清单让他圈定 → 方案定了再一次性改完、只构建一次。别一步步来回改。
- **喜欢选择题式决策**：给 2–4 个选项、每个附推荐答案和理由。用 AskUserQuestion 一次只问一个关键问题。
- **质疑时会追问"为什么/这意味着什么"**，回答要给原理和取舍。
- 别主动改他的决定；他坚持的（OCR 必做、地图进 MVP、单人做），把风险说清楚、方案兜住。
- 会用 **grill-me 技能**让自己被连续提问以打磨产物（已用一次，结论见第 7 节）。

---

## 3. 技术栈与运行环境

| 项 | 值 |
|---|---|
| 前端 | React 19 + Vite 8 + TypeScript 5.9 |
| PWA | vite-plugin-pwa 2，`base: './'`，图标在 `public/icons/`（192/512 PNG + SVG） |
| 本地存储 | IndexedDB（`idb` 8），库名 `coffee-log-lite`，版本 3 |
| 视觉识别 | **DeepSeek `deepseek-flash`**（多模态，OpenAI 兼容），经本地或 Render Node 代理转发 |
| OCR 兜底 | tesseract.js 7（中文 `chi_sim`），worker、WASM 与语言包均已本地化 |
| 地图 | 高德 JS API，`@amap/amap-jsapi-loader`，只到国家粒度 |
| 语音 | 浏览器 Web Speech API（中文听写） |
| 依赖安装 | `npm install` 完成，`npm run build` 一直保持通过 |

**启动方式**：双击项目根目录 `start.bat`，同时起代理 `127.0.0.1:8787` + 网页 `127.0.0.1:5173` + 自动开浏览器。两个黑窗口不能关。

**两个关键环境坑**：
1. **预览面板 vs 系统浏览器数据不互通**，且**预览面板访问不到本机 8787 代理**（所以拍照识别在预览面板里一定失败）。7 天对照和真实使用**固定用系统浏览器**（`start.bat` 或直接开 Chrome 访问 `http://localhost:5173`）。
2. 后台服务会随会话切换掉线，用户说"打不开"通常是服务断了，重新起服务或让他双击 `start.bat`，不是代码问题。

**本机环境事实**（Windows）：本地运行需要 Node 22 与 npm 可用；当前自动化核查使用 Python Playwright 自带的 Node 运行时。浏览器冒烟可用 `C:\Users\lizi0921\AppData\Local\ms-playwright\chromium-1228\chrome-win64\chrome.exe --headless --dump-dom`。本机曾无法访问 jsDelivr，因此 OCR 所需资源已全部改为本站提供，运行时不再依赖该 CDN。C 盘空间紧张，新临时脚本、截图等产物放 D 盘。

---

## 4. 文件地图

```text
coffee-log/
├── docs/
│   ├── HANDOFF.md              本文件
│   ├── PRD.md                  需求文档（重心=豆仓管理）
│   ├── current-state.md        当前设定与功能清单（权威，改功能前先读它 + 同步它）
│   ├── deepseek-thinking-empty-fix.md  Bug 修复记录：DeepSeek 思考模式致答案为空
│   ├── finished-bean-still-recordable-fix.md  Bug 修复记录：喝完豆子仍能记录
│   ├── validation-plan.md      7 天对照记录表与指标
│   ├── plan-v0.3.md / reference-projects.md  早期方案与参考项目
├── server/proxy.mjs            本地大模型代理：读 .env，POST /recognize，无第三方依赖
├── src/
│   ├── App.tsx                 页面壳：底部四 Tab，豆仓三级视图 shelf/add/detail；全局 header 标语
│   ├── types.ts                Bean / BrewRecord / SourcedField / PourStage 类型
│   ├── main.tsx / styles.css
│   ├── components/
│   │   ├── BeanShelf.tsx       豆仓主页：卡片货架 + 搜索/排序/筛选 + 汇总环 + 已喝完折叠区
│   │   ├── StockRing.tsx       全仓紧凑库存摘要（文件名保留，旧环形组件已移除）
│   │   ├── BeanDetail.tsx      豆子详情：完整字段 + 养豆进度 + 称重校准 + 时间轴 + 删除
│   │   ├── BeanForm.tsx        新增豆子：拍照识别（AI→OCR→手填三级回退）
│   │   ├── BrewRecorder.tsx    记一杯（懒人/专业，分段注水）+ 编辑记录
│   │   ├── ComboSelect.tsx     可输入可下拉，新值自动进本地选项表
│   │   ├── HistoryList.tsx     历史：时间轴/日历两视图，每条可编辑
│   │   ├── DataControls.tsx    数据：JSON 导出导入（替换）+ 折叠地图
│   │   └── OriginMap.tsx       高德国家粒度地图
│   └── lib/
│       ├── db.ts               IndexedDB 四表 + 导出导入 + deleteBean + migrateStockModel
│       ├── beanStatus.ts       养豆四阶段 + 每克成本 + consumedG + remainingOf（★派生剩余）
│       ├── rules.ts            语音/文字规则抽取 + withDefaults 默认值
│       ├── llm.ts              调本地/在线识别代理
│       ├── image.ts            豆袋照片压缩
│       ├── ocr.ts              本地 OCR（worker/WASM/中文语言包均由本站提供）
│       ├── speech.ts / exporter.ts / amap.ts
├── start.bat                   一键启动
└── .env / .env.example         DeepSeek key（.env 已 gitignore）
```

---

## 5. 数据模型与不变量

```ts
Bean {
  id, name, country, process?, region?, estate?, variety?, altitude?,
  roaster?, roastLevel?, flavorNotes?, roastDate?, purchaseDate?,
  price?, purchaseWeightG?, adjustmentG?, restDays?, customRestDays?,
  shop?(遗留字段，勿用), photoBlob?, createdAt
}

BrewRecord {
  id, beanId?, beanName?: SourcedField, mode: 'lazy'|'pro', rawText,
  doseG?, waterG?, ratio?, tempC?, method?, flavor?, grindSize?,
  brewTime?, pourStages?: PourStage[], createdAt
  // 注：pourMethod（注水方式）已删除，历史旧数据仍可能含该字段，忽略即可
}

PourStage { waterG: number; timeSec: number }  // 每段「注水至」累计克数 + 用时秒
FieldSource = 'stated' | 'inferred' | 'ai'
```

**必须保持的不变量 / 设计原则**：

1. **剩余量是派生值，绝不单独存储**：`剩余 = 购入量 − 记录粉量之和 + 校准偏移`（`remainingOf`）。记一杯/编辑记录**只存记录**，剩余自动重算。`Bean.remainingG` 已废弃（仅迁移/导入旧数据时读）。
2. **校准偏移 `adjustmentG`** 是唯一手动入口：详情页「称重校准」填实际称重值，系统存差值（损耗为负、多出为正）。
3. **所有识别结果可人工改**；识别绝不静默入库。
4. **默认值标来源**：`withDefaults` 填默认（粉量 15g、水量 225ml、1:15、92℃、V60）标 `inferred`「推测」，用户手改置 `stated`「说出」。
5. **养豆从烘焙日算**：四阶段配色 养豆中`#BA7517`橙 / 达养豆期`#639922`绿 / 30天+`#EF9F27`琥珀 / 60天+`#E24B4A`红 / 未设日期灰。
6. **喝完豆子**：`remainingOf <= 0`（且有购入量）算喝完 → 豆仓收起折叠、禁录、再买新建一包。**未填购入量的不算喝完**。
7. **删除豆子只删豆子**，冲煮记录保留（`beanId` 置空，历史按记录里的豆名快照显示）。
8. **导入是替换语义**：先清空 beans/brews/fieldOptions 再导入，导入前二次确认。
9. **本地优先**：无账号、无后端、无云同步。JSON 导出把 Blob 照片转 data URL。
10. **地图合规**：只用高德（白名单），使用官方深色底图 + `DistrictLayer.World` 国家行政区面，不自绘国界，不碰 OSM/Mapbox；有豆子档案即点亮，点击国家可查豆子和冲煮。

---

## 6. 当前功能清单（按页面，已实现）

- **豆仓主页**：卡片货架；搜索、按剩余量/烘焙日期/豆名排序、按处理法/国家/庄园/烘焙商筛选；顶部全仓紧凑库存摘要与养豆阶段分布；**喝完了的豆子收进「已喝完」折叠区（默认收起）**。
- **新增豆子**：拍豆袋 → DeepSeek 视觉识别（含风味字段）→ 回退 OCR → 手填。国家/处理法/豆种/烘焙商用 ComboSelect。字段分区：豆卡基础/咖啡豆资讯/烘焙资讯/库存与风味。
- **豆子详情**：完整字段可编辑；养豆进度条；库存区（购入/剩余/已记录消耗/每克成本/价格/称重校准）；底部竖版大卡片时间轴（右侧超大第 N 天）；**删除豆子**（二次确认，保留记录）。
- **记一杯**：
  - **懒人模式**：日期 + 关联豆子下拉 + 语音按钮 + 原文框 + **粉量框（默认 15g）** + 保存（直接存，无"确认/定下来"两步）。
  - **专业模式**：日期 + 关联豆子 + 参数表（粉量/水量/粉水比/水温/滤杯下拉/研磨度/总时长/风味）+ **分段注水**（选段数 1–6，每段填「注水至 g」+「时间秒」）+ **备注**（语音 + 文本框，在参数表之后）。
  - 保存时校验：① 选已喝完豆子则拦截；② 分段注水最后一段「注水至」≠ 总水量则询问是否改用最后一段值。
  - 关联豆子下拉里喝完的豆子标注「（已喝完）」。
- **历史**：时间轴/日历两视图；按豆筛选；每条可编辑、删除（复用记一杯表单）；日期只到天。
- **数据**：JSON 导出/导入（**替换**语义 + 二次确认）；折叠高德地图（需 key）。

---

## 7. 已敲定的决策（不推翻，除非用户明确改口）

| 决策 | 结论 |
|---|---|
| 产品重心 | 豆仓管理是主体，记录是围绕豆子的时间轴 |
| 输出层 | 砍掉口味画像/买豆建议等推荐功能 |
| 产品形态 | Web PWA + GitHub Pages |
| 大模型 | DeepSeek `deepseek-flash`（关思考模式 + JSON 强制输出，见第 8 节第 1 条） |
| OCR | 必做：大模型优先，本地 OCR 兜底；识别资源已从本站加载 |
| 地图 | 进 MVP，只到国家粒度，庄园用文字 |
| 时间轴 | 竖版大卡片轴，右侧超大第 N 天 |
| 团队 | 单人开发 |
| 库存模型 | 派生剩余 + 称重校准 |
| 懒人模式粉量 | 加默认 15g 可改的粉量框（保存以粉量框为准） |
| 专业模式字段 | 粉量/水量/粉水比/水温/滤杯/研磨度/总时长/风味 + 分段注水 + 备注 |
| 分段注水 | 「注水至」累计语义；最后一段须与总水量一致（不一致询问） |
| 注水方式 | 已删除（被分段注水替代） |
| 研磨度 | 纯文本输入（不做下拉） |
| 滤杯 | 下拉（V60/蛋糕杯/折纸杯/爱乐压/法压壶） |
| 喝完豆子 | 收起折叠 + 禁录 + 再买新建一包（不做补货） |
| 删除豆子 | 只删豆子、保留记录 |
| 导入 | 替换语义 + 二次确认 |
| 计时统计 | 先不做（7 天对照"单条≤10秒"手动测） |
| 标语 | 「快点记录，慢慢喝咖啡」 |

---

## 8. 已知问题 / 技术债 / 坑

**关键坑（DeepSeek 推理模型）**
1. **DeepSeek `deepseek-flash` 的思考模式默认开启**，思考会吃输出 token 导致答案为空（`Unexpected end of JSON input`）。**必须**在 `proxy.mjs` 请求体里保留 `thinking: { type: 'disabled' }` + `response_format: { type: 'json_object' }`，别删。详见 `docs/deepseek-thinking-empty-fix.md`。

**功能与验证状态**
2. **OCR 已本地化**：worker、LSTM WASM 变体与 `chi_sim.traineddata.gz` 由 Vite 从本地依赖生成到 `/ocr/`，不再依赖 jsdelivr；开发与生产回退流程均已实测。
3. **高德地图已实测**：用户已配置 key 与安全密钥；深色国家面点亮、点击查询和国家按钮已通过手机视口验收。若配置缺失，地图提示但不影响其他功能。
4. **公开仓库已发布，MIT LICENSE 已补充；仍未引入自动化测试框架**，浏览器验收脚本保存在 D 盘。
5. **7 天真实使用对照尚未启动**。

**代码层注意**
6. `withDefaults` 每次生成新 id；编辑记录时 `handleSave` 已用 `editBrew.id` 覆盖，别删这段。
7. `BrewRecorder` 的 `useEffect` 依赖 `[editBrew, presetBeanId]`：编辑/预选变化才重跑，够用；改这里要小心别让编辑态被意外重置。
8. 喝完校验用 `await listBrews()` 实时查（不能用缓存 brews，会漏判），见 `finished-bean-still-recordable-fix.md`。
9. `ComboSelect` 用 onBlur 才持久化新选项（不要改回逐字写库）。
10. 2026-12-05 已完成全页面 shadcn + Tailwind 重构，旧暖棕全局元素样式已移除；详见 `HANDOFF-UI-refactor.md`。
11. 同日完成 Hash 路由/返回键、保存同步锁、识别超时与中止、照片压缩、库存不足校验、默认来源展示、严格备份与照片恢复校验；公开版本已部署到 GitHub Pages，在线识别代理部署在 Render，地址见 `README.md`。专项脚本为 `D:\coffee-log-demo\verify-hardening.cjs`。

---

## 9. 下一步优先级（按 12/20 倒推）

1. **启动真实使用**：用户 `start.bat` 打开，建真豆子、记真冲煮，看扣库存对不对。
2. **落实 2 位测试同伴 + 7 天对照起始日**；对照期间只修 bug 不加功能。
3. **维护 GitHub 公开仓库**：后续功能、文档和验收证据保持同步。
4. 高德 key 与安全密钥已配置，地图已实测；后续重点转为真实豆子数据下的使用反馈。
5. 收尾期（12/16–20）回收数据、写报告、PPT、演示视频。
6. 有余力再处理：把浏览器验收脚本纳入仓库并引入自动化测试框架。

---

## 10. 验证清单（每次改完必做）

```bash
cd "C:/Users/lizi0921/WorkBuddy/2026-11-25-13-08-33/coffee-log"
npm run build     # tsc -b && vite build，必须零错误
```

浏览器冒烟（无 Playwright 时用系统 chrome）：
```bash
"C:/Users/lizi0921/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe" \
  --headless --disable-gpu --no-sandbox --dump-dom --virtual-time-budget=4000 \
  http://localhost:5173/
```

检查清单：构建通过；四个 Tab 能点；豆仓环形区 + 已喝完折叠区渲染；新增豆子能入库（拍照走 DeepSeek）；记一杯懒人/专业都能存、扣库存对；分段注水保存 + 最后一段水量校验；编辑记录库存差额正确；喝完豆子禁录；删除豆子保留记录；JSON 导出导入（替换 + 二次确认）；`thinking:disabled` 没被删。

---

## 11. 一句话总结给接手者

用户要的不是"功能最多的咖啡 App"，而是**一个他自己真会用的豆仓工具**，并拿 7 天真实使用记录证明它省事。代码已经跑通、方向已收敛、两大识别/库存坑都已踩平并留有文档，剩下最值钱的工作是帮他**把它用起来、拿到真实数据、打包讲清楚**——不是继续堆页面。
