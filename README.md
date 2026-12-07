# AI 智汇图鉴

面向国内高校学生与开发者的 AI 选型档案。首页可以直达国内 API、编程工具和本周时事。站点使用静态 HTML、CSS、JavaScript 和 JSON，由 GitHub Pages 托管。

- [AI 智汇图鉴](https://jasonsomelike.github.io/ai-almanac/)
- [WorkBuddy 四步上手指南](https://jasonsomelike.github.io/workbuddy-guide/)

## 选型与核验

- **国内可用 API（30 秒选型）**：比较 8 家平台的输入／输出价格及币种、注册与实名、免费条件和不推荐场景，直达官方控制台与文档。模型和工具也有各自的对比页。手机宽度下按卡片阅读。
- **图鉴档案与 AI 时事**：每条标明事件日期、核验日期和来源类型。近 3 日动态以本版核验日期为基准，包含当天及之前两个自然日发生的事件。
- **核验口径**：官方发布引用发布者、模型卡或文档；独立评测引用评测方；实测整理注明项目与环境；编辑判断注明相关参考。核验日期表示该版的资料核对日期。编辑文章的事件日期是文章编目日期，遇到有确切发生日期的事件按来源列出。公开价格与可用额度以官方页面和登录后的控制台为准。
- **检索与分享**：⌘K 或 Ctrl+K 可按内容类别搜索。文章可复制深链和带来源的转发文案，浏览器后退可还原此前栏目与位置。
- **权威榜单**：7 个榜单分别说明评测范围与盲区。资源库和工具矩阵中的 WorkBuddy 席位标明邀请权益、本站维护者所得积分，并提供官网和上手指南。

## 本地预览与发布检查

在项目目录启动静态服务，例如 `python -m http.server 4173 --bind 127.0.0.1`，然后打开 `http://127.0.0.1:4173/`。

使用支持内置 `fetch` 的 Node.js 运行：

```sh
node scripts/verify-almanac.mjs
node scripts/verify-almanac.mjs --check-links
```

默认检查 JSON、必填字段、关联 ID、日期、利益披露、静态统计和缓存版本。外链模式并发检查去重链接，HEAD 失败后使用 GET。明确的 404 或 410 会使脚本失败，403、限流和超时会附 URL 提醒。

## 署名

信息架构参考自群智图鉴（hust-ai-almanac / group-almanac，上游模板采用 MIT License）；本站前端代码、图标与选型内容均独立编写与核验。

[群智图鉴公开仓](https://github.com/WenNinghan/hust-ai-almanac) · [上游模板 MIT 许可](https://github.com/WenNinghan/group-almanac/blob/main/LICENSE)
