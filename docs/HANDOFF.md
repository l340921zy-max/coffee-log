# 快饮 — 项目交接文档

> 更新：2026-12-07。面向后续开发者、AI 协作者及报告/PPT 制作者。
> 本文汇总项目现状、关键决策、迭代与验证证据；产品字段和交互细节以 `docs/current-state.md` 为准。

## 1. 当前结论

- 项目已是**可运行、可演示、可测试的本地优先 PWA MVP**，不是静态界面原型。
- 已达到“停止加功能，进入真实使用、Presentation 和报告写作”的工程标准。
- 最终课程成果仍需补齐：7 天真实使用对照、项目报告、PPT、当前版本截图及演示视频。
- 当前建议：**功能冻结，只修阻断问题，不再扩展社区、推荐、账号或云同步。**

公开入口：

- 在线 Demo：https://l340921zy-max.github.io/coffee-log/
- GitHub 仓库：https://github.com/l340921zy-max/coffee-log
- 在线识别代理：`https://coffee-log-recognition.onrender.com/recognize`
- 代理健康检查：`https://coffee-log-recognition.onrender.com/health`
- 许可证：MIT，见根目录 `LICENSE`

仓库 About 已配置 Demo 首页，topics 为 `coffee`、`local-first`、`pwa`、`react`、`typescript`。

## 2. 作业背景与产品定位

课程要求的核心不是功能数量，而是：真实问题、真实用户、课程之外的持续目标、可运行 MVP、测试与实际效果、后续迭代计划。

本项目对应关系：

- 真实问题：手冲用户难以持续掌握豆子的养豆阶段、剩余库存、消耗成本和冲煮变化；复杂记录工具又难以坚持。
- 核心用户：项目所有者本人及两位手冲同伴。
- 课外目标：GitHub 开源，并服务本人和真实同伴；竞赛仅作为后续可选方向。
- 产品标语：**快点记录，慢慢喝咖啡**。
- 产品重心：**豆仓管理是主体，冲煮记录是围绕豆子的时间轴**。
- 验证目标：7 天真实使用对照；快速记录目标 ≤10 秒；库存扣减可核对。

详细需求见 `docs/PRD.md`，验证指标与记录表见 `docs/validation-plan.md`。

## 3. 已实现功能

### 豆仓与豆子档案

- 豆仓库存摘要、按剩余克数划分的养豆阶段分布。
- 豆子卡片、搜索、排序，以及处理法、国家、庄园、烘焙商筛选。
- 新增豆子支持拍照、相册、照片压缩、DeepSeek 识别、本地 OCR 回退和完整手填。
- 所有识别结果均需人工核对后入库，不自动写入。
- 详情页支持完整档案编辑、封面替换、称重校准、删除和冲煮时间轴。
- 喝完豆子进入默认折叠区域，不能新增记录，但历史仍可编辑或删除。

### 冲煮与历史

- 快速/专业两种模式。
- 快速模式默认 15g，提供 12/15/18g 快捷值；支持语音或键盘听写引导。
- 文本规则可提取粉量、水量、粉水比、水温、器具、风味和豆名。
- 专业模式保存研磨度、总时长、风味和 1–6 段累计注水。
- 记录按唯一 `beanId` 关联批次，同名豆不会混扣库存。
- 库存不足、负数、无效日期和已喝完豆子均有拦截。
- 历史支持时间轴、日历、按豆筛选、编辑和删除。
- 应用补充的默认值在历史中明确标为“应用默认”。

### 数据、地图与 PWA

- IndexedDB 本地存储，无账号和业务云数据库。
- JSON 完整备份包含豆子、记录、自定义选项和照片。
- 导入采用替换语义，先严格校验并二次确认，导入后核对豆子、记录和照片数量。
- 高德深色世界地图按国家点亮，可查看对应豆子和冲煮记录。
- Hash 深链、浏览器/手机返回键、防重复保存、识别超时与主动取消均已完成。
- GitHub Pages 提供 HTTPS PWA；OCR 资源由本站加载并可被缓存。

