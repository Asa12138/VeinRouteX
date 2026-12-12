# 血管打车 · VeinRouteX V2（全人体闭环图谱版）

[在线体验血管打车](https://veinroutex.bfzede.workers.dev/)

**Asa的AI Lab · 006 期「布洛芬血管打车」全人体互动导航沙盒**

基于 **HuBMAP HRA-VCCF** 开源人体血管参考数据构建的全身闭环血管导航游戏：支持查看全身 18+ 器官与 177 条有向动静脉血管，自由输入任意起点与目的地（支持中文/英文/症状搜索、地图点选、互换起终点与随机盲盒），体验真实生理路径的「血管打车」与高清行程海报分享。

## V2 核心升级与玩法

- **全人体闭环血管图谱（HuBMAP HRA-VCCF 校准）**
  - **136 个解剖节点 · 177 条有向血管 · 25 个器官与末端入口**（其中 165 条路段已核对 HRA-VCCF 血管名称与 UBERON/FMA 本体编码，并经过 `136 × 136 = 18,496` 组全闭环连通性校验）。
  - 覆盖完整动脉网、静脉回流、肝门静脉系统、左右双肺循环、冠状动脉循环、大脑 Willis 环与脑静脉窦、头面眼口腔、甲状腺、肝/胆/胃/脾/胰/小肠/大肠、双肾/肾上腺/膀胱，以及左右双臂手指与双腿脚趾。
  - 支持在地图上实时开关 **动脉网（红）/ 静脉网（蓝）/ 肝门静脉（紫）/ 全身脏器 / 地标标注 / 骨骼轮廓** 6 个图层。
- **任意起点与目的地自由导航（高德打车体验）**
  - 顶部双输入框支持自由输入搜索（中文解剖名、俗称、英文名及症状联想，如 `大脚趾`、`痛风`、`心梗`、`冠状动脉`、`胃`、`舌下`、`眼睛`、`牙疼`、`屁股打针`、`coronary`），回车直选。
  - 支持 **一键互换起点终点（`⇅`）**（直观对比 A→B 与 B→A 完全不同的生理回流路径）、**地图点选**、**随机全身盲盒（`🎲`）**，以及点击器官/血管百科卡一键「设为起点 / 设为终点」。
  - 起点与终点相同时，自动规划一次 **全身体循环闭环往返**。
- **10 条精选路线（6 条经典 + 4 条 V2 全身特色）**
  1. 布洛芬 · 小肠绒毛 → 左侧太阳穴（经典复刻 006 v3：1.26 米 · 36 秒 · 40 控制点 · 肝脏首过 · 斑块施工 · 穿壁步行）
  2. 布洛芬 · 小肠绒毛 → 左膝关节滑膜
  3. 红细胞 · 右心 → 左肺泡 → 左心（肺循环充氧）
  4. 红细胞 · 左心室 → 右肾小球（体循环滤过）
  5. 静脉示踪 · 右前臂 → 头部血管
  6. 咖啡因 · 小肠绒毛 → 大脑毛细血管（血脑屏障）
  7. **NEW** 硝酸甘油 · 舌下含服 → 心肌冠状动脉（绕过肝脏首过直奔心肌）
  8. **NEW** 肺泡吸入 · 右肺泡 → 大脑毛细血管（肺静脉直达左心，起效最快）
  9. **NEW** 全身大环游 · 左脚大脚趾 → 右手食指（足背静脉→大隐静脉→下腔静脉→肺循环→主动脉→右臂指尖）
  10. **NEW** 药后清道夫 · 左侧太阳穴 → 右肾滤过站（颈静脉回心→肺循环→腹主动脉→肾脏排出）
- **科普梗 ↔ 严谨解剖双模式、支付互动、高清海报与链接分享**
  - 完整保留「微血支付 / 脂付宝 + 6 位密码键盘」、司机接单与催单、伴行分子全身分流演示、`0.25×`–`4×` 倍速、键盘演示控制（`Space` / `←` / `→` / `M` / `F`）、浏览器 Canvas 高清 PNG 行程海报导出，支持全身定位和局部放大。复制链接可分享精选路线或自选起终点。

## 本地启动

```bash
git clone https://github.com/Asa12138/VeinRouteX.git
cd VeinRouteX
pnpm install --frozen-lockfile
pnpm dev
```

打开 http://localhost:5173 。网页在浏览器中完成站点检索、路线计算、播放、评分和海报生成，不发送统计事件。

## Cloudflare Workers 静态部署

在 Cloudflare 的 Workers & Pages 中打开已有 Worker `veinroutex`，进入 **Settings → Builds → Connect**，选择 GitHub 仓库 `Asa12138/VeinRouteX`。生产分支填 `main`，根目录保留仓库根目录，构建命令填 `pnpm build`，部署命令填 `npx wrangler deploy`。

连接后，每次推送到 `main` 都会触发构建。根目录的 [wrangler.jsonc](wrangler.jsonc) 指定只发布 `apps/web/dist` 里的静态文件。可在 Deployments 中核对部署记录。手动上传时也使用该目录，确保 `index.html` 和 `assets/` 位于站点根目录。

## 链接分享

- 精选路线链接使用 `?p=ibu-temple-v1`，自选路线使用 `?from=left_big_toe&to=right_index_finger&sub=iv_tracer&carrier=free_plasma`。另外保留模式、倍速和评分。用公开站点打开后复制链接即可跨设备重放，localhost 链接只能在本机使用。
- 旧版 `?s=CODE` 仅可读取当前浏览器保存的本地记录。旧服务端短码和全站热度依赖后台，静态站不提供这两项。

## 独立保留的旧版 API

仅在需要旧服务时手动运行 `pnpm dev:api`。默认网页不调用此服务。

- `GET /health`：服务状态与图谱版本（`2.0.0`）
- `GET /v1/catalog`：全量目录（136 节点、177 血管、25 器官、10 精选、文献证据与统计）
- `GET /v1/presets/:id`：获取精选路线完整行程
- `GET /v1/search?q=脚趾&limit=16`：全人体中英/别名/症状模糊检索
- `POST /v1/routes/plan`：任意起终点闭环生理路径规划（`{ originNodeId, destinationNodeId, substanceId?, allowRoundTrip? }`）
- `POST /v1/routes/resolve`：按分子/载具/途径/目标组合求解与合法性拦截
- `POST /v1/shares` & `GET /v1/shares/:code`：生成与回读分享短链（支持精选与自定义起终点）
- `POST /v1/events/batch` & `GET /v1/stats/popular`：本地聚合统计

## 开源解剖数据参考

- **HuBMAP HRA-VCCF** (`docs/references/hra-vccf/Vessel.csv`, `Geometry.csv`, `VesselOrganCrosswalk.csv`, CC BY 4.0)
- **OpenStax Anatomy and Physiology 2e** (CC BY 4.0) · **EBI Anatomogram** (Apache 2.0) · **Z-Anatomy / BodyParts3D** (CC BY-SA) · **Pulse Physiology Engine / SimVascular**
- 详见 [docs/OPEN_SOURCE_ANATOMY_REFERENCES.md](docs/OPEN_SOURCE_ANATOMY_REFERENCES.md)

> 免责声明：本应用为互动科普与教学演示工具，行程里程、流速与等待时间为模拟演出参数，不构成任何临床诊断或用药剂量建议。
