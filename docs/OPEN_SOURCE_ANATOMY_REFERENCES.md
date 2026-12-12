# 开源人体解剖与循环系统参考项目调研

本项目（**血管打车 · VeinRouteX**）的解剖图谱、标准本体编码与后续生理模拟扩展，系统性参考了以下成熟开源项目与权威学术数据源：

## 1. 血管分支拓扑与标准本体（Phase 1 直接采用思路与编码）

### HuBMAP Human Reference Atlas · Vasculature Common Coordinate Framework (HRA-VCCF)
- **项目地址**: https://github.com/hubmapconsortium/hra-vccf · https://humanatlas.io/vccf
- **论文依据**: Boppana et al., *Anatomical structures, cell types, and biomarkers of the healthy human blood vasculature*, *Scientific Data* (Nature)
- **核心价值**:
  - 提供机读的成人人体血管分支有向表（`Vessel.csv`）、血管与器官映射表（`VesselOrganCrosswalk.csv`）及血管长度/管径几何数据（`Geometry.csv`）。
  - 每条血管都绑定国际标准本体编码：**UBERON**（如 `UBERON:0001496` 升主动脉）与 **FMA**（Foundational Model of Anatomy，如 `FMA:50720`）。
- **本项目借鉴方式**:
  - `packages/anatomy` 中的每个 `AnatomicalNode` 和 `VesselEdge` 均预留并标注了标准 `uberonId` / `fmaId`，并将血管拓扑与 2D 屏幕几何解耦。
  - 后续扩展到全身数百条血管分支时，可直接编写脚本从 HRA-VCCF 的 `Vessel.csv` / `Geometry.csv` 批量导入和校验拓扑连通性。

## 2. 开源 3D 人体解剖模型与 Web 查看器（Phase 2/3 视觉升级参考）

### Z-Anatomy（CC BY-SA 4.0）
- **项目地址**: https://github.com/Z-Anatomy/Models-of-human-anatomy · https://www.z-anatomy.com
- **核心价值**: 目前最完整的开源分层 3D 大体解剖图谱（基于 BodyParts3D 深度修模与重命名），独立划分了动脉、静脉、心脏、内脏、骨骼与神经图层。
- **借鉴方式**: 可在 Phase 2/3 中通过 Blender/Three.js 导出更精细的器官 SVG 投影轮廓或切换“3D 血管视窗模式”。

### BodyParts3D & Web 派生项目（CC BY-SA 2.1 JP）
- **核心衍生**:
  - `Kevin-Mattheus-Moerman/BodyParts3D`（STL/OBJ 生物力学可用网格）
  - `ashemag/human-atlas`（Vite + Three.js 开源本地优先 3D 解剖浏览器）
  - `organui/heart-3d`（React + TypeScript + React Three Fiber 轻量级心脏 3D 交互组件）
- **借鉴方式**: 当用户点击“心脏四腔立交”等核心站点时，未来可弹出类似 `organui/heart-3d` 的轻量局部 3D 心脏切片视图。

## 3. 2D 解剖示意图与开放教科书（Phase 1 科普内容与图形规范）

- **OpenStax Anatomy and Physiology 2e**（CC BY 4.0）:
  - 心脏解剖（Ch. 19.1）与体循环/肺循环/门静脉通路（Ch. 20.5）作为本站点的核心科普事实依据。
- **EBI Anatomogram** (`ebi-gene-expression-group/anatomogram`, Apache 2.0):
  - 用标准 UBERON ID 驱动可点击 SVG 器官高亮的经典前端范式，本项目 `VascularMap` 的器官点击高亮与 UBERON ID 绑定即参考了这一设计模式。

## 4. 开源血流动力学与生理仿真引擎（Phase 2/3 参数实验室参考）

- **Pulse Physiology Engine (Kitware)**（Apache 2.0）: 全身集总参数（0D）心血管/呼吸/肾脏/药代动力学开源引擎，支持 Python 与 Web 封装（参考 `GionathaPirola/BREATHE`）。
- **SimVascular** (`SimVascular/SimVascular`, BSD-3) 与 `ComputationalPhysiology/circulation`: 0D/1D 血流动力学求解器（`svZeroDSolver` / `svOneDSolver`），适合二期“单变量教学实验室（L1）”校验心率/狭窄与流速关系。

---

## 本项目架构取舍总结

1. **为什么首版仍以自研 2D 高德暗夜风 SVG 地图为主？**
   - 直接复用 006 期 v3 已被粉丝高赞验证的视觉风格与 4,000 行精细坐标资产，首屏加载极轻（无几十 MB 3D 模型加载卡顿），在手机和微信内置浏览器里丝滑流畅。
2. **如何吸收开源解剖项目的结构优势？**
   - 底层数据结构采用 **HRA-VCCF 风格的“有向血管图 + UBERON/FMA 本体编码 + 器官交叉映射 + 证据溯源”**，让今天的小游戏拥有随时扩容到全人体解剖图谱的骨架。