## 4. 核心业务规则

### 库存模型

剩余量不单独持久化，始终派生：

```text
剩余量 = 购入量 − 关联记录粉量之和 + 称重校准偏移 adjustmentG
```

- `remainingG` 仅用于旧数据迁移和旧备份兼容。
- 新增、编辑、删除记录后，库存通过记录重新计算。
- 编辑同豆记录时，库存校验会先返还旧粉量。
- 删除豆子只删除豆子；冲煮记录保留并解除关联，豆名快照仍可显示。
- 同款豆再次购买应新建一包，通过唯一 ID 区分批次。

### 养豆与字段来源

- 养豆从烘焙日期计算：养豆中、达养豆期、30 天+、60 天+；未设日期为灰色。
- 默认养豆期是应用预设，不冒充烘焙商建议；用户可启用自订天数。
- 字段来源为 `stated / inferred / ai`。
- 分段注水使用“注水至”的累计克数，而非每段独立水量。

## 5. 技术结构与运行方式

### 技术栈

React 19、Vite 8、TypeScript 5.9、Tailwind CSS 4、shadcn/Base UI、Lucide、idb、vite-plugin-pwa、tesseract.js、DeepSeek OpenAI 兼容接口、高德 JS API。

### 本地运行

```bash
npm install
npm run dev:full
```

Windows 也可双击根目录 `start.bat`。网页默认是 `http://127.0.0.1:5173/`，本地识别代理是 `127.0.0.1:8787`；使用时需保留两个命令窗口。

标准检查：

```bash
npm run typecheck
npm run build
npm run preview
```

当前电脑的普通 shell 中 Node/npm 可能不在 PATH。此前验证使用：

```text
C:\Users\lizi0921\AppData\Local\Programs\Python\Python313\Lib\site-packages\playwright\driver\node.exe
```

如需命令行构建，可显式调用该 Node 执行 `node_modules/typescript/bin/tsc` 和 `node_modules/vite/bin/vite.js`。这只是本机验证路径，不是项目运行依赖。

### 部署与密钥

- `.github/workflows/deploy.yml` 自动构建并发布 GitHub Pages。
- `render.yaml` 配置 Render 识别代理。
- `.env` 只保存本机私密配置，已在 `.gitignore` 中，不得上传或复制到文档。
- `VISION_API_KEY` 只能放代理端，不能进入任何 `VITE_` 变量。
- 高德 key、安全密钥、前端代理口令的配置方法见 `README.md`。
- 前端访问口令可被查看，只适合个人小范围使用，不能代替正式账号权限系统。

## 6. 文件地图

