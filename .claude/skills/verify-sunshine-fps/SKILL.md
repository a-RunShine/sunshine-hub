---
name: verify-sunshine-fps
description: Verify user-facing behavior of the Sunshine-FPS official storefront (React 18 + Vite web app backed by in-browser MSW mocks) by launching the dev server locally, driving it through headless Chrome, capturing screenshots/text evidence, and cleaning up. Use when verifying a frontend change, reproducing a storefront bug, or proving a catalog, checkout, account, or content flow works end to end.
---

# Verify Sunshine-FPS

Sunshine-FPS 的用户界面是 `web/` 下的 React 单页应用。开发模式（`vite dev`）启动时，`web/src/main.tsx` 会先注册 MSW Service Worker，再用内存种子数据和 `localStorage` 里的身份状态响应全部 `/api/*` 请求，所以验证前端不需要启动 Spring Boot、MySQL、Redis 或 RocketMQ。界面、路由、状态和接口契约都在浏览器里真实运行。

本技能覆盖主界面（Web UI）。后端 Java 服务与真实接口不在本技能范围内，需要单独起 `docker compose` 中间件和 Spring Boot。

## Launch

在仓库根目录执行：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs launch
```

它会：

- 若 `web/node_modules/vite` 不存在，执行 `env -u NODE_ENV pnpm --dir web install --frozen-lockfile`，输出写到 `.verify/run/install.log`；
- 挑一个空闲本机端口，以去掉 `NODE_ENV` 的子进程直接启动 `web/node_modules/vite/bin/vite.js --host 127.0.0.1 --port <port> --strictPort`（本机 shell 预设 `NODE_ENV=production` 会污染 Vite，所以必须由 helper 摘掉）；这段启动与等待逻辑在 `web/scripts/lib/local-web-lifecycle.mjs`，与 Bombadil runner 共用；
- 等到 `http://127.0.0.1:<port>/` 和 `/mockServiceWorker.js` 都返回 200；Vite 子在就绪前退出（启动失败或端口占用）时立即非 0 退出并打印 `vite.log`，不再空等 45 秒超时；
- 把进程号、端口和日志位置写到 `.verify/run/state.json`，日志在 `.verify/run/vite.log`；
- `SIGINT` 会停掉 Vite 进程组并以 130 退出，日志与 `.verify/evidence` 保留。

就绪标准：`launch` 输出 `Launched Sunshine-FPS web (dev + MSW mocks) at http://127.0.0.1:<port>`，随后 `doctor` 输出 `READY ...`。

每次验证使用独立端口和一次性 Chrome profile（`.verify/run/chrome-profile`），不会碰你平时开着的开发服务器或浏览器。一个工作区同时只跑一个验证实例；需要并行时用独立 worktree。

清理（包括失败尝试后的清理）永远用：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs cleanup
```

## Doctor

启动后、以及任何状态看起来不对时先跑：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs doctor
```

它只读检查：

- 记录的 Vite 进程仍存活；
- 端口由该进程及其子进程监听（用 `lsof` 反查进程树，不是只看端口能通）；
- `/` 返回应用外壳（含 `id="root"`），`/mockServiceWorker.js` 可访问，`/src/main.tsx` 含 `enableMocking`；
- 当前提交短 SHA、`web/node_modules` 存在；父 shell 的 `NODE_ENV` 只打印 `INFO`，不参与失败判定（`launch` 已为 Vite 子进程摘掉，验证实例不受影响）；
- 若验证 Chrome 已启动，确认其进程存活。

任一项失败会打印 `FAIL` 并以非 0 退出。先 `cleanup` 再重新 `launch`，不要带着失败实例继续驱动。

## Drive

所有浏览器动作都通过同一个 helper 脚本：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs <command> [options]
```

首次浏览器命令会自动启动 headless Chrome（默认 `/Applications/Google Chrome.app`，可用环境变量 `VERIFY_CHROME` 指向其他 Chrome/Chromium），窗口 1440×900（页面视口约 1440×813），CDP 连到一次性 profile。常用命令：

```bash
# 打开路由（使用 --path 相对当前验证实例，或用 --url 指定完整地址）
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual

# 按无障碍角色 + 可访问名称点击（默认子串匹配；--exact 精确匹配）
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "武器皮肤"

# 也可按 CSS 选择器点击
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --selector 'a[href="/products/4"]'

# 按表单标签填值（或 --role searchbox --name "搜索商品" / --placeholder / --selector）
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "用户名" --value "demo"
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --role searchbox --name "搜索商品" --value "幽影"

# 切换原生 <select>（触发 input/change；用于右下角 Mock 场景下拉框）
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs select --role combobox --name "选择假后端场景" --value "order-stock-insufficient"

# 等待文本出现/消失或选择器出现，默认超时 8s
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 件"
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --selector '[aria-label="订单列表"]'

# 读取当前 URL、区域文本、执行只读查询、查看 localStorage
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs text --selector 'section[aria-label="订单详情"]'
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs eval --js 'document.title'
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs storage --get sunshine:msw:identity

