# 顺德校区如意坊的自助银行与商店

本页记录 2026 年 12 月 18 日的场景取材与游戏测试。三处入口均属[游戏目录](../../src/world/map/places.js)的如意坊 `site 24`。校方导览图把如意坊标作 27，见[高清导览图](../../src/world/map/guide-original.jpg)和[编号对照](Guide-evidence.md)。

## 实景依据

| 来源 | 能确认的内容 | 尚缺的证据 |
| --- | --- | --- |
| [南方医科大学学生联合会 2017 年新生攻略](https://www.sohu.com/a/168692609_658908) | “地点篇”的校园生活部分记载如意坊楼下有可玛特超市。 | 未核到当年的店内平面图和货架照片。历史店名保留在游戏中。 |
| [学生处 2023 年生活指南](https://www.smu.edu.cn/info/1139/25439.htm) | 顺德校区陶然轩旁的生活服务中心为如意坊。一楼有 711 便利店和饼屋，二楼有小吃街。 | 具体开间、收银台位置、店面大小与在售商品均待核。 |
| [2025 年南医招生热点问答转载](https://www.sohu.com/a/904182351_121702652) | 顺德校区生活设施部分列出超市和中国银行 ATM 机，同段还有陶然轩、景湖、虹桥及凌云塔等定位线索。 | 问答没有定位到哪个门洞，也没有说明有人工柜台。 |
| 项目全景 08 正面展开图（本機 `data/surveys/dorm-ref-08-front.jpg`）与全景说明（本機 `docs/characters/Model-notes.md`） | 正对如意坊横匾，左侧有银行灯牌、玻璃门、24 小时标志及自助服务牌，右侧楼梯旁有可玛特超市横牌、黄色告示与蓝色下挡板。 | 正面图只能辨认门面和相邻关系。镜头外的室内布局、具体拍摄年月及当前租户均待核。 |

本次还检索了学校官网、顺德校区管理资料、微信公开索引及银行网点相关信息。未取得能同时确认三处商铺当前经营状况和内部尺寸的原始资料。三个场景采用不同时期的校园记忆。校本部取款机、其他地区的同名便利店和校外支行均未用作室内定位依据。

## 空间与交互

- [南门原模型](../../src/world/buildings/residence-portals.js)的银行门把手中线约在局部横坐标 −8.92 米，可玛特招牌中心在 +11.28 米。`commerceDoors` 用 [ruyiPassage.at](../../src/world/map/layout.js) 把两处交互点变换到已有门廊前。7-Eleven 继续使用原 `shopDoor` 和原收银员。这些坐标用于模型配准，现场还需测量。
- [自助银行](../../../media/deep/commerce-offline-bank.png)以两台机器和分隔板为主。等候座、排队带、宣传牌、电子叫号屏、人工咨询柜台、工作人员及 09:00 至 17:00 的牌面内容都是游戏补充。24 小时标志来自门面。两台机器共用本地虚拟钱包。机器按键、运转声、出钞和伸手动作用于表现交易。
- [可玛特](../../../media/deep/commerce-offline-komart.png)有六组双面货架、后墙冷柜、入口购物篮、雪糕柜和收银台。[7-Eleven](../../../media/deep/commerce-offline-seven.png)沿用原中央柜台、侧架、保温柜与后墙冷柜。两店按货区设置价格牌和交互点。商品、单价、分区、灯光、自动玻璃门与购物学生均为模拟。[室内装配](../../src/gameplay/shopping/commerce-rooms.js)和[原便利店](../../src/gameplay/shopping/convenience.js)提供具体位置。
- [钱包](../../src/gameplay/economy/commerce-wallet.js)新存档的初始银行余额 2000 元、现金 200 元、校园卡 0 元，已有存档的余额不变。游戏以整数元记账。现金、校园卡和电子支付分别扣随身现金、校园卡和银行余额。可从银行向校园卡充值。三项合计不足 500 元时，可在 ATM 领取 500 元生活费。外卖、比赛和活动的奖金计入银行余额，手机商城依次从银行、校园卡和现金扣款。全部交易在浏览器本地完成，无真实账号或支付接口。
- `smu:commerce:v1` 单独保存余额、两店独立的未结算购物篮、已购买物品和最近 50 条交易。受浏览器本地存储和文件路径影响。禁用存储时仍可使用本次内存中的钱包。饮食消耗数量，装备可重复使用。手持、佩戴状态与正在进行的动画只在本次游戏内生效。
- [接口](../../src/gameplay/shopping/commerce.js)通过 `createCommerce` 提供 `use(point)`、`bag()` 和 `tick(t,dt,hero)`。后者在角色动画后执行。[道具](../../src/gameplay/shopping/commerce-props.js)负责同步 `state.handsBusy`。当前店铺有购物篮，或正在办理现金交易、手持物品、佩戴耳机时启用关节角色。其他店的已存购物篮不会一直占用角色双手。用餐另由 `state.eating` 控制。

## 验证记录

1. [钱包测试](../../tests/gameplay/commerce-wallet.mjs)运行命令为 `node tests/gameplay/commerce-wallet.mjs`。覆盖快捷金额、自定义金额、无效输入、余额不足、充值、两店独立购物篮、取消、三种支付、重复结账、物品消耗、读取损坏存档和存储写入失败。
2. [场景测试](../../tests/gameplay/commerce.mjs)运行命令为 `node tests/gameplay/commerce.mjs`。测试在 Vite 开发服务器中加载整校，通过测试钩子把玩家定位到门前及货架前，用实际交互键和菜单完成操作。核对银行 3 处、超市 18 处和便利店 16 处交互点的碰撞，以及出生点和接待员站位。另测拿篮、取消、支付、手持篮球、佩戴和摘下耳机、喝水与交易结束的角色切换。未逐段测试从校门步行到每个商品货架的路线。
3. [离线测试](../../tests/gameplay/commerce-offline.mjs)运行命令为 `node tests/gameplay/commerce-offline.mjs`。使用全新的 Chrome 离线会话直接打开现有 [MGCollege.html](../../../MGCollege.html)，通过 [HUD 辅助函数](../../tests/presentation/hud-helper.mjs)操作实际目录、室内互动及背包。核对断网标志、HTTP 请求、控制台错误、非空画面和刷新后的存档。通过版本的 SHA-256 为 `b128aad995f5ae49f3b64a5960818c1ed2bf449478fa2506b00cf3c1a0f09ac4`。

离线流程中，取出 500 元后再存入 257 元，现金为 1243 元。在可玛特购买两瓶水与一个篮球，现金扣 93 元后余 1150 元。喝水一瓶后背包还剩一瓶。刷新后背包与账目一致。随后在便利店使用电子支付买 8 元鱼蛋，银行余额为 99749 元。使用鱼蛋后对应库存清空。测试未发出 HTTP 请求，控制台无错误。

## 截图索引

| 流程 | 游戏实测截图 |
| --- | --- |
| 自助银行 | [大厅](../../../media/deep/commerce-offline-bank.png) · [取款](../../../media/deep/commerce-offline-atm.png) · [交易记录](../../../media/deep/commerce-offline-history.png) · [侧面取款动作，开发版](../../../media/deep/commerce-cash.png) |
| 可玛特 | [货架](../../../media/deep/commerce-offline-komart.png) · [选择饮料](../../../media/deep/commerce-offline-drinks.png) · [购物篮](../../../media/deep/commerce-offline-basket.png) · [扫码支付](../../../media/deep/commerce-offline-scan.png) |
| 使用与存档 | [持球](../../../media/deep/commerce-offline-gear.png) · [刷新后背包](../../../media/deep/commerce-offline-saved.png) |
| 7-Eleven | [店内](../../../media/deep/commerce-offline-seven.png) · [电子支付回执](../../../media/deep/commerce-offline-receipt.png) |
| 开发版手机视口 | [商品选择](../../../media/deep/commerce-mobile-shelf.png) · [付款](../../../media/deep/commerce-mobile-payment.png) · [背包](../../../media/deep/commerce-mobile-bag.png) |
