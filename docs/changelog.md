# 变更日志

最新内容放前面；同一天合并写，聚焦具体内容，不记录过多 git 操作。

## 2026-12-10

### Mermaid 图表放大预览

- 渲染成功的 Mermaid 图表增加按钮语义、键盘打开和“点击放大”提示，点击图表或按 Enter / 空格打开原生 `dialog` 预览层。
- 预览层按可用空间把图表放大到 1.25–2 倍，并提供 50%–400% 的内部缩放、比例显示和“适应”操作；缩放时保持当前视野中心，超宽或超高图表在层内滚动。
- 预览层支持 `−/+` 按钮、`+/-/0` 快捷键和 `Ctrl/Cmd + 滚轮` 缩放；关闭按钮、遮罩点击和 `Esc` 均可关闭，并把焦点还给原图、解除背景滚动锁。
- `assets/css/markdown.css` 增加预览层、缩放工具栏、主题适配和移动端样式，`assets/js/mermaid.js` 增加对话框创建、图表尺寸计算、缩放状态和可访问性处理。
- `npm run test:mermaid` 扩展到 9 篇文章共 59 个图表，覆盖放大比例、内部缩放、适应恢复、按钮语义、点击与键盘打开、`Esc` 和关闭按钮关闭、焦点恢复、滚动锁恢复及主题切换重绘。
- √ `npm run build` 与 `npm run test:mermaid` 通过；桌面 1280px 和移动 390px 的放大层及连续缩放截图完成视觉验收。

### 验证输出状态前缀

- 新增 `scripts/test-reporter.mjs`，为核心内容、图片、Markdown、图片策略、主题、Mermaid 和输出校验脚本提供统一的 `✅` 成功前缀。
- 使用共享注册函数让依赖断言抛错的测试在非零退出时输出 `❌` 失败前缀，并保留 Node 原始错误堆栈。
- 已运行 `validate:content`、`test:first-image`、`test:post-assets`、`test:markdown`、`test:image-policy`、`test:theme` 和 `test:mermaid`，确认成功输出均带 `✅`；模拟非零退出确认失败输出带 `❌`。

## 2026-12-04

### 首页介绍区排版

- 仅调整首页顶部介绍区：左侧无衬线短标题与阅读入口、右侧最新文章、底部动态内容统计，移动端按顺序堆叠。
- 沿用现有四套主题变量，文章列表、侧栏、导航、分页和正文样式保持原布局。
- `nocturne` / `nocturne-bright` 首页标题和“最近更新”卡片标题改用主题展示衬线字体，其余主题保持无衬线。
- 侧栏 `Elsewhere` 的 Archive、RSS、Sitemap 增加 Bootstrap Icons 图标，文字和链接行为不变。
- 顶部社交链接增加 X（Twitter）入口，链接到 `https://x.com/suhan42_`，使用与 GitHub 相同的图标交互样式。
- `/works/` 增加 `Projects` 区，展示 `Typora Nocturne Theme` 外部项目；项目数据集中在 `src/_data/projects.json`。
- 页脚增加 `Nocturne Theme` 固定外部链接，主页也能看到主题来源。
- 站点默认主题改为 `nocturne-bright`，通过 `site.json` 的 `defaultTheme` 配置；用户手动选择仍优先使用本地记忆。
- 清理模板中的死分支：移除未使用的 `showRail` 布局分支，分类树计数直接渲染；保留空数据的防御判断。
- √ 构建与输出校验通过：63 篇 published、121 个 HTML 页面；四主题截图、320–1440px 头部宽度、锚点跳转、键盘焦点和移动导航通过检查。

### 文章元数据补齐与内容清点同步

- 为 `llm/大模型MoE架构.md` 和 `llm/量化、蒸馏和剪枝.md` 恢复完整 front matter，保留原 slug `moe-architecture`、`model-compression`，日期统一为 `2026-12-04`。
- 按 front matter 同步 `docs/content.md` 的 63 篇文章标题、日期、标签和状态，修正 RelayKit 等文章与文档的日期漂移。
- 两篇重写文章引用的 3 张图片已归档到 `assets/images/llm/`，正文引用改写为 `/assets/images/llm/...`。
- 重新构建站点：63 篇 published、121 个 HTML 页面。

## 2026-12-03

### RSS 与 sitemap XML 声明修复

- 删除 `src/feed.njk` 和 `src/sitemap.njk` front matter 后的空行，修复构建产物以换行开头、浏览器报 `XML declaration allowed only at the start of the document` 的问题。
- `validate:output` 新增 XML 文件头检查，要求 `feed.xml` 和 `sitemap.xml` 的 XML 声明必须位于第一行，前面不能有空白或 BOM。

### Works 作品集入口

- 顶部导航新增 `Works`，连接站内 `/works/`，桌面和移动导航继续共用 `src/_data/site.json` 的同一份配置。
- 导航按内容分类与站点功能分组，`ACGN` 与 `Works` 之间加入数据驱动的分隔线，移动菜单同步使用断线分隔。
- 新增 `src/content/pages/works.html`，直接读取 `custom-pages.json` 渲染 Divergence Meter 和 Happy New Year 两件现有作品，不维护第二份作品元数据。
- 新增作品索引的响应式布局：桌面双列、窄屏单列，作品卡沿用右侧栏的印章和主题材质色。
- 验证结果：`validate:content` 通过 63 个文件，`build` 生成 111 个模板文件、121 个 HTML 页面，`validate:output` 链接和资源完整。

### 分类调整与新增文章

