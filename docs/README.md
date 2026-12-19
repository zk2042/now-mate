# JIDA 项目开发说明

## 1. 项目简介

JIDA（即搭）是一款面向大学生的校园结伴平台。

品牌定位：JIDA · Vivid Campus。

## 2. 当前技术方案

- HTML
- CSS
- 原生 JavaScript
- Tailwind CSS 是可选工具，不是页面运行的前提；当前首页仅加载原生 CSS。
- 图标可保留内联 SVG，或按需使用指定的 iconfont 在线样式表（`//at.alicdn.com/t/c/font_5257771_w3nkh840ku.css`），不下载到 `assets/`。类名示例：`<i class="icon-xxx" aria-hidden="true"></i>`，其中 `icon-xxx` 替换为实际图标类名。
- 移动端优先
- H5 页面
- 暂不使用 Vue、React 等前端框架

## 3. 当前开发进度

- 业务页面：根据产品文档逐步开发。
- 公共组件：优先复用，逐步完善。
- 交互功能：使用模拟数据实现。
- 活动发现页：`discover.html` 以 430px H5 应用壳实现，复用首页顶栏/底栏与快匹配用户信息、收藏样式；接入本地 Swiper、Flatpickr 与按需加载的 GSAP，实现与验收说明见 [活动发现页说明](./活动发现页说明.md)，产品事实见根目录 [PRODUCT.md](../../PRODUCT.md)。

## 4. 开发原则

- 不随意重写已有页面。
- 不随意修改已有设计体系。
- 不重复创建已有组件。
- 新页面必须与首页保持统一的品牌视觉语言。
- 所有页面均需进行浏览器实际预览和视觉验收。

## 5. 重要资源说明

- docs/brand/：品牌和 UI 设计规范。
- references/：视觉参考图片。
- assets/：实际页面使用的图片资源。
- .trae/rules/：项目长期开发规则。
- css/styles.css：首页样式入口，依次加载设计变量 `variables.css`、基础布局 `base.css`、公共组件 `components.css`、首页专属样式 `home.css`。新页面复用前三层，不必引入首页样式。