```text
coffee-log/
├── README.md                   在线入口、本地运行、部署、配置与许可证
├── LICENSE                     MIT License
├── package.json                依赖与构建脚本
├── vite.config.ts              PWA、本地 OCR 资源、Vite 配置
├── render.yaml                 Render 代理部署
├── start.bat                   Windows 一键启动
├── .github/workflows/deploy.yml GitHub Pages 自动部署
├── server/proxy.mjs            DeepSeek 识别代理
├── src/
│   ├── App.tsx                 页面壳、Hash 路由、四个主导航
│   ├── types.ts                Bean / BrewRecord / 字段来源等类型
│   ├── components/
│   │   ├── BeanShelf.tsx       豆仓、搜索、排序、筛选
│   │   ├── StockRing.tsx       紧凑库存摘要（文件名保留）
│   │   ├── BeanForm.tsx        新增豆子、照片识别与人工核对
│   │   ├── BeanDetail.tsx      档案、库存、校准、详情时间轴
│   │   ├── BrewRecorder.tsx    快速/专业记录与记录编辑
│   │   ├── HistoryList.tsx     历史时间轴、日历、编辑删除
│   │   ├── DataControls.tsx    数据摘要、备份恢复、地图入口
│   │   └── OriginMap.tsx       高德国家点亮地图
│   └── lib/
│       ├── db.ts               IndexedDB、迁移、严格备份导入导出
│       ├── beanStatus.ts       养豆状态、消耗与派生库存
│       ├── rules.ts            文本规则抽取与默认值来源
│       ├── llm.ts              在线识别请求
│       ├── ocr.ts              本地 OCR
│       ├── image.ts            照片压缩
│       ├── speech.ts           语音识别
│       └── amap.ts             高德加载与国家映射
└── docs/
    ├── HANDOFF.md              本文：当前交接总览
    ├── current-state.md        当前产品规则与功能细节
    ├── PRD.md                  需求、范围、指标与里程碑
    ├── validation-plan.md      7 天真实使用对照计划与空记录表
    ├── deepseek-thinking-empty-fix.md DeepSeek 空答案排查记录
    ├── finished-bean-still-recordable-fix.md 喝完豆记录问题修复记录
    ├── HANDOFF-UI-refactor.md  2026-12-05 UI 重构与当轮验收记录
    └── plan-v0.3.md            早期方案，仅作历史参考
```

