# 血管打车 · VeinRouteX

**Asa的AI Lab · 006 期「布洛芬血管打车」互动试玩版**

把视频里的虚构人体导航仪做成真正能玩、能学、能演示、能一键生成分享海报的本地 Web 互动沙盒。

## 核心玩法与特性

- **6 条精选人体循环路线（双内容包）**
  - **药物专题包 (`pharma_special`)**：
    1. 布洛芬 · 小肠绒毛 → 左侧太阳穴（忠实复刻 006 v3：1.26 米 · 36 秒 · 肝脏首过安检 · 斑块施工 · 下车步行穿壁）
    2. 布洛芬 · 小肠绒毛 → 左膝关节滑膜（展示同一种药经主动脉下肢分支抵达膝盖）
    3. 咖啡因 · 小肠绒毛 → 大脑毛细血管（突出血脑屏障通透与腺苷受体机制）
  - **人体循环基础包 (`circulation_basic`)**：
    4. 红细胞 · 右心房 → 肺泡毛细血管 → 左心室（肺循环充氧专列）
    5. 红细胞 · 左心室 → 腹主动脉 → 右肾动脉 → 右肾（体循环高速干线与肾脏高灌注）
    6. 静脉示踪剂 · 右手臂静脉 → 上腔静脉 → 右心 → 肺循环 → 左心 → 头部血管（直观解释“打点滴绕开肝脏首过，但仍必须经过肺循环”）
- **自由拼单与医学安检拦截**：支持按「分子/细胞 × 载具 × 进入途径 × 观察目标」自由组合，由共享有向血管图动态求解；遇到违背生理的组合（如红细胞口服、布洛芬直入脑实质），返回结构化医学安检科普解释。
- **「为什么布洛芬知道我哪儿疼？」伴行分子分流演示**：离开心脏/主动脉时，伴行分子向肾脏、手臂、下肢、对侧颈动脉同步分流，直观展示药物随血流全身分布，镜头仅跟踪其中一辆专车。
- **高德暗夜风交互体验**：完整复刻「微血支付 / 脂付宝 + 6 位密码键盘」、司机接单与催单、3D 倾角跟车导航、光柱进度、流速表与倍速切换（`0.25×`–`4×`）。
- **学习与演示模式**：一键切换 **科普梗模式 ↔ 严谨解剖模式**，点击任意脏器或路线站点查看 **UBERON / FMA 本体编码** 与学术参考文献，支持键盘 `Space` 暂停、`←/→` 逐站跳转、`M` 切模式、`F` 16:9 演示屏。
- **分享与海报**：抵达终点后给司机打分，支持浏览器 Canvas 一键生成高清 PNG 行程单海报，并调用本地后端生成可复原行程的分享短链（`/?s=CODE`）。

## 本地启动

```bash
cd "/Users/asa/Documents/ChatGPT/小游戏/血管打车-VeinTaxi"
pnpm install
pnpm dev
```

启动后访问：
- 前端互动页面：`http://localhost:5173`
- 后端 Fastify API：`http://localhost:3001/health`

## 仓库架构

```text
apps/
  web/                React 19 + Vite 互动前端（含 Canvas 海报生成、Web Audio 音效与离线引擎回退）
  api/                Node.js + Fastify 5 + TypeBox 后端服务（目录、路线求解、分享短链与统计）
packages/
  contracts/          冻结共享 TypeScript 契约
  anatomy/            人体循环有向图（含 HuBMAP HRA-VCCF 的 UBERON/FMA 本体编码）
  geometry/           纯 TS 样条插值、弧长参数化与 SVG 路径引擎
  simulation/         纯 TS PCHIP 生理流速/距离/时间模型
  content/            分内容包的物质、载具、目标与文献证据库
  storytelling/       双语境（科普梗 / 严谨解剖）剧本、导航指令、事件卡与分流旁支
  route-engine/       生理阶段路由求解器与合法性校验
docs/
  OPEN_SOURCE_ANATOMY_REFERENCES.md  开源人体解剖与循环项目参考调研
```

## 开源解剖参考

本项目的血管拓扑编码与长期演进路线参考了 **HuBMAP HRA-VCCF**（UBERON / FMA）、**OpenStax Anatomy & Physiology 2e**、**EBI Anatomogram**、**Z-Anatomy / BodyParts3D** 与 **Pulse Physiology Engine / SimVascular**，详见 [docs/OPEN_SOURCE_ANATOMY_REFERENCES.md](docs/OPEN_SOURCE_ANATOMY_REFERENCES.md)。

> 免责声明：本应用为互动科普与教学演示工具，行程里程、流速与等待时间为模拟演出参数，不构成任何临床诊断或用药剂量建议。