- `flowchart` 子分类更名为 `design`：目录 `src/content/posts/flowchart/` 改为 `src/content/posts/design/`，`category-labels.json` 展示名改为“设计”，程序流程图图片命名空间从 `assets/images/flowchart/` 迁到 `assets/images/design/`，正文 9 处引用同步改写。
- 新增 `ai` 子分类：目录 `src/content/posts/ai/`，展示名“AI”，《RelayKit》归入该分类。
- 新增《权限模型：从ACL到RBAC、ABAC、PBAC，到权限设计落地》，slug `permission-model`，父分类 `it`、子分类 `design`，标签 `security`；正文含 Nunjucks 敏感文本，front matter 使用 `templateEngineOverride: md`。
- 新增《RelayKit：Go 模块在四种LLM大模型协议间完成请求、响应与流式转换》，slug `relaykit`，父分类 `it`、子分类 `ai`，标签 `llm`；文末许可证链接改为 new-api 固定 commit 地址，避免 `../LICENSE` 造成输出断链。
- 内容清点同步 `成本.md` 的父分类现状 `essay`。
- 验证结果：`validate:content` 通过 63 个文件，`build` 生成 110 个模板文件、120 个 HTML 页面，`validate:output` 通过 63 篇 published、40 个页面包含 Shiki 代码块，sitemap 98 个 URL。

### Mermaid 图表渲染

- 新增 `scripts/markdown-it-mermaid.mjs`，把 `mermaid` 围栏代码块输出为 `.mermaid` 容器，不再走 Shiki 代码高亮。
- 引入 `mermaid@12.4.1` 为开发依赖，并把 ESM 入口和分块运行时复制到 `assets/vendor/mermaid/`；普通页面不加载，只有含图表的文章按需加载。
- 新增 `assets/js/mermaid.js`，按 `data-theme` 的明暗 scheme 初始化图表，切换明暗 scheme 后自动重绘；`assets/css/markdown.css` 增加图表容器和窄屏横向滚动样式。
- 新增 `npm run test:mermaid`，用 Playwright Chromium 验证 SVG 渲染、语法错误和主题切换；7 篇含 Mermaid 的文章共 47 个图全部通过。
- 文档同步：README、AGENTS、architecture、operations 更新 Mermaid 写作方式、vendor 边界和发布命令。

### 开发依赖升级

- `ws` 从 8.22.1 升到 8.23.1，修复 `npm audit` 报出的 WebSocket 内存耗尽 DoS 告警；当前 `npm audit` 为 0 漏洞。

## 2026-11-19

### 文档收敛

- 活动文档从 7 份收敛为 4 份：`architecture.md`、`content.md`、`operations.md`、`changelog.md`。
- `target-architecture.md` 合并为当前架构文档 `architecture.md`；`content-inventory.md` 与 `legacy-url-map.md` 合并为 `content.md`。
- 从 `release-checklist.md` 和 `migration-plan.md` 提炼当前构建、发布、验收和回滚流程到 `operations.md`。
- `migration-plan.md`、`release-checklist.md`、`markdown代码块渲染分析.md`、`legacy-url-map.md` 移入 `docs/archive/2026-11-migration/`，保留迁移期原始记录。
- AGENTS、README、归档索引和迁移前分析中的文档链接同步更新。

### 未使用 vendor 清理

- 删除未被基础模板、CSS 或 JS 引用的 `assets/vendor/bootstrap/`、`assets/vendor/hc-mobile-nav/` 和根目录 `assets/vendor/jquery-1.11.0.min.js`。
- 保留仍在使用的 `assets/vendor/bootstrap-icons/` 和 `assets/vendor/katex/`。
- 删除未加载的旧前端文件 `assets/css/variables.css`、`assets/css/change_colour.css`、`assets/css/me.css` 和 `assets/js/me.js`。
- `views/fireworks2.html` 明确标记为已退役，不建立旧 URL 跳转。

### 微信小程序图片补齐

- `微信小程序.md` 的 4 张 `imgs-vxp` 本地示意图已补齐并归档到 `assets/images/wechat-miniprogram/`，正文引用恢复为站点绝对路径。
- 将 `渲染层&逻辑层.png` 重命名为 `渲染层与逻辑层.png`，避免文件名中的 `&` 在 HTML URL 中变成 `&amp;` 后导致输出校验断链。

## 2026-11-18

### 批量导入 47 篇笔记

