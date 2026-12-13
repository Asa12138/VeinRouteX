# 血管打车 · VeinRouteX v1.2.1

[GitHub Pages](https://asa12138.github.io/apps/veinroutex/) · [Cloudflare](https://veinroutex.bfzede.workers.dev/) · [从脚趾到指尖](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2) · [布洛芬去太阳穴](https://asa12138.github.io/apps/veinroutex/?p=ibu-temple-v1)

一颗红细胞从左脚大脚趾出发，去右手食指，为什么要先绕到肺里？选好起点和终点，点击「直发」，沿着绿色路线看它经过哪些血管和器官。

[![血管打车实机界面，绿色路线从左脚大脚趾经心肺通往右手食指](docs/veinroutex.png)](https://asa12138.github.io/apps/veinroutex/?p=toe-to-finger-v2)

## 玩法

- 试试 10 条精选路线，或在图上点选起点和终点。互换两站，看看返程会经过哪里。
- 切换「科普梗」和「严谨解剖」，点击器官查看说明。图谱包含 136 个站点、177 段有向血管和 25 个器官及末端入口。
- 途中可暂停、调速、跳转到上一站或下一站。拖动地图上的缩放条或点「−」「+」调整视野。「全览」看整条路线，「跟车」恢复自动取景。
- 投屏讲解时，点「演示」或按 F 可隐藏沿途事件卡，减小跟车视角的倾斜。宽屏上的导航提示会移到左上角。语音由喇叭单独控制。
- 点导航卡右上角的「清屏播放」，只看地图、路线和车辆。轻点画面或按 Esc 恢复控件，到站自动显示行程单。
- 到站后可以保存行程海报，网页版还可以复制链接分享路线、模式、倍速和评分。

这是 Asa 的 AI Lab 第 006 期「布洛芬血管打车」的互动版。路线采用简化的解剖模型，里程、速度和时间用于演示，不能据此推算药物起效时间。

## 语音导航

点击喇叭可在「语音和音效」「仅音效」「静音」间循环，选择会保存在浏览器或支持缓存的小红书客户端。科普梗模式按实际路线播报，严谨解剖模式仅播报出发和到达。试试叫白蛋白专车后点「免密」，或在等车时催一下司机。

[语音资源](apps/web/public/voice/)为第 006 期 v3 的 11 条干声剪辑和同音色补录的 6 条短句（豆包 Vivi 2.0，24 kHz 单声道 MP3）。网页提前加载发车短音频，其余语音按需加载。离线版随包提供。游戏运行时无需语音服务。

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
