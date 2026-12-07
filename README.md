# 快饮

**快点记录，慢慢喝咖啡。** 管豆仓、看养豆、记冲煮的本地优先 PWA。

[在线 Demo](https://l340921zy-max.github.io/coffee-log/) · [代码仓库](https://github.com/l340921zy-max/coffee-log) · [MIT License](LICENSE)

## 在线 Demo

直接打开 **https://l340921zy-max.github.io/coffee-log/** 即可使用。公开版本由 GitHub Pages 托管，支持 HTTPS 和 PWA 安装；豆子、照片和冲煮记录仍只保存在当前浏览器。

## 本地启动

最简单的方式是双击项目根目录的 **`start.bat`**：

1. 脚本会启动本地识别代理和网页服务。
2. 浏览器自动打开 `http://127.0.0.1:5173/`。
3. 使用时保留两个最小化的命令窗口；关闭后网页或识别服务会停止。
4. 如果浏览器没有自动打开，手动在 Chrome 或 Edge 地址栏输入上面的地址。

手动启动等价命令：

```bash
npm install
npm run dev:full
```

## 手机访问与公网部署

**同一 Wi-Fi 临时使用**：重新双击 `start.bat`，用 `ipconfig` 查看电脑 IPv4，手机打开 `http://电脑IP:5173/`。首次连接时允许 Node.js 通过专用网络防火墙。网页与识别代理分别使用 `5173`、`8787` 端口；局域网 HTTP 适合体验，正式安装 PWA 请使用 HTTPS 公网版本。

**当前公开部署**：

- PWA：`https://l340921zy-max.github.io/coffee-log/`
- 识别代理：`https://coffee-log-recognition.onrender.com/recognize`（健康检查为 `/health`）

**重新部署到自己的账号**：

1. 把项目推送到 GitHub。在 Render 从该仓库新建 Blueprint/Web Service，使用根目录 `render.yaml`；设置 `VISION_API_KEY`、随机 `PROXY_ACCESS_TOKEN`，并把 `ALLOWED_ORIGINS` 设为最终网页来源（例如 `https://用户名.github.io`，不带项目路径）。`/health` 是健康检查。
2. 在 GitHub 仓库 Settings → Secrets and variables → Actions 配置：
   - Variables：`VITE_AMAP_KEY`、`VITE_RECOGNIZE_URL=https://你的代理.onrender.com/recognize`。
   - Secrets：`VITE_AMAP_SECURITY_CODE`、`VITE_PROXY_ACCESS_TOKEN`（与 Render 一致）。
3. Settings → Pages → Source 选择 **GitHub Actions**。推送到 `main` 后，`.github/workflows/deploy.yml` 自动构建并发布。
4. 手机打开生成的 Pages 地址，浏览器菜单选择“添加到主屏幕”。

注意：前端访问口令可被查看，只适合个人小范围使用，不能代替账号权限系统；不要把 `VISION_API_KEY` 放进任何 `VITE_` 变量。代理不可用时会回退本地 OCR，其他功能不受影响。

## 已实现功能

- **豆仓**：库存摘要、按剩余克数划分的养豆阶段条、豆子卡片、搜索、排序、筛选、喝完归档。
- **新增豆子**：拍照与相册独立入口、照片压缩、35 秒识别超时、主动取消、OCR 回退、人工核对、完整档案。
- **豆子详情**：养豆状态、派生库存、称重校准、压缩封面、冲煮时间轴。
- **饮一杯**：快速/专业模式、语音输入（Safari 引导使用系统键盘听写）、同名豆按批次 ID 关联、库存不足拦截、1–6 段注水。
- **历史**：时间轴与日历、按豆筛选、编辑删除、应用默认值来源标识。
- **数据**：严格 JSON 校验、照片备份恢复校验、最近备份提示、可一眼看全球的深色国家点亮地图。
- **UI**：移动端底部导航、Hash 深链与手机返回键、防重复保存、明确的错误反馈。

## 视觉识别配置

当前模型为 **DeepSeek `deepseek-flash`**，浏览器通过 `server/proxy.mjs` 的本机或 Render 服务调用，API key 不进入前端代码。

1. 复制 `.env.example` 为 `.env`。
2. 按 `.env.example` 填入 `VISION_API_KEY`。
3. 如使用其他 OpenAI 兼容服务，再调整 `VISION_API_URL` 和 `VISION_MODEL`。
4. 重新双击 `start.bat`。

代理请求中的 `thinking: { type: 'disabled' }` 和 JSON 输出配置不能删除，否则可能因思考内容耗尽输出 token 而得到空答案。

未配置 key 或代理不可用时，会尝试本地 OCR；worker、WASM 和中文语言包都从本站按需加载，不再依赖 jsDelivr，首次使用后会由 PWA 缓存。两种方式都不可用时仍可完整手填，不影响豆仓和冲煮记录。

**发布边界**：GitHub Pages 只提供静态网页，不会提供你电脑上的 `127.0.0.1:8787` 识别代理。当前公开 Demo 的在线识别由 Render 代理提供，手动记录和本地数据功能不依赖该代理；自行部署多设备公开版本时，也需要单独部署受控识别服务。

## 地图 key（可选）

在[高德开放平台控制台](https://console.amap.com/dev/key/app)创建应用，添加 **Web 端（JS API）** key，并在同一应用下找到安全密钥。把两项填入 `.env`：

```bash
VITE_AMAP_KEY=你的 JS API key
VITE_AMAP_SECURITY_CODE=你的安全密钥
```

2021 年 12 月以后申请的 JS API key 必须配合安全密钥使用。地图仅在数据页展开时加载，使用高德官方 `DistrictLayer.World` 国家面，不引入第三方国界数据；未配置时不影响其他功能。

`.env` 已在 `.gitignore` 中，不要把真实 key 提交到仓库。

## 数据安全

数据保存在当前浏览器的 IndexedDB 中，不会自动同步。清理浏览器数据、换浏览器或换设备前，请在“数据”页导出 JSON。导入采用替换语义，会先校验完整结构和照片，再显示数量并要求确认；导入后重新读取数据库，核对豆子、记录与照片数量。

## 构建检查

```bash
npm run typecheck
npm run build
npm run preview
```

## 目录

```text
coffee-log/
├── docs/                       需求、当前状态、交接与验证计划
├── server/proxy.mjs            本地/局域网/Render 识别代理
├── render.yaml                 Render 在线代理配置
├── .github/workflows/          GitHub Pages 自动部署
├── src/
│   ├── components/             页面与 shadcn 组件
│   ├── lib/                    数据、库存、识别、导出与地图
│   ├── App.tsx                 页面壳与底部导航
│   └── types.ts                领域类型
├── start.bat                   Windows 一键启动
└── .env.example
```

更多产品规则见 `docs/current-state.md`，真实使用验证见 `docs/validation-plan.md`。

## 开源许可

本项目采用 [MIT License](LICENSE)，可自由使用、修改和分发，但需保留原始版权与许可声明。