- 子分类改为 front matter 的 `subcategory` 显式声明英文 id，目录名必须与 id 一致；`数据库`、`运筹学` 目录已改名为 `database`、`operations-research`，中文只作为 `category-labels.json` 的展示名。
- 图片命名空间优先使用 `subcategory`，其次回退到合法目录名和 front matter `slug`；已有绝对路径图片不强制搬迁。
- 内容校验新增规则：子目录文章必须声明 `subcategory` 且与目录一致，根目录文章不能声明；`test-post-assets` 覆盖 front matter 覆盖目录推断的场景。
- `src/content/posts/` 新增 47 篇 Markdown 笔记，统一补齐 `title`、`date`、`slug`、`category`、`tags`、`summary` 和 `status`，父分类均为 `it`，发布日期统一为 `2026-11-18`。
- 新增内容覆盖 LLM、RAG、数据库、运筹学、Python、Git、Linux、Markdown 和微信小程序；47 个 slug 全部唯一，文章页、IT 分类页、首页分页和搜索索引均已生成。
- 52 张源图片通过 `assets:sync --write` 迁移到 `assets/images/<slug>/` 并改写正文；RAG 两篇文章共用的 3 张图片统一归档到 `assets/images/rag/`，避免同一源图被规划到两个目录。
- `src/content/posts/AGENTS.md` 是目录级协作说明，不是文章；`validate:content`、构建图片规划、迁移脚本和 Eleventy 构建统一跳过该文件。
- `微信小程序.md` 的 4 张 `imgs-vxp` 图片在仓库和 git 历史中均不存在，正文引用暂以 HTML 注释保留，页面先发布文字内容；待补图后恢复引用。
- `微信小程序.md`、`Dify.md` 和 `shell脚本.md` 含 `{{ ... }}`、`{# ... }` 等 Nunjucks 敏感文本，front matter 增加 `templateEngineOverride: md`，避免正文被模板引擎解析。
- 旧 `关于Git使用.html` 跳转改到 `/posts/git-usage/`；已删除且无等价文章的 `MySQL自查表.html` 回退到 `/categories/it/`，两处内部链接同步修正。
- `程序流程图` 恢复为 `flowchart` 子分类：文章移入 `flowchart/`，front matter 增加 `subcategory: flowchart`，`category-labels.json` 显示“程序流程图”。
- `程序流程图` 的 9 张图片从 `assets/images/lct/` 迁移到 `assets/images/flowchart/`，正文中的 9 处绝对路径同步改写。
- CSDN、CNBlogs、SegmentFault 图床会按 Referer 拒绝站外请求；新增 `scripts/remote-image-policy.mjs`，在 HTML 输出阶段只给已知防盗链图床补 `referrerpolicy="no-referrer"`，其他图床和本地图片不受影响。
- 新增 `npm run test:image-policy`，覆盖 CSDN、CNBlogs、SegmentFault 主机识别、已有 `referrerpolicy` 保留、Runoob 和本地图片不注入。
- 标签从 86 个细碎标签收敛为 18 个受控标签：`llm`、`agent`、`rag`、`prompt`、`database`、`linux`、`git`、`markdown`、`python`、`operations-research`、`security`、`workflow`、`static-site`、`wechat`、`c`、`cpp`、`essay`、`game`；Docker 和程序流程图保留空标签，由子分类负责归类。
- 验证结果：`validate:content` 通过 61 个文件，`build` 生成 107 个模板文件和 117 个 HTML 页面，`validate:output` 通过 61 篇 published、95 个 sitemap URL；`test:post-assets`、`test:markdown`、`test:first-image`、`test:image-policy` 通过。
- 内容清点表更新为当前 61 篇 published、18 个标签页、10 个子分类；`database`、`operations-research`、`flowchart`、`llm`、`rag` 等均已生成分类页。

### CSS Box 特殊页退役

- 删除 `src/content/custom/box.html`、`assets/css/box.css` 和仅供该页使用的 `assets/images/box/` 图片资源。
- 从 `custom-pages.json` 删除 CSS Box 的 Works 卡片，右侧 Works 当前保留 Divergence Meter 和 Happy New Year 两项。
- 移除 `views/box.html` 的旧跳转映射，旧地址按退役记录处理。
- README、AGENTS、目标架构、内容清点表、发布清单和旧 URL 清单同步更新。

### 测试草稿退役

- 删除 `src/content/posts/test.md` 及构建产物 `site/posts/photo-test/`，旧 `htmls/test.html` 保留回首页的兼容跳转。
- 内容清点表移除测试草稿并更新为当前 16 篇 published、0 篇 draft、5 个目录子分类和 26 个标签页。
- 发布清单和迁移计划中的 draft/test 描述同步更新。

### 首页分页数量

- 首页每页文章数量从 5 调整为 10，当前首页展示 10 篇、`/page/2/` 展示剩余 6 篇。
- 分页页数随文章总数自动重算，`/page/3/`、`/page/4/` 当前不再生成；旧分页地址会生成静态回退页到 `/page/2/`，未来页码恢复时生成脚本会跳过真实页面。

## 2026-11-13

### 文章图片归档与自动同步

- 明确源图片的规范归档位置是 `assets/images/<命名空间>/<文件名>`，迁移顺序为复制、改写正文与 `cover`、校验写入、删除源图。
- 明确相对图片只能位于当前文章目录内；`../` 或跨文章目录引用必须明文报错，不自动猜测共享图片。
- 新增 `npm run assets:sync` 全量幂等同步入口，默认预览，传 `--write` 执行源文件迁移；`prebuild` 和 `preserve` 已接入，`build` / `serve` 启动前自动执行。
- 迁移脚本的图片边界从整个 `src/content/posts` 收紧到当前文章目录，跨文章目录的 `../` 引用会明确报错并保持源文件不变。
- 迁移脚本同时支持 `--all` 全量扫描，单篇文章仍可用 `assets:migrate -- <文章或目录>` 处理。
- 《程序流程图》的 9 张源图片已实际迁移到 `assets/images/lct/`，Markdown 改写为 `/assets/images/lct/...`，文章目录中的源图已删除。
- README、AGENTS、目标架构和发布清单同步更新，避免把虚拟输出误写成源文件已完成迁移。

### 构建期文章图片自动处理