# 留证据
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/catalog-browse/filtered.aria.txt
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/catalog-browse/filtered.png
```

驱动规则与真实选择器见 `features/` 下的功能文件。要点：

- 用角色（`button`、`link`、`searchbox`、`menuitem`、`heading`）、可访问名称（`aria-label`、按钮/链接文案、表单 label）和已有 `aria-label` 区域，不用坐标或 tab 顺序。
- 表单控件都有稳定 id 和 label：`login-username`（用户名）、`login-password`（密码）、`register-username`、`register-password`、`register-confirm-password`、`address-receiver`（收货人）、`address-phone`（手机号）、`address-province`（省）、`address-city`（市）、`address-district`（区/县）、`address-detail`（详细地址）。搜索框用角色 `searchbox` + 名称 `搜索商品` 或 `过滤目录条目`；下拉框用 `select`（例如 Mock 场景面板 `--role combobox --name "选择假后端场景" --value <scene-id>`）。
- 目录筛选状态在 URL 查询参数 `?categoryId=&subjectId=&keyword=&limited=&page=` 里，切换筛选会重置 `page`。
- 开发期右下角有「Mock 场景」面板（`<select>` 的标签是 `选择假后端场景`），用 `select --role combobox --name "选择假后端场景" --value <场景 id>` 切换；默认 `happy`。场景只影响同一 SPA 会话里后续的 API 请求，任何整页 `open --path` 都会重置回 `happy`。可用 `order-stock-insufficient`（下单显示 `库存不足，暂时无法下单`）、`address-limit-exceeded`（保存地址显示 `最多保存 10 条收货地址`）等复现失败分支；种子场次 `/campaigns/1`–`4` 的 `立即抢购` 都处于禁用态，`claim-*` 场景不能仅靠种子界面点出抢购成功或失败提示。
- 全新的 Chrome profile 里 MSW 默认把 `demo`（密码 `12345678`）当成当前登录账号。要验证未登录路径，先在首页点 `个人账户菜单` → `退出`，再访问受保护路由。
- 完整路径和每条功能的可观察结果写在 `features/` 里，先读 `features/README.md`。

清理：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs cleanup
```

它只终止 `.verify/run/state.json` 里记录的验证 Chrome 和 Vite 进程组，删除 `.verify/run`，不会按进程名误杀，也不会删 `.verify/evidence`。进程组终止和进程存活判断同样在 `web/scripts/lib/local-web-lifecycle.mjs`，与 Bombadil runner 共用。

## Evidence

证据统一写在 `.verify/evidence/<feature-id>/` 下（已加入 `.gitignore`，不要提交）：

- 界面结果：`screenshot --path .verify/evidence/<feature-id>/<step>.png` 留 1440×813 视口截图；`snapshot --path .verify/evidence/<feature-id>/<step>.aria.txt` 留当前 URL、可见控件清单和整页文字。
- 状态变化：用 `url` 记录地址变化（例如筛选后的查询参数），用 `text --selector` 记录结果区域文字（例如订单状态从 `待支付` 变成 `已支付`）。
- 副作用：用 `storage --get sunshine:msw:identity` 看身份是否持久化；购物车、订单等内存 Mock 数据在同一页面会话里用界面列表/详情复核，不要靠刷新页面后查找，因为刷新会重置内存 Mock 数据。
- 动作和结果都要留：先记录点击/填写前的关键状态，再记录操作后的页面文字、URL、截图。只截最终画面不算完整证据。
- 必须走真实用户路径，不用内部 setter 或测试专用接口制造状态。外部系统只有 MSW 这一层本来就是前端开发期的后端替身，可以用种子数据和 Mock 场景驱动，但不要绕过 UI 直接改内存对象。
- 用 `--path` 写的相对路径会相对仓库根解析；证据文件在 `cleanup` 之后必须仍然存在。

## Cleanup

验证结束后（以及每次失败尝试后）执行：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs cleanup
```

确认输出 `Stopped verification Chrome and Vite processes and removed .verify/run.`，并且 `.verify/evidence/` 里的证据文件仍在（`save`/`screenshot` 输出过路径即可核对）。不要用 `pkill`、按进程名杀进程或删整个 `.verify/` 目录。

## 随机探索（Bombadil）

需要随机探索页面、抓白屏、未捕获报错、坏路由或卡住的加载态时，改用 `.claude/skills/verify-sunshine-bombadil/SKILL.md`；运行参数与默认值看 `node web/scripts/run-bombadil.mjs --help`。

需要精确触发某个模拟失败场景（例如库存不足、地址上限）或复现固定操作路径时，仍用本技能的 `launch` / `drive` / `cleanup` 脚本。Bombadil 的细节以该技能为准。

## Helpers

- `.claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs`：本技能唯一 helper，已设可执行权限，也可用 `node` 调用。支持 `launch`、`doctor`、`cleanup` 和浏览器命令 `open`、`click`、`fill`、`select`、`press`、`wait`、`text`、`url`、`eval`、`storage`、`snapshot`、`screenshot`、`close-browser`；`node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs --help` 打印完整用法。
- `.verify/run/`：运行期状态、Vite/Chrome 日志和一次性浏览器 profile，由 `cleanup` 删除。
- `.verify/evidence/`：验证证据，由 `cleanup` 保留。