项目外验收材料统一在 `D:\coffee-log-demo\`，包括 Playwright 脚本、JSON 报告、备份样例和截图。它们不在 GitHub 仓库内。

## 7. 关键迭代记录

| 时间 | 迭代 | 当前价值 |
|---|---|---|
| 11/25 | 通过需求讨论确定“豆仓 + 养豆 + 冲煮时间轴”，砍掉推荐和社区 | 避免做成泛咖啡记事本 |
| 11/26 | 建立 PWA、IndexedDB、豆子档案和冲煮记录骨架 | 核心流程可运行 |
| 11/26 后 | 剩余量改为派生模型，加入称重校准和批次 ID | 编辑/删除记录也能保持库存一致 |
| 11/26 后 | 修复 DeepSeek 思考耗尽输出导致空 JSON | 保留 `thinking: disabled` 和 JSON 输出配置 |
| 11/26 后 | 修复喝完豆仍可新增记录的问题 | 喝完禁录，但历史可编辑 |
| 12/05 | 全页面 Tailwind + shadcn 重构，简化新增与快速记录 | 移动端可演示性和可用性提升 |
| 12/05 | OCR worker、WASM、中文语言包改为本站资源 | 不再依赖 jsDelivr |
| 12/05 | 完成高德深色国家点亮与国家查询 | 满足地图 MVP，同时避免自绘国界 |
| 12/05 | 增加 Hash 返回、防重复、超时取消、照片压缩、库存不足与严格备份校验 | 核心流程加固 |
| 12/05–12/06 | 建立公开仓库，部署 GitHub Pages 与 Render | 获得可提交、可手机访问的公开版本 |
| 12/07 | 本地构建、公网核心流程与 Actions 再验证 | 确认当前公开 MVP 可用 |
| 12/07 | 更新 README/状态文档，补 MIT LICENSE、Demo 首页和 topics | 仓库信息与实际状态一致 |

两项重要 Bug 的完整原因、修复和验证过程分别见 `docs/deepseek-thinking-empty-fix.md` 与 `docs/finished-bean-still-recordable-fix.md`，可直接作为报告中的 Vibe Coding 迭代案例。

## 8. 验证现状与证据

### 已确认

- 2026-12-07 本地 TypeScript 与 Vite/PWA 生产构建通过。
- 公网手动重新走通：新增 100g 豆子 → 详情 → 饮一杯 → 默认 15g → 剩余 85g → 刷新 → 历史正常读取。
- 公网自动验收通过：HTTPS、Service Worker、建档、记录、库存扣减、IndexedDB 持久化；无页面脚本错误。
- 既有脚本还覆盖专业字段、分段注水、同名批次、喝完拦截、删除重算、照片恢复、损坏备份拒绝、超时取消、Safari 听写引导与地图。
- 最新 GitHub Actions 部署成功；最近文档提交包括 `67573fa`、`506beb5`、`819996a`。

主要报告：

```text
D:\coffee-log-demo\public-report.json
D:\coffee-log-demo\verification-report.json
D:\coffee-log-demo\hardening-report.json
D:\coffee-log-demo\latest-report.json
D:\coffee-log-demo\recognition-report.json
```

### 注意事项

- 项目未引入仓库内自动化测试框架；现有验收依赖 D 盘 Playwright 脚本，课程不作硬性要求。
- `D:\coffee-log-demo\verify-public.cjs` 磁盘脚本仍使用旧按钮名“给这包豆记一杯”；当前名称为“给这包豆饮一杯”。上次通过内存替换旧选择器完成验证，之后复用前应先修正脚本。
- 部分早期截图仍显示旧名称“咖啡豆仓”或旧导航，报告/PPT 必须重新截当前“快饮”版本。
- 隔离浏览器验收不读写用户正式浏览器中的豆仓数据。

## 9. 尚未完成与已知限制

- **7 天真实使用对照尚无填写结果**；`docs/validation-plan.md` 仍为空表。这是最终报告“实际效果”的最大缺口。
- 项目报告、PPT 和演示视频尚未制作。
- OCR 虽已本地化，但真实豆袋识别准确率仍需持续验证。
- 网页语音识别受浏览器支持影响；Safari 依赖系统键盘听写兜底。
- 地图依赖高德 key 与安全密钥；未配置时不影响其他功能。
- 数据只存在当前浏览器，换设备或清理数据前必须导出备份，无云同步。
- 在线识别代理存在网络与服务可用性风险，现场演示不应依赖它。

## 10. 下一步优先级

### P0：最终课程交付前必须完成

1. 确认两位测试同伴，启动并落实 7 天真实使用对照；保留耗时、断档、推测字段修改、库存核对和反馈原文，不伪造数据。
2. 报告按作业五部分写：背景与真实需求、目标与未来规划、产品设计与技术实现、功能测试与实际效果、后续迭代计划。
3. 准备 10–12 分钟 PPT：真实痛点 → 目标用户 → 产品与技术 → 现场演示 → 测试证据 → 迭代计划。
4. 重新截当前版本的豆仓、建档、记录、库存变化、历史、备份/地图页面。
5. 录制备用演示视频；现场主流程使用手动建档，AI 识别、语音和地图用截图或视频兜底。
6. 若 pre 时尚未完成 7 天测试，明确标为阶段性结果，不将工程测试冒充真实用户效果。

推荐现场主线：真实豆仓 → 新增 100g 豆子 → 快速记录 15g → 剩余 85g → 历史来源标记。避免现场堆叠所有功能。

### P1：有余力再做

- 修正并将关键 Playwright 验收脚本纳入仓库。
- 创建版本 tag/release，继续维护 GitHub 仓库。
- 根据真实用户反馈决定后续迭代，而非预先添加复杂功能。

## 11. 后续协作注意事项

- 用户使用中文，且是编程新手；操作说明应明确到文件、按钮或命令，避免只给抽象建议。
- 修改功能前先读 `docs/current-state.md`，修改后同步更新；涉及整体进度时同步本文。
- 不要读取、上传或在报告中暴露 `.env`、API key、访问口令及个人测试数据。
- 不要为验收清空用户正式浏览器数据；使用隔离浏览器上下文。
- 保留历史修复文档的原始排查过程，用后续说明标注已解决状态，不篡改历史结论。
- 本地目录当前无 `.git` 元数据，Git CLI/gh 也不可用；近期公开仓库更新通过 GitHub 网页完成。后续若恢复 Git 工具，再采用正常 commit/push 流程。
