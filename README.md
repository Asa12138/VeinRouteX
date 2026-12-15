# 血管打车 · VeinRouteX v1.3.1

[GitHub Pages](https://asa12138.github.io/apps/veinroutex/) · [Cloudflare](https://veinroutex.bfzede.workers.dev/) · [从脚趾到指尖](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2) · [布洛芬去太阳穴](https://asa12138.github.io/apps/veinroutex/?p=ibu-temple-v1)

一颗红细胞从左脚大脚趾出发，去右手食指，为什么要先绕到肺里？选好起点和终点，点击「直发」，沿着绿色路线看它经过哪些血管和器官。

[![血管打车实机界面，绿色路线从左脚大脚趾经心肺通往右手食指](docs/veinroutex.png)](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2)

## 目录速查

| 想做什么 | 打开哪里 |
| --- | --- |
| 找小红书 ZIP、界面截图、海报和试听音频 | `dist/`，历史版本也在这里 |
| 改游戏界面、交互或语音 | [app/src/](app/src/) 和 [app/public/voice/](app/public/voice/) |
| 改小红书版本号、作者栏或打包脚本 | [minitool/](minitool/)，小工具内的交互在 [app/src/minitool/](app/src/minitool/) |
| 改血管图谱、路线算法或模拟逻辑 | [packages/](packages/) |
| 查图谱来源和参考资料 | [docs/](docs/) |

`output/` 存放自动生成的文件。每次构建都会重写对应子目录，手工整理的分发资料请放在 `dist/`。

| 在根目录运行 | 生成内容 |
| --- | --- |
| `pnpm build` | `output/web/`，供 Cloudflare 部署 |
| `pnpm build:pages` | `output/pages/`，供 GitHub Pages 部署 |
| `pnpm build:minitool` | 在 `output/minitool/` 组装和校验，最终 ZIP 写入 `dist/` |

## 玩法

- 试试 16 条精选路线，或在图上点选起点和终点。互换两站，看看返程会经过哪里。
- 切换「科普梗」和「严谨解剖」，点击器官查看说明。图谱包含 136 个站点、177 段有向血管和 25 个器官及末端入口。
- 途中可暂停、调速、跳转到上一站或下一站。拖动地图上的缩放条或点「−」「+」调整视野。「全览」看整条路线，「跟车」恢复自动取景。
- 投屏讲解时，点「演示」或按 F 可隐藏沿途事件卡，减小跟车视角的倾斜。宽屏上的导航提示会移到左上角。语音由喇叭单独控制。
- 点导航卡右上角的「清屏播放」，只看地图、路线和车辆。轻点画面或按 Esc 恢复控件，到站自动显示行程单。
- 到站后可以保存行程海报，网页版还可以复制链接分享路线、乘客、拼车选择、路况、模式、倍速和评分。

这是 Asa 的 AI Lab 第 006 期「布洛芬血管打车」的互动版。路线采用简化的解剖模型，里程、速度和时间用于演示，不能据此推算药物起效时间。

## 语音导航

点击喇叭可在「语音和音效」「仅音效」「静音」间循环，选择会保存在浏览器或支持缓存的小红书客户端。科普梗模式按实际路线播报，严谨解剖模式仅播报出发和到达。试试叫白蛋白专车后点「免密」，或在等车时催一下司机。

[语音资源](app/public/voice/)为第 006 期 v3 的 11 条干声剪辑、原有 6 条补录和 1.3.1 新增的 14 条短句（豆包 Vivi 2.0，24 kHz 单声道 MP3）。网页提前加载发车短音频，其余语音按需加载。离线版随包提供。游戏运行时无需语音服务。

## 小红书离线包

首次打包前，将上传页提供的校验工具解压到 `.codex/minitool-zip-builder/`。运行 `pnpm build:minitool`，生成 `dist/VeinRouteX-Xiaohongshu-1.3.1.zip`。小红书版本号与创服赞赏开关单独配置在 [release.json](minitool/release.json)。赞赏需确认后台已开通且客户端支持 9.53.3+。首次关注指引使用本机缓存 `veinroute.creatorSeen`，玩家通过右上角「···」关注作者。作者栏只显示在叫车页。

## 1.3.1 乘客、拼车与随机路况（网页和小红书）

- 「乘客身份」集中展示 12 位乘客，点击旁边的 ⓘ 查看介绍和拼车伙伴。切换身份时保留起终点。如果当前路线无法搭载这位乘客，会显示原因，原乘客、路线和报价保持不变。
- 「精选路线」有 16 条，按循环基础、药物、代谢、免疫筛选。每条路线右侧显示 ATP 报价，切换拼车时同步更新。病毒模型仅作虚拟示踪。
- 「器官图鉴」收录 25 个带图标的器官及末端入口。上方区域栏独立于卡片滚动，点击器官可定位或设为起终点。
- 「拼车」在叫车键左侧。点击显示同乘者并按单人车费的 75% 向上取整，再点一次恢复原价。拼车代表共享一段血流。
- 发车时随机抽取畅通（55%）、局部炎症（15%）、动脉粥样硬化（15%）或血栓（15%），无对应路段则照常通行。重播沿用本次路况，重新叫车再抽取，途中不加价。上述概率仅用于游戏。
- 脑和心肌目的地遇到血栓时会在图谱内寻找绕行路径。找不到支路时模拟部分阻塞。炎症、斑块、部分阻塞分别增加 5、8、12 秒游戏时间。科普梗模式下，语音优先提示路况，短途和加速时会跳过放不下的台词。

默认目的地的到站行程单内有「最后一程」互动题。试试胰岛素去三角肌，观察受体和 GLUT4 的位置，选对转运方式把葡萄糖送入肌细胞。普通载氧红细胞到达指端、足趾或三角肌后也可体验氧分子扩散。

科普参考包括 [GLUT4](https://www.ncbi.nlm.nih.gov/books/NBK537322/)、[中性粒细胞迁移](https://pubmed.ncbi.nlm.nih.gov/19037827/)、[尿素滤过](https://www.ncbi.nlm.nih.gov/books/NBK305/)、[脾脏免疫](https://pubmed.ncbi.nlm.nih.gov/30824527/)、[血脑屏障](https://pmc.ncbi.nlm.nih.gov/articles/PMC11604479/)、[氧扩散](https://pmc.ncbi.nlm.nih.gov/articles/PMC7302104/)和[动脉粥样硬化](https://www.nhlbi.nih.gov/health/atherosclerosis/causes)。

## 本地运行

使用 Node.js 24 和 pnpm 11.21.0，在仓库根目录运行以下命令。

```sh
git clone https://github.com/Asa12138/VeinRouteX.git
cd VeinRouteX
pnpm install --frozen-lockfile
pnpm dev
```

打开 [localhost:5173](http://localhost:5173/)。检索、路线计算、动画和海报生成都在浏览器内完成。运行 `pnpm test` 和 `pnpm typecheck` 可检查代码。

## 图谱数据

血管名称和解剖标识参考 [HuBMAP HRA-VCCF](https://github.com/hubmapconsortium/hra-vccf)。[数据来源与处理方式](docs/OPEN_SOURCE_ANATOMY_REFERENCES.md)记录了原始表格、字段选择和重新生成数据的步骤。
