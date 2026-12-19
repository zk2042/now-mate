# 活动页的本地第三方依赖

本目录存放活动发现页（`discover.html`）与活动详情页（`activity-detail.html`）使用的开源库，不参与首页与其他业务页。除项目首页沿用的 iconfont 样式 CDN 外，页面运行所需的脚本与样式均从本地加载，不依赖运行时第三方脚本 CDN。

| 本地文件 | 库与版本 | 用途 | 许可证 |
|---|---|---|---|
| `swiper/swiper-bundle.min.css`、`swiper/swiper-bundle.min.js` | [Swiper 11](https://www.npmjs.com/package/swiper)（jsDelivr 当前 11.x） | 首屏轮播的触摸滑动、循环、自动播放、分页与键盘操作 | MIT，全文见 `swiper/LICENSE` |
| `gsap/gsap.min.js` | [GSAP 3.13.0](https://www.npmjs.com/package/gsap) | 设备能力允许时按需加载：发现页用于首屏当前轮播文字分层入场与卡片进入视口时一次性上浮；详情页用于标题编排、视口揭示与报名成功席位/印章反馈 | GSAP Standard "No Charge" License，条款见 https://gsap.com/community/standard-license/ |
| `flatpickr/flatpickr.min.js`、`flatpickr.min.css`、`zh.js` | [Flatpickr 4.6.13](https://www.npmjs.com/package/flatpickr) | 活动时间「自定义」的连续日期区间日历（选择开始与结束日期，在所选区间内筛选活动） | MIT，全文见 `flatpickr/LICENSE.md` |

## 来源

- Swiper：https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js 与同名 CSS；官方文档 https://swiperjs.com/get-started
- GSAP：https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js；官方说明 https://gsap.com/blog/3-13/ 与 https://gsap.com/community/standard-license/
- Flatpickr：https://cdn.jsdelivr.net/npm/flatpickr@4.6.13/dist/flatpickr.min.js 、`flatpickr.min.css`、`l10n/zh.js`；官方仓库 https://github.com/flatpickr/flatpickr （MIT）

## 我们如何使用

- **Swiper** 负责轮播核心机制，不再自行模拟触摸惯性。`js/discover-carousel.js` 补充悬停/聚焦/离屏/弹层打开/手动换页后的暂停、6.5s 自动播放、读屏播报、短/长横线指示器状态与键盘焦点隔离；暂停按钮只对键盘与读屏可见，视觉上不展示右下角播放按钮。
- **GSAP** 只增强体验：页面能力允许后才在 `js/discover-motion.js` 中动态注入本地脚本，只写 `transform` 与 `opacity`，不接管滚动；`prefers-reduced-motion`、省流量/2G 与低端设备下完全不下载。内容默认可见，脚本失败不影响阅读。
- 详情页 `js/activity-detail-motion.js` 同样按需注入 GSAP 3.13；滚动视差、顶栏进度与聚光都使用原生 rAF/CSS 变量，不使用 ScrollTrigger/Flip，不改写滚动容器。
- **Flatpickr** 只用于自定义日期的连续区间日历，采用 inline + `mode: 'range'` 嵌入底部弹层；最小日期为今天，最大日期为今天起 30 天；开始时点与结束时点之间的全部日期自动包含在区间内，活动按开始日期落入区间（含首尾）过滤。
- `discover.css` 的颜色、排版、卡片结构与品牌语法为本项目原创，没有复制任何第三方模板或素材。
- 图片素材来源见 `assets/discover/ATTRIBUTION.md`。

## 设计台组件与开源致谢

活动详情页的视觉/动效方案由即搭角色 Agent 产出，落地时参考并改写了 DSH Design Studio 内置组件配方（组件源码来自设计台 `find_components`）：

- **Magic Card（聚光卡片）**：改写自 [Magic UI](https://github.com/magicuidesign/magicui)（MIT），用于墨岩黑行程票根的描边流光与内表面聚光；改写为即搭珊瑚→青柠配色、原生 rAF 跟随、触控按下出现/松开淡出。
- **Magnetic Button（磁吸按钮）**：改写自 [Motion Primitives](https://github.com/ibelick/motion-primitives)（MIT，© Julien Thibeaut / ibelick），用于底部主 CTA 的精细指针磁吸与弹簧回位；触控端关闭。
- **Scroll Progress（阅读进度）**：改写自 [Magic UI](https://github.com/magicuidesign/magicui)（MIT），用于详情页顶栏底部的即搭珊瑚→青柠细进度条，并同步 `aria-valuenow`。
- **Sticky Tabs / Tilt Card / Shine Border 等**：本轮查阅了组件配方作为交互参考，未直接引入不适用或会过度抢夺焦点的效果。

### 通用搜索页（search.html）的 DSH 组件改写

- **AI Glow Input（流光输入框）**：改写自设计台 `ai-glow-input` 纯 CSS 配方——保留「环绕光束 + 外光晕 + 内表面发丝边」的手感，配色从紫蓝改为即搭珊瑚 `#FF795C` → 浅珊瑚 → 青柠 `#C9F36A` → 暖金，仅在搜索框聚焦或有内容时旋转（4.4s），`prefers-reduced-motion` / `motion-lite` 下停止旋转并保留静态光边。
- **Magic Card（聚光卡片，现已不用于搜索页）**：改写自 Magic UI Magic Card（MIT，经 DSH `magic-card`），能力仍保留在 `search-motion.js` 的 `bindMagicCard` 中；按最新反馈，搜索页已整块移除「今日灵感」三张轮播卡，因此搜索页不再渲染或调用它。
- **Suggestion Chips（建议气泡）**：参考 `suggest-chips` 的错峰弹出与点击飞入手势，简化为热词/最近搜索/猜你想搜/空态词的幽灵飞入（WAAPI 360ms，无 FLIP 插件依赖）；`search.css` 的 `search-chip-pop` 为错峰入场；低动态/降级环境直接提交。
- **Query Orbit（入轨粒子）**：按动效角色 Agent 方案原生实现的一次性 Canvas 2D（活动珊瑚 / 快匹配青柠各 6 颗），搜索提交结果渲染后飞向对应分组头，结束后清空并停止 rAF；不新增 GSAP/Swiper 依赖，不需要 WebGL/Three.js。
- **底部横线 tabs / 快匹配单列信息流**：原生 CSS `transform` 过渡的 3px 指示条；快匹配结果复用项目已有的 `needs.css` `.route-card`（与首页「附近急寻」同一套样式），由 `IntersectionObserver` 在接近底部时续载下一批，不引入轮播/虚拟列表库。
- 搜索页顶栏搜索图标复用与首页相同的 `iconfont icon-sousuo` 字形（`\e620`、14px），字体文件本地化为 `assets/iconfont/jida-icons.woff2`；其余搜索、箭头、星芒、日历、等级徽章等使用内联 SVG，不请求外部 iconfont 样式。其它页面的既有 iconfont 引用不受影响。

以上改写代码均在 `css/activity-detail.css`、`js/activity-detail-motion.js` 中保留来源注释，配色、字体、圆角、文案与图标全部接入即搭自身 token。

### 首页 / 快匹配浏览页 / 底部导航动效（2026-12-19）的 DSH 与社区配方

- **Blur Fade（模糊淡入）**：改写自 Magic UI Blur Fade（MIT，© Magic UI，https://github.com/magicuidesign/magicui）的实现思路（经 DSH `blur-fade` 配方）：按 `--i` 错峰从 `opacity:0 + translateY + blur` 锐化进入。首页用于 Hero 三行标题（`jm-blur-rise`）、副文案、快捷入口卡与折下标题/按钮；快匹配用于工具栏标题、卡片标题与卡片逐层揭示（`css/home-motion.css`、`css/match-browse-motion.css`）。卡片不使用 blur，列表/标题以外只做轻上浮。
- **Magic Card（聚光卡片）**：改写自 Magic UI Magic Card（MIT，经 DSH `magic-card`）——`js/jida-motion-kit.js` 的 `bindSpotlight` 只写 `--mc-x/y/o`，rAF 指数逼近，离开只降亮度。目前仅用于首页快捷入口卡（`.action-spot`，青柠/白珊瑚柔光，仅精细指针）；**快匹配浏览页的卡片聚光已按最新反馈完全移除**（`match.html` 不再加载 `jida-motion-kit.js`，`match-browse-motion.js/css` 不再创建/定义 `.match-spot`）。
- **Magnetic Button（磁吸按钮）**：改写自 Motion Primitives Magnetic（MIT，© Julien Thibeaut / ibelick，经 DSH `magnetic-button`）——`bindMagnetic` 让元素在指针靠近时以指数阻尼轻跟随、离开回弹归零。用于首页快捷入口箭头（±约 8px）与「查看更多」链接（约 ±6px）；不改变占位与热区。
- **Bouncy Tab Bar（弹跳标签栏）**：改写自 DSH `tabbar-bounce` 纯 CSS 配方，按反馈最终只保留图标轻弹段（压缩→跳起 **5px**→落地回弹）。`js/jida-nav-motion.js` 在页面载入时让当前 active 图标弹一次，点击当前项再弹一次；跨文档链接不拦截、不伪造共享滑块/胶囊；已移除浅青柠背景胶囊、快匹配中置按钮额外青柠光环、点击水波与按压缩放。三页（首页 / 快匹配 / 活动发现）共用 `css/jida-nav-motion.css`、`js/jida-nav-motion.js`。
- **能力分档**：`js/jida-motion-env.js` 首帧检测 `prefers-reduced-motion`、`saveData`、2G/3G、`deviceMemory<=2`、`hardwareConcurrency<=2`，统一加 `motion-lite`；首页 `home-motion.css/js` 与快匹配 `match-browse-motion.css/js` 在降级下关闭位移动画/指针光斑/磁吸/视差/环境光循环，内容立即可见；无 JS 或观察器不可用时同样保持默认可见和可点击。
- **参考而非照搬**：字节系产品的果冻 tab 反馈、内容流卡片渐进进入、详情返回不重播；haowallpaper 的 hover 微浮起/指针光斑/轻视差，均降强度并改为暖纸校园品牌语言。未引入 React/Three.js/新库，GSAP/Swiper 仍只用于既有活动发现页。
