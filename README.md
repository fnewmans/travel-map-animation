# 旅行行程地图动画

用一份真实行程，做一条能看见路线、地形和景点的动画。这个仓库提供北疆十日行程中的两段 Remotion 演示。

- `north-d4` 禾木 → 贾登峪换乘 → 喀纳斯。
- `north-d7` 赛里木湖 → 果子沟大桥 → 伊宁。

示例包含沿公开道路跟车、路段快进、到点推近和微缩景点插画。路线是行程规划示意。

## 怎么跑

需要 Node.js、npm 和 Remotion 支持的浏览器。建议安装 Noto Sans SC 和 Noto Serif SC 以获得一致的中文字形。

```sh
npm ci
npm run studio
```

在 Studio 选择 `north-d4` 或 `north-d7`。也可以直接导出 MP4。

```sh
npm run demo:d4
npm run demo:d7
```

仓库里已经有示例的路线、地形和景点图，渲染时无需地图 API Key。

## 它是怎么做出来的

1. 从旅行日程里拎出出发地、换乘点、景点和抵达点，给每一个停靠安排画面时长。
2. 取得道路坐标，先画带阴影的地形，再把路线画到地形上。小车沿坐标走，镜头跟着它移动。
3. 公路段压缩时间，抵达时减速推近，让地名和景点插画留在画面里看清楚。
4. Remotion 把每一张画面按时间排好，渲染成 MP4。

`map-data/scenes.json` 保存示例路线和地图视角，`src/index.jsx` 编排各段镜头，`src/atlas.jsx` 绘制地图、车辆和景点。

后续计划是补齐行程输入模板、路线复核和时间段设置，再用不同的路线验证。欢迎通过 Issues 分享你想做的路线和遇到的问题。

## 许可和素材来源

- 原创动画程序采用 [MIT 许可](LICENSE)。第三方路线和地形遵守各自的数据许可。
- 道路来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，通过 OSRM 规划。`map-data/scenes.json` 中的道路几何数据依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。
- 地形影像由 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的高程数据着色与加阴影制成。根据 [Mapzen 的署名说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)，地形数据由美国地质调查局等数据提供方提供。
- 景点微缩画面是项目使用的 AI 插画，随仓库提供用于运行示例。
- 创作灵感来自 [言说新事《Remotion+地图API：让旅行攻略动起来》](https://www.bilibili.com/video/BV1zv4w63EGn/)。