- 新增 `scripts/post-assets.mjs`，构建时扫描文章内的相对图片，按命名空间规划到 `site/assets/images/<命名空间>/<文件名>`，并在渲染内存中改写为 `/assets/images/...`，不修改源 Markdown 或文章型 HTML。
- Eleventy 配置接入图片透传复制和正文预处理器，覆盖正文图片与 front matter `cover`；首页卡片通过 `postCoverUrl` 同步解析相对封面。
- 图片命名空间优先使用合法子分类目录名；中文等非 slug 目录作为文章资源包，回退到 front matter `slug`，不再误生成中文子分类页。
- `validate:content` 允许文章目录内真实存在的 `./` 和 `.\` 相对图片，同时继续拦截 `../`、相对指向 `assets/images`、缺失文件、未知扩展名、引用式图片和相对 `srcset`。
- 新增 `npm run test:post-assets`，覆盖根目录文章、子分类、资源包目录、反斜杠路径、相对 cover、命名空间回退、目标冲突、缺失文件、CLI 全量迁移幂等和跨目录拒绝。
- 手动迁移脚本改为复用同一套子分类判断，避免与构建期命名空间规则分叉；`assets:migrate` 继续保留用于指定单篇文章或目录的场景。

### 首页文章卡封面

- 移除首页文章卡封面的左侧帘幕裁切，封面默认按媒体框比例展示；悬停和键盘聚焦仍会让媒体框轻微加宽，但不再增加横向裁切或放大图片。
- 同步清理窄屏和减少动态效果模式中已失效的 `clip-path`、`transform` 覆盖，避免同一封面在不同输入方式下显示不一致。

### 程序流程图

- `程序流程图.md` 移入合法 slug 目录 `src/content/posts/flowchart/`，生成子分类页 `/categories/it/flowchart/`，文章仍使用 slug `lct`、父分类 `it`。
- 新增 `src/_data/category-labels.json`，把 `it.flowchart` 映射为“程序流程图”；子分类页标题、分类树、文章卡片和文章页分类链接显示中文名，URL 保持英文 slug。
- 9 张本地图片已归档到 `assets/images/lct/`，正文和首页卡片使用 `/assets/images/lct/...`。

## 2026-11-11

### 文章图片迁移脚本

- 新增 `scripts/migrate-post-assets.mjs` 和 `npm run assets:migrate`，用于把旧文章旁边的相对图片迁移到 `assets/images/<子分类>/<文件名>` 并改写为站点绝对路径。
- 脚本默认 dry-run，`--write` 时先复制图片、改写文章并校验，最后才删除源文件；跳过代码块、行内代码、外链、data URL 和已经是 `/assets/images/...` 的引用，目标文件内容不同时 fail-fast，不覆盖用户资源；复制或改写失败会自动回滚，成功后清理系统临时目录里的迁移日志。
- 同时处理 Markdown 图片、HTML `<img src>` 和 front matter `cover`；目标图片直接放在 `assets/images/<子分类>/` 下，不再保留源目录层级，根目录文章使用 front matter `slug` 作为命名空间。
- 图片语法解析抽到 `scripts/image-references.mjs`，Markdown 代码块和行内代码边界由 markdown-it token 计算，迁移脚本和内容校验复用同一套 HTML 注释及 `pre/code/script/style` 保护规则。
- `validate:content` 增加正文图片路径检查：Markdown 图片和 HTML `<img src>` 必须是 `/assets/images/...` 或显式外链，相对路径、反斜杠和包含 `..` 的路径会报错。
- 迁移脚本拒绝“相对路径直接指向 assets/images”的写法，要求改用 `/assets/images/...`；内容校验先放行外链，再只对本地路径检查 `..`，避免误杀带 `..` 的远程 URL。
- 迁移脚本遇到冲突时只输出冲突来源、目标和可选处理方式，不自动改名、移动或覆盖；覆盖两个源图撞同一目标、同一源图被规划到两个目标、目标文件已存在且内容不同三种情况。
- 图片地址协议收紧为 HTTP/HTTPS、`data:`、`blob:` 和协议相对地址；`cover` 同步检查 `..` 与反斜杠；引用式图片和相对 `srcset` 改为 fail-closed，校验和迁移都会直接报“暂不支持”，不再静默放过。
- `docker` 目录的两张安装截图已迁移到 `assets/images/docker/`，`Docker自定义安装.md` 的引用同步改为 `/assets/images/docker/...`；迁移脚本默认扁平存放，不再保留 `imgs-*` 子目录。
- README 快速开始的 Node.js 版本要求从 `>=18` 修正为 `>=20`，与 `package.json` 和 AGENTS.md 对齐。

### Docker 文章接入

- `docker` 目录三篇文章补齐 front matter，使用 `2026-11-11` 作为发布日期、父分类 `it` 和 published 状态；slug 分别为 `docker-usage`、`docker-custom-install`、`docker-compose-config`。
- `Docker.md` 的 `docker ps --format "{{...}}"` 代码块用 `{% raw %}` 包裹，避免 Nunjucks 在 Markdown 渲染前解析模板变量。
- 当前 `npm run validate:content` 通过 14 个文件；`npm run build` 生成 53 个文件并生成 14 个旧 URL 跳转页，`validate:output` 通过 64 个 HTML 页面、13 篇 published，docker 文章页和 `/categories/it/docker/` 均存在。

### 目录型子分类与分类文件夹树

- `src/content/posts/` 的第一层目录名成为子分类 slug，front matter 的 `category` 继续表示父分类；例如 `git/关于Git使用.md` 输出 `/categories/it/git/`。
- 文章、分类和标签集合改为递归扫描 `src/content/posts/**/*.md` 与 `**/*.html`，根目录文章仍可正常使用。
- 分类页左侧新增文件夹树，当前父分类自动展开目录派生的子分类并高亮当前项，其他父分类保持收起；窄屏时树移动到正文上方。
- 文章卡片和文章页的分类链接优先指向所属子分类页；sitemap 同步父分类和子分类 URL。
- 内容校验增加目录 slug、单层目录、子分类目录与父分类一致性检查，同一目录混用不同父分类会 fail-fast。
- 视觉沿用站点既有 beUI 式低噪音层级、细边框和留白，不引入第三方组件或前端依赖；beUI 在线页面本次网络不可达，未新增外部素材。

### 审查修正

- 图片保护改为由 markdown-it token 计算代码块和行内代码范围，覆盖缩进代码块、嵌套围栏和双反引号行内代码，避免内容校验误报和迁移脚本改到示例。
- 修复 `rewriteImageReferences` 复用旧保护范围的问题：Markdown 图片改写会改变正文长度，HTML `<img src>` 改写改为基于上一轮结果重新计算代码块边界，避免代码示例被误改。
- 分类文件夹树的父分类计数改用文章数，不再显示子分类数；当前父分类和子分类链接补 `aria-current="page"`。
- 三篇 Docker 文章修正安装示例占位、复制残留、CVE 严重级别、截图 alt 和 `--profile` 拼写；日期统一按 front matter 的 `2026-11-11` 生效，不再单独标注待确认。
- 文章页标题规则确定为：页面标题始终取 front matter 的 `title`，由布局统一渲染；正文 H1/H2 都只是内容标题，允许重复使用 H1，不接管页面标题；正文首个 H1 与 `title` 同名时目录不再重复插入标题项。Docker 三篇保留正文 H1。
- 迁移脚本改为复制—改写—校验—删除四阶段；失败自动恢复文章并删除本次新建的图片，源文件清理失败时保留日志并返回非零。
- 发布清单的 HTML 页面快照改回 57，归档年份统计改为 2023 年 9 篇、2026 年 4 篇。

## 2026-11-10

### 首页首图封面与卡片改版

- 首页文章卡片改为自动读取构建后正文的第一张真实 `<img>`，front matter `cover` 保留为显式覆盖；无图文章不渲染图片位，只输出纯文字卡。
- 修复旧卡片模板误读 `post.cover` 导致 front matter 封面不生效的问题，统一改读 `post.data.cover`。
- 卡片改为等高网格，有图和无图卡片外框尺寸一致；取消首条放大主卡和阅读入口箭头，收紧图片宽度、字号与间距。
- 新增 `firstImage` 过滤器，只匹配已渲染 HTML 的 `<img src>`，会跳过注释、`data:` / `blob:` 地址；代码块中的图片示例不会被误判。
- 有图卡片增加 CSS-only 左侧帘幕揭示：图片默认只露出一部分，hover 或键盘聚焦时用 `clip-path` 展开为完整缩略图；图片框同时变宽，正文右移，缩略图独立放大到 `1.18` 并允许轻微溢出原框。减少动态效果模式取消过渡和整卡缩放，但保留图片的即时放大状态。
- hover 揭示不再依赖主指针的 `hover` / `pointer` 媒体特性，兼容触摸屏笔记本；三份 CSS 的版本参数改由内容哈希生成，避免忘记手工升级缓存版本。
- 首图提取逻辑拆到 `scripts/first-image.mjs`，新增 `npm run test:first-image` 覆盖正常首图、注释、代码文本、data/blob 和属性边界。
- 卡片间距从 16px 调到 20px，窄屏为 18px；减少动态效果模式只保留图片放大，不再改变图片框宽度和正文位置。
- 揭示动画参考 Aceternity UI 的 Direction Aware Hover 与 Hover Image Links，只借鉴“图片随交互出现”的行为，不引入 React、Motion 或新依赖。
- 卡片组件同时复用于分类页和标签页，这些列表也会自动使用正文首图和同一套图文卡样式。
- 视觉参考 beUI 的深色留白、细边框和层级，以及 ExpoKit 的紧凑卡片栅格；RareUI 访问被 Vercel 安全检查拦截，未作为实证依据。

### 文档对账与当前状态收口

- 按仓库实际状态重写 `README.md` 的当前状态：迁移已完成并上线，`main` 承载源码和 `site/`，`gh-pages` 承载发布产物。
- 更新 `docs/migration-plan.md`：P5 改为收尾中，补充旧链路清理、`site/` 与 `gh-pages` 一致性、线上抽查和剩余收尾项。
- 更新 `docs/release-checklist.md`：回填旧脚本删除、`node_modules` 退出跟踪、Pages 发布行为等状态；保留日期、受控分类/标签、人工视觉验收和提交确认等未完成项。
- 重写 `docs/legacy-url-map.md`：记录 14 个已生成跳转页和 `views/fireworks2.html` 的待确认状态。
- 重写 `docs/content-inventory.md`：改为当前 `src/content/posts/` 和 `src/content/custom/` 的实际清单，历史 P0 快照只保留在 git 历史和 `pre-eleventy-migration` 标签。
- 修正 `docs/target-architecture.md`：按实际目录更新文件树、`.nojekyll` 位置、集合名称和依赖说明，移除不存在的 `.eleventyignore`、`.editorconfig` 和根目录 `.nojekyll` 描述。
- 当前验证：`validate:content` 通过 10 个文件，`validate:output` 通过 55 个 HTML 页面；`site/` 177 个跟踪文件，`gh-pages` 与 `main` 中 `site/` 子树一致。
- 当前待确认：父分类/标签的确认记录、`views/fireworks2.html` 的退役结论、vendor 未使用资源清理、代码高亮视觉验收。
- `validate:output` 改为从 `src/content/posts/` 的 front matter 动态读取 published/draft，移除写死的 10 篇和 `photo-test` 文件名；新增共享 `scripts/front-matter.mjs`。
- 新增 `src/_data/themes.json` 作为主题名称、标签、theme-color 和系统默认主题的唯一来源；菜单、首帧脚本和 `theme.js` 都从该文件读取。
- 新增 `scripts/test-markdown.mjs` 和 `npm run test:markdown`，覆盖自定义 Markdown 规则及代码保护边界，共 12 项 fixture。
- 输出校验补充相对路径资源和 `node_modules` 属性检查；front matter 结束标记改为只匹配独立一行；主题变量拆到 `assets/css/themes.css` 并增加 `npm run test:theme`。
- KaTeX 字体精简为 20 个 woff2，移除 40 个 woff/ttf 文件和 CSS 回退；发布资源从 181 个降到 141 个，`site/` 当前共 201 个文件。
- `scripts/prune-katex-fonts.mjs` 改为先校验 CSS 回退是否摘净再删除字体文件：正则不匹配时 fail-fast 退出并保留字体，避免留下指向已删文件的 404 引用。
- 发布命令链补上 `test:markdown` 和 `test:theme`，`AGENTS.md`、`README.md`、`docs/release-checklist.md`、`docs/target-architecture.md`、`docs/migration-plan.md` 同步。
- `README.md` 的样式说明更新为 `themes.css` / `main.css` / `markdown.css` 三份加载，并清理发布命令块里的多余空行。
- 将 Markdown 正文、代码块、数学公式、表格和 Callouts 从 `main.css` 拆到 `assets/css/markdown.css`，页面按主题变量、基础组件、内容层顺序加载。
- Nocturne 和 Nocturne Bright 的主要正文排版对齐 paper：`17px`、`400` 字重、`1.75` 行高，`strong` 对齐 `700`。
- 新增 `docs/markdown代码块渲染分析.md`：确定 Shiki 4.6.0 直接接管 markdown-it 的方案，记录 Node >=20 与 markdown-it 15 的版本冲突、markdown-it 15 / Eleventy 4 canary 的升级风险、直接接入方式、Node 18 回退到 Shiki 3.3.0 的路径，以及 Typora 仅作为视觉参考的边界。
- 新增 `docs/archive/` 归档目录，将迁移前的 `docs/current-analysis.md` 移入 `docs/archive/2026-11-migration/`；活动文档继续保留在 `docs/` 根目录。

### Node 版本与旧高亮资源清理

- `package.json` 和 `package-lock.json` 根包新增 `engines.node >=20`；README、AGENTS.md、迁移计划和发布清单同步最低版本要求。
- 删除 `assets/vendor/highlight-github.css`，并从 `src/_includes/layouts/base.njk` 移除引用；重建 `site/` 后不再发布旧样式文件。
- 安装 `shiki@4.6.0` 和 `@shikijs/transformers@4.6.0`，在 `eleventy.config.js` 直接接管 markdown-it 的 `highlight`，使用 `github-light` / `github-dark` 双主题、`bundledLanguages` 全语言集、统一小写语言名和行号。
- 重建 `site/` 后代码块输出 `<pre class="shiki">`，行号和主题变量已生成；日志不再出现 SQL/SHELL 未知语言警告。
- Playwright 检查通过：C 自查表和 MySQL 自查表在 `night` / `paper` / `nocturne` / `nocturne-bright` 四套主题下 token、背景和行号正常，390px 下代码块内部横向滚动正常；MySQL 文章长 URL 的页面横向溢出为既有正文问题，已单独记录。

### 四套站点主题

- 保留原有 `night` 夜航深色和 `paper` 纸墨浅色，不覆盖旧色板。
- 新增 `nocturne` 和 `nocturne-bright` 两套主题，分别接入 Nocturne 深色和 Nocturne Bright 浅色的字体栈、背景、表面、正文、标题分级色、链接、下划线、强调、行内代码、引用、表格、列表、分隔线、图片和标记色。
- 主题入口从单按钮改为原生 `details` 菜单，支持四套主题选择、localStorage 持久化、系统主题跟随、外部点击关闭和 Esc 关闭。
- `theme-color`、Works 印章强调色和 Shiki 代码块背景/行号选择器同步覆盖四套主题。
- 链接下划线和 `==` 高亮按主题使用独立强调色：夜航蓝、纸墨棕、Nocturne 紫、Nocturne Bright 紫。

### Markdown 行内高亮

- 在 `eleventy.config.js` 接入 `scripts/markdown-it-mark.mjs`，支持 `==文字==` 生成 `<mark>`，不新增第三方依赖。
- 规则支持嵌套强调和连续高亮，并避免把普通 `==` 比较表达式误判为高亮。
- `night` / `paper` 增加高对比度 `<mark>` 样式，Nocturne 两套主题使用紫色高亮；高亮文字加粗并支持多行克隆背景。
- 新增 `typora手册.md`，修正 `mrakdown` 标签拼写、补充正式摘要并清理行尾空格；当前 published 文章为 10 篇，标签页为 21 个。

### KaTeX 数学公式

- 安装 `katex@0.19.1`，在 `eleventy.config.js` 接入 `scripts/markdown-it-katex.mjs`，支持行内 `$...$` 和块级 `$$...$$`。
- 公式在构建期生成 KaTeX HTML，不依赖 MathJax 客户端脚本；无效公式会显示错误标记并由输出校验拦截。
- 将 KaTeX 样式和字体复制到 `assets/vendor/katex/`，页面只引用站点本地资源，不引用 `node_modules`。

### Typora 上下标

- 新增 `scripts/markdown-it-subsup.mjs`，支持 `H~2~O` 下标和 `y^2^=4` 上标。
- 单字符 `~` / `^` 走上下标规则，双 `~~` 继续交给删除线；行内代码和 KaTeX 公式不会被误处理。

### GitHub/Typora Callouts

- 新增 `scripts/markdown-it-github-alerts.mjs`，把 `> [!NOTE]`、`> [!TIP]`、`> [!IMPORTANT]`、`> [!WARNING]`、`> [!CAUTION]` 转成 callout。
- 五种 callout 使用高饱和语义色作为标题、图标和左边框颜色，并增加 Bootstrap Icons 图标。
- 文章源里的 callout marker 会在构建时移除，不再显示为字面量 `[!NOTE]`。

### 发布链路修正

- 确认 GitHub Pages 构建失败的原因是发布源指向 `main` 根目录，内置 Jekyll 扫描到 `src/archive.njk` 后按 Liquid 解析 Nunjucks 语法并报错。
- 创建并推送 `gh-pages` 分支，由 `site/` 子树生成；分支根目录直接包含 `index.html`、`.nojekyll` 和完整静态产物。
- 更新发布文档：GitHub Pages 发布源固定为 `gh-pages` 根目录，后续人工构建、提交并推送 `main` 后，用 `npm run publish:pages` 同步发布产物。
- 补充发布源决策：记录 `main`、`gh-pages`、Pages 设置和构建分支的职责边界，并写明 Actions、`main` 的 `/docs`、根目录直出等替代方案不采用的原因。
- 新增 `scripts/publish-pages.mjs` 和 npm 发布脚本：发布前检查 `main` 分支、`site/` 提交状态、必需产物和远端配置，默认只检查，确认后才推送 `gh-pages`。
- 当时本地验证通过：内容校验 10 个文件、构建 44 个输出文件、输出校验 55 个 HTML 页面。

## 2026-11-09

### 站点视觉重做

- 重写 `assets/css/main.css`，建立 `night` 夜航深色和 `paper` 纸墨浅色两套主题变量，统一卡片、侧栏、分页、文章阅读线、表格和代码块的表面、边框与文字层级。
- `base.njk` 增加首帧主题恢复和 `theme-color`，没有保存值时跟随系统配色；新增 `assets/js/theme.js`，负责手动切换、持久化、系统偏好变化和无障碍标签。
- 首页重构为 hero 和 Latest 两个主分区；Works 移入右侧栏做三行毛玻璃索引，works 元数据集中到 `src/_data/custom-pages.json`，首页和侧栏共用同一份数据。
- Works 右栏索引保持约 192px 高，使用半透明表面、毛玻璃、材质色印章、hover 边框和箭头滑入；主内容不再被 Works 大卡片截断。
- 站点品牌标记从文字 `S` 换回旧头像 `assets/images/suhan.png`，保留 28px、8px 圆角和 `-4deg` 旋转；主站 header 与 CSS Box 独立页头保持一致。
- header 改为低噪音桌面导航、主题按钮和原生 `details` 移动菜单，移除基础页面对 Bootstrap、jQuery 和 hc-mobile-nav 的运行时依赖。
- 文章页、分类页、标签页、归档页、关于页和 404 页统一到新的阅读线与卡片体系，导航支持首页分页、分类页和文章所属分类高亮。
- 文章页新增自动目录：`withToc` 过滤器读取渲染后的正文标题，给 `h1` 到 `h6` 补齐唯一 id，并在左侧生成粘性目录；移动端默认折叠在正文上方，重复标题自动追加数字后缀。
- 调整目录版式：桌面端目录贴到内容区左侧，文章阅读线保持居中；参考 beUI 和 ExpoKit 的侧栏处理，隐藏默认滚动条并改为悬浮时出现的 4px 细条，同时增加目录展开动效、目录项悬浮位移和当前章节高亮。
- 目录收起改为侧栏整列收起：正文从 880px 扩展到 1000px 并重新居中，左侧只保留贴边目录入口；收起图标改为双箭头，桌面端左右旋转、移动端上下旋转。
- 修复 Works 三个独立页面：Divergence Meter 改用绝对资源路径、预加载辉光管图片并支持手机端两行缩放；Happy New Year 移除失效的外部图片和音频，改成本地程序化烟花粒子；CSS Box 移除与新站冲突的旧全局皮肤和导航，换成轻量页头与纸墨阅读底。
- 摘要改为可选：`excerpt` 过滤器从正文第一段生成展示摘要，文章卡、RSS 和搜索索引统一使用同一兜底逻辑。
- 修复文章页 layout 缺少 `base.njk` 导致的正文片段输出、`simple-page` 标题样式误伤文章卡、归档年份间距过紧、文章卡分类链接被整卡遮罩截获等问题。
- 启用 Nunjucks `trimBlocks` 和 `lstripBlocks`，消除构建产物中的行尾空格；`package.json` 声明 `type: module`，消除 Eleventy 配置的模块类型告警。
- 验证通过：`npm run validate:content`、`npm run build`、`npm run validate:output`、`git diff --check`；Playwright 覆盖 1440px 双主题、文章页、归档页、分类页、768px 和 390px 移动端，无控制台错误和失败请求。

## 2026-11-06

### 迁移分支 `migration/eleventy-v1`

#### P0：基线与回滚边界

- 确认工作区干净，记录迁移前 HEAD `b087a02881f379331e4c64ae0e682a43eb8edf8e`。
- 创建本地备份标签 `pre-eleventy-migration`。
- 创建迁移分支 `migration/eleventy-v1`。
- 清点 13 个首页内容对象（10 个 `posts/` 内容源 + 3 个硬编码自定义页）。
- 建立 13 个旧 URL 的迁移策略表和 `views/fireworks2.html` 的待确认记录。
- 创建 [release-checklist.md](archive/2026-11-migration/release-checklist.md)，从 P0 到 P5 的验收清单。

#### P1：内容正式化

- 九篇 Markdown 文章补齐 front matter：`title`、`date`、`slug`、`category`、`tags`、`summary`、`status`。
- `test.md` 标记为 draft。
- 英文随笔归类为 `essay` 分类。
- `关于Git使用.md` 五处 Windows 反斜杠图片路径改为站点绝对路径。
- `test.md` 图片路径从 `../images/` 改为 `/assets/images/`。
- 《白色相簿2》HTML 文章补齐 front matter，正文保持 HTML 不转 Markdown。
- 《白色相簿2》正文图片和 `../text/` 引用路径改为 `/assets/images/` 和 `/assets/text/`。

#### P2：Eleventy 骨架

- 安装 `@11ty/eleventy@^3.1.8` 为 devDependency。
- 创建 `eleventy.config.js`：输入 `src/`，输出 `site/`。
- 创建 `src/_data/site.json`、`src/content/posts/posts.11tydata.json`。
- 10 个文章源从 `posts/` 用 `git mv` 迁移到 `src/content/posts/`。
- 创建 `scripts/validate-content.mjs` 内容校验脚本。
- 复制 `css/`、`images/`、`vendor/` 到 `assets/` 对应目录。
- 复制 highlight.js 样式到 `assets/vendor/highlight-github.css`，消除对 `node_modules` 的站点引用。
- 创建 `base.njk` 和 `post.njk` 最小模板。
- `package.json` 新增 `validate:content`、`clean`、`build`、`serve` 脚本。
- 首次构建通过：10 个文章页，79 个静态资源文件。
- 创建 `.gitignore`，阻止 `node_modules/` 和 `site/` 被提交。
- 创建 `.gitattributes`，统一文本文件 LF 提交格式。
- `node_modules` 从 git 索引移除（1320 个文件），本地保留。

#### P3：页面模板与视觉迁移

- 新增 `src/index.njk` 首页模板，使用 Eleventy pagination 每页 5 篇，第 1 页输出 `/`，后续页输出 `/page/N/`。
- `eleventy.config.js` 新增 `dateDisplay` 过滤器和 `publishedPosts`、`categories`、`allTags` 三个 collection，draft 文章不进入首页集合。
- 新增 partials：`site-header.njk`、`site-footer.njk`、`sidebar.njk`、`post-card.njk`、`pagination.njk`，header 和 footer 只维护一份。
- 完善 `post.njk` 文章页 layout，渲染标题、日期、分类和正文。
- About 页迁移为 `src/content/pages/about.html`，输出 `/about/`。
- 三个自定义页迁入 `src/content/custom/`：divergence 输出 `/custom/divergence-meter/`，box 输出 `/custom/css-box/`，fireworks 输出 `/custom/happy-new-year/`。
- divergence 独立资源（样式、脚本、数字图片）迁至 `assets/custom/divergence-meter/`。
- css-box 页面的旧相对路径统一改为 `/assets/` 站点绝对路径，消除新路由下的 404。
- 复制 `js/` 到 `assets/js/`（`site.js`、`me.js`），静态资源统一由 `assets/` 提供。
- 构建通过：16 个页面 + 97 个静态资源文件。
- 过程中修复：pagination 集合引用需用 `collections.publishedPosts`；collection 不能互相引用，`categories` 和 `allTags` 用同样过滤逻辑独立派生；`layout: none` 不是合法值，自定义页不写 layout。

#### 文档

- 重写 `README.md` 为完整总资料：项目定位、快速开始、项目结构、写作流程、路由规则、构建发布和文档索引。
- 更新 `AGENTS.md`：把文档更新规则从"主动判断"改为"必须同步更新 changelog 并检查相关文档"，禁止推迟到提交确认时集中补做。

#### P4：站点能力补齐

- 新增 `/archive/` 归档页，`groupByYear` 过滤器按年份分组，published 文章按时间倒序列出。
- 新增 `/categories/{category}/` 分类页，从 categories collection 遍历生成 acgn、essay、it 三个页面。
- 新增 `/tags/{tag}/` 标签页，从 allTags collection 生成 20 个标签页面。
- 新增 `/404.html` 页面，继承站点骨架。
- 新增 `/feed.xml` RSS，9 篇 published 文章，含标题、链接、RFC 822 日期、摘要和分类。
- 新增 `/sitemap.xml`，35 个 URL，含首页、about、archive、全部分类、全部标签和文章页。
- 新增 `/data/search-index.json`，9 篇 published 文章的标题、URL、日期、分类、标签和摘要，draft 已排除。
- 文章页和聚合页加入基础 SEO：页面 title 组合站点名。
- 新增 `scripts/validate-output.mjs` 输出校验：死链、反斜杠路径、node_modules 引用、published 数量检查，`npm run validate:output` 通过。
- 过程中修复：搜索索引 JSON 被 Nunjucks 转义成 `&quot;`，用 `safe` 过滤器修复；css-box 页面引用旧 `main.js` 改为 `site.js`；删除 bootstrap-icons 演示页 `index.html`（207KB，引用不存在的演示资源，非运行所需）。
- 构建通过：44 个文件（41 个 HTML 页面），`npm run validate:content` 和 `npm run validate:output` 全部通过。
#### 架构决策

- 文章型 HTML 与独立型 HTML 的边界：按"是否需要进入文章集合"分类，不按文件扩展名分类。
- 文章型 HTML（WA2）放 `src/content/posts/`，要求完整 front matter。
- 独立特殊页（divergence、fireworks、box）放 `src/content/custom/`，不进文章集合，首页展示通过 `src/_data/custom-pages.json` 管理。
- 三个自定义页面（divergence、box、fireworks）全部保留首页展示资格。
- `site/` 构建产物本地验证用，暂不提交仓库。
