# 血管图谱的数据来源

## HuBMAP Human Reference Atlas

本项目使用 [HRA-VCCF](https://github.com/hubmapconsortium/hra-vccf) 的血管参考表（[项目主页](https://humanatlas.io/vccf)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。仓库保留三张原始表，便于核对来源和重新生成网页所用的数据。

| 文件 | 用途 |
| --- | --- |
| [Vessel.csv](references/hra-vccf/Vessel.csv) | 按血管名称提取 UBERON、FMA 标识。缺少 UBERON 时使用 VesselTypeID。 |
| [Geometry.csv](references/hra-vccf/Geometry.csv) | 筛选单位为厘米且数值为正的记录，按血管和属性取中位数。直径优先使用管腔内径，缺失时使用外径，换算为毫米。 |
| [VesselOrganCrosswalk.csv](references/hra-vccf/VesselOrganCrosswalk.csv) | 与血管表一起校验器官名称和 UBERON 标识。 |

在仓库根目录运行以下命令，按当前图谱源码中的名称提取数据，并检查生成文件的差异。

```sh
python3 packages/anatomy/import_vccf.py
git diff -- packages/anatomy/src/vccf.json
```

[导入脚本](../packages/anatomy/import_vccf.py)生成 [vccf.json](../packages/anatomy/src/vccf.json)。游戏中的连接关系和站点由 [anatomy](../packages/anatomy/src/) 定义，屏幕布局由 [atlasLayout.ts](../apps/web/src/data/atlasLayout.ts) 调整。画面中的线条长度与实际血管长度不按比例对应。

## 教学与交互参考

- [OpenStax Anatomy and Physiology 2e](https://openstax.org/details/books/anatomy-and-physiology-2e) 的心脏与循环系统章节用于核对循环路径。
- [EBI Anatomogram](https://github.com/ebi-gene-expression-group/anatomogram) 提供了用解剖标识关联 SVG 器官和交互信息的设计参考。
