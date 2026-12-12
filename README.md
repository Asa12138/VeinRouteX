# 血管打车 · VeinRouteX v1.1.0

[GitHub Pages](https://asa12138.github.io/apps/veinroutex/) · [Cloudflare](https://veinroutex.bfzede.workers.dev/) · [从脚趾到指尖](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2) · [布洛芬去太阳穴](https://asa12138.github.io/apps/veinroutex/?p=ibu-temple-v1)

一颗红细胞从左脚大脚趾出发，去右手食指，为什么要先绕到肺里？选好起点和终点，点击「直发」，沿着绿色路线看它经过哪些血管和器官。

[![血管打车实机界面，绿色路线从左脚大脚趾经心肺通往右手食指](docs/veinroutex.png)](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2)

## 玩法

- 试试 10 条精选路线，或在图上点选起点和终点。互换两站，看看返程会经过哪里。
- 切换「科普梗」和「严谨解剖」，点击器官查看说明。图谱包含 136 个站点、177 段有向血管和 25 个器官及末端入口。
- 途中可暂停、调速、跳转到上一站或下一站。到站后可以保存行程海报，或复制链接分享路线、模式、倍速和评分。

这是 Asa 的 AI Lab 第 006 期「布洛芬血管打车」的互动版。路线采用简化的解剖模型，里程、速度和时间用于演示，不能据此推算药物起效时间。

## 语音导航

点击喇叭可在「语音和音效」「仅音效」「静音」间循环，选择会保存在浏览器或支持缓存的小红书客户端。科普梗模式按实际路线播报，严谨解剖模式仅播报出发和到达。试试叫白蛋白专车后点「免密」，或在等车时催一下司机。

[语音资源](apps/web/public/voice/)为第 006 期 v3 的 11 条干声剪辑和同音色补录的 6 条短句（豆包 Vivi 2.0，24 kHz 单声道 MP3）。网页按需加载，离线版随包提供。游戏运行时无需语音服务。部署时保留 `voice/` 目录。

## 本地运行

使用 Node.js 24 和 pnpm 11.21.0，在仓库根目录运行以下命令。

```sh
git clone https://github.com/Asa12138/VeinRouteX.git
cd VeinRouteX
pnpm install --frozen-lockfile
pnpm dev
```

打开 [localhost:5173](http://localhost:5173/)。检索、路线计算、动画和海报生成都在浏览器内完成。运行 `pnpm test` 和 `pnpm typecheck` 可检查代码。

## 构建与部署

- **网页版**　运行 `pnpm build`，将 `apps/web/dist` 的内容部署到静态网站根目录。
- **GitHub Pages**　推送到 `main` 后，[Pages 工作流](.github/workflows/pages.yml) 自动运行 `pnpm build:pages` 并将 `dist/pages` 发布到 [项目站](https://asa12138.github.io/VeinRouteX/)。个人主页的 `/apps/veinroutex/` 直接加载项目站的 `game.js` 和 `game.css`，保留当前地址和分享参数。请保持这两个文件名不变。构建和发布均在游戏仓库内完成。
- **Cloudflare Workers**　在已有 Worker `veinroutex` 的 Settings → Builds 中连接本仓库。生产分支选 `main`，根目录保留仓库根目录，构建命令为 `pnpm build`，部署命令为 `npx wrangler deploy`。[wrangler.jsonc](wrangler.jsonc) 已指定静态资源目录。
- **小红书离线版**　需要 Python 3 和小红书上传页提供的 `minitool-zip-builder`。将工具解压至 `.codex/minitool-zip-builder/`，运行 `pnpm build:minitool`，检查通过后生成 `dist/VeinRouteX-Xiaohongshu.zip`。

## 图谱数据

血管名称和解剖标识参考 [HuBMAP HRA-VCCF](https://github.com/hubmapconsortium/hra-vccf)。[数据来源与处理方式](docs/OPEN_SOURCE_ANATOMY_REFERENCES.md)记录了原始表格、字段选择和重新生成数据的步骤。
