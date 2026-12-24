# BTC Dashboard Design System v1.0

## 使用方式

解压后保留 design-system 目录。浏览器打开 references 下的 HTML，可切换方案。样稿初始状态可能与导出时不同，请按照下表选择。主题 C 仅调整选择器作用域，变量值与组件声明沿用原版。其余文件保留原始内容。

| 模块 | 样稿 | 选定配置 |
|---|---|---|
| 全局 | [间距](references/BTC-Design-System.html) · [字体](references/BTC-Typography.html) · [颜色](references/BTC-Colors.html) | [主题 C 白底柔影](tokens/btc-theme-C.css) |
| 图表 | [Charts](references/BTC-Charts.html) | [B](configs/btc-chart-B.json) |
| 表格 | [Tables](references/BTC-Tables.html) | [B](configs/btc-table-B.json) |
| 卡片、标签与提示 | [Cards](references/BTC-Cards.html) | [C](configs/btc-cards-C.json) |
| 导航与页头 | [Navigation](references/BTC-Navigation.html) | [D](configs/btc-navigation-D.json) |

辅助样稿包括 [控件](references/BTC-Controls.html)、[按钮](references/BTC-Buttons.html)、[按钮配色](references/BTC-Button-Colors.html)、[橙色对比](references/BTC-Orange.html) 和 [品牌](references/BTC-Brand.html)。这些文件用于对比，不能据此认定每个选项都已批准。

## Dashboard 接入

frontend-v2 的 app/style.css 只加载 btc-theme-C.css。变量挂在 body[data-btc-theme="C"] 上。卡片之间用 --gap，卡片内部用 --pad，模块之间用 --section，内容区额外左右留白用 --margin。保留页面容器的自动居中。

组件样式按区域启用。在需要使用主题组件的父容器设置 data-btc-ui，其后代即可使用 .btc-card、.btc-metric 等类。避免在整页启用，以免影响同名旧组件。

## 全局样式

以 tokens/btc-theme-C.css 为主。btc-tokens.css 和 btc-typography.css 是分步导出，供核对，避免重复加载。接入时将通用变量限定在 Dashboard 范围，防止覆盖其他页面。

| 属性 | 桌面 | 手机（≤640px） |
|---|---:|---:|
| 外侧留白 | 4px | 8px |
| 模块间距 | 16px | 20px |
| 卡片间距 | 12px | 12px |
| 卡片内边距 | 16px | 16px |
| 卡片圆角 | 24px | 14px |

页面和卡片均为 #FFFFFF，卡片边框宽度 0，参考边框色 #DCE1E8，阴影为 `0 8px 28px 0px #192B461F`。

字体按 Arial、PingFang SC、Microsoft YaHei、sans-serif 顺序回退。数字使用 tabular-nums。

| 用途 | 桌面/手机字号 px | 字重 | 行高倍数 | 颜色 |
|---|---|---:|---:|---|
| 页面标题 | 26/22 | 600 | 1.35 | #191E27 |
| 主价格 | 42/34 | 700 | 1.2 | #191E27 |
| 模块标题 | 19/17 | 600 | 1.4 | #191E27 |
| 指标数值 | 28/24 | 600 | 1.3 | #191E27 |
| 标签 | 14/14 | 500 | 1.5 | #465264 |
| 正文 | 14/14 | 400 | 1.7 | #394557 |
| 注释 | 12/12 | 400 | 1.55 | #667183 |
| 坐标轴 | 12/12 | 400 | 1.4 | #667183 |
| 上涨/下跌 | 14/14 | 600 | 1.4 | #07815D / #C34645 |

## 组件与适用范围

- 图表 B。BTC #F7931A，200 日均线 #3268DC，实现价格 #8553CA。线宽 2px，底部图例，网格开启。方案名为渐变面积，保存时 area=false，关闭面积填充。样稿开启背景区间与副图，仅在已有对应内容时沿用。保留图例切换和日期选择，提示框尽量避开曲线。
- 表格 B。斑马纹，上下内边距各 15px。已有评分条、数值颜色和标签沿用样稿样式。每页 5 条、综合评分降序、按绝对值排序回撤是策略样稿设置，不覆盖各表当前行为。
- 卡片 C。卡片内部左右分栏，状态用圆点加文字，提示用白色浮层。样稿迷你图为 30 天。保留原有周期、字段和卡片位置，不额外添加图表。
- 导航 D。常驻可折叠侧栏，样稿收起为图标，开启吸附，关闭面包屑、副标题和更新时间。若现有导航位置不同，先保留原位置和交互。已有说明和更新时间继续显示。侧栏切换涉及布局变更时单独列出。

## 待确认项

四份 JSON 的 brand 均为 #F7931A。网站最终品牌色尚未独立核实，暂沿用项目现有品牌变量，与 BTC 曲线分开维护。未找到系统状态的定稿配置或独立样稿，保留原有加载、空数据、异常及其他状态。

## 可复制给 Codex 的开发指令

请先阅读 design-system/DESIGN_SYSTEM.md 和对应的 CSS、JSON、HTML。仅迁移首页视觉，复用公共组件和样式变量。现有页面决定内容、位置、顺序、信息层级和功能。禁止增删或合并模块，保留全部文案、数据绑定、接口、计算公式、阈值、回测与策略逻辑。不要写入样稿数据、固定日期或覆盖现有坐标模式、排序、分页及筛选。视觉要求与保留内容冲突时保留原页面行为，列出冲突。完成后提供桌面与手机预览，等待确认再迁移其他页面。

验收时使用同一数据快照对照迁移前后结果，逐项核对指标、图表、表格和导航入口。测试日期选择、图例切换、悬停提示、筛选排序和移动端操作，确认文字没有截断、页面没有意外横向溢出。
