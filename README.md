<div align="center">

# 皇家马岗园林 · MGCollege v1.15

**在南方医科大学顺德校区自由漫游，或约上朋友开一局。**

第一份普通外卖送完，手机上会出现一份没署名的订单。一碗双皮奶，一枚红书签，收件人在图书馆靠窗的位置。也可以先去西广场给车换个颜色，打开车载电台，等朋友上线跑一场派对杯。

**单人离线可玩 · 最多 8 人联机 · 键鼠与触屏操作**

<a href="https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/MGCollege.zip"><img alt="下载游戏 ZIP（推荐）" src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD%E6%B8%B8%E6%88%8F-ZIP%20%28%E6%8E%A8%E8%8D%90%29-2ea44f?style=for-the-badge&logo=files&logoColor=white"></a>
<a href="#community"><img alt="QQ 交流群 1140923735" src="https://img.shields.io/badge/QQ%E7%BE%A4-1140923735-12B7F5?style=for-the-badge&logo=tencentqq&logoColor=white"></a>
<a href="game/docs/creator-support.md" title="支持创作者"><img alt="支持创作者" src="https://img.shields.io/badge/%E6%94%AF%E6%8C%81%E5%88%9B%E4%BD%9C%E8%80%85-b42356?style=for-the-badge&logo=githubsponsors&logoColor=white"></a>

**[推荐下载 ZIP](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/MGCollege.zip)**，解压后用 Chrome 或 Edge 打开 `MGCollege.html`。直接在 GitHub 查看 HTML 可能只会看到代码。

<a id="trailer"></a>

<a href="https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/media/MGCollege-v1.13-After-Class.mp4"><img src="media/screenshots/MGCollege-v1.13-After-Class.webp" alt="《下课了，来一局？》实机预览，点击下载完整版。新政楼前漂移、景湖派对和虹桥跳水。" width="100%"></a>

**[下载 v1.13 实机宣传片《下课了，来一局？》](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/media/MGCollege-v1.13-After-Class.mp4)** · 66 秒 · 1080p · MP4

<img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2.0-990000?logo=webgl&logoColor=white">
<img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white">
<img alt="cannon-es" src="https://img.shields.io/badge/%E7%89%A9%E7%90%86-cannon--es-ff6f00">
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white">
<img alt="离线可玩" src="https://img.shields.io/badge/%E7%A6%BB%E7%BA%BF-%E5%8D%95%E6%96%87%E4%BB%B6%E5%8F%AF%E7%8E%A9-3fb950">

[北门广场](#north-gate) · [今天去哪里](#today) · [派对游戏与赛车](#party) · [联机开房](#online) · [新版操作](#controls) · [实机视频](#videos) · [更新记录](game/docs/CHANGELOG.md#v115) · [参与开发](.github/CONTRIBUTING.md)

</div>

<a id="north-gate"></a>

## v1.15 北门广场

![从铺石广场望向北大门，主拱下是中央保安亭，右侧是值勤岗](game/docs/verification/north-gate/release-play.jpg)

穿过门前的石铺广场，主拱下就能看到中央保安亭。靠近左边或右边的车道，对应的闸杆会自动抬起。和朋友各走一边，能看到两支闸杆一起升起。想找值勤的保安，去门楼右侧的值勤岗。

[查看闸门近景、手机画面和改造前后对比](game/docs/verification/north-gate/regressions.md)

<a id="today"></a>

## 今天去哪里

<table>
<tr>
<td width="23%"><img src="game/docs/verification/phase3/09-today.jpg" alt="手机今天页：主线、角色委托、当前聚点和每日任务"></td>
<td width="77%"><img src="game/docs/verification/phase3/05-custom.jpg" alt="西广场车衣改装铺：预览变色车身、轮毂和灯光，确认费用后再付款"></td>
</tr>
</table>

**接一份订单。** 按 `U` 或点右上角手机，打开「今天」，点主线旁的「带我去」。按 `J` 翻开日记，查看下一步、已知线索和校园声望。六位角色各有三段委托，完成后能拿到专属纪念品。

**开去西广场。** 点小地图，打开「改装」图层，选择「车衣改装铺」。跟着蓝色路线开进工位，停稳后按 `E` 或点互动提示。先试颜色、质感和拉花，满意再付款。

<table>
<tr>
<td width="50%"><img src="media/screenshots/MGCollege-v1.12-hex.webp" alt="从角色身后看景湖上的单层六角地板和前方对手"></td>
<td width="50%"><img src="media/screenshots/MGCollege-v1.12-routes.webp" alt="三条环校赛道在地图上标出了起点、方向和途经地标"></td>
</tr>
<tr>
<td align="center"><b>六角地板</b><br>一层，1,027 块砖。踩过的砖会掉，跳之前先看好下一步。</td>
<td align="center"><b>环校赛车</b><br>看路线选车。沿校园外环跑一圈，或穿过文化广场和虹桥。</td>
</tr>
</table>

<a id="party"></a>

## 派对游戏与好友赛车

找不到想玩的项目时，可以点「随机一局」，也可以从收藏和最近玩过的项目里选。房主可发起三站或五站派对杯，按累计积分排出名次。

打开右上角快捷菜单，或按 `↑` / `U` 拿出手机，点 **「派对游戏」**。每个项目都能在开局前选 **2 到 8 人**，人数包括自己。可以独自挑战电脑，也可以在同一房间邀请好友，空位由电脑补齐。

| 想玩什么 | 菜单里的 28 个项目 |
| --- | --- |
| 派对闯关 · 14 款 | 画地为牢、皇冠争夺、彩格快跑、夺旗接力、移动占点、射击大作战、一二三木头人、传炸弹、变身躲猫猫、车球大战、六角地板、旋转横杆、抢椅子、落水大乱斗 |
| 牌桌 · 4 款 | UNO、斗地主、猜拳、五子棋 |
| 运动对决 · 7 项 | 哑铃弯举、引体向上、罚球、60 米短跑、龙舟鼓点、景湖游泳、炫舞斗舞 |
| 好友赛车 · 3 条赛道 | 图书馆与凌云塔环线 3.09 公里、马岗校园外环赛 3.08 公里、四园书院穿梭赛 2.37 公里。每条路线均可选小汽车、小电驴或自行车。 |

**画地为牢** 走出自己的色块，绕一圈回来就能占下围住的地。两条线相交时会出现一个金色方框，双方都能从当前位置继续画。90 秒后占地最多的人赢。

**射击大作战** 在图书馆广场、凌云塔、景湖西岸、虹桥两岸选一处开局，之后可沿校园道路自由移动。步枪和狙击枪随时切换，击倒对手记 1 分，3 秒后随机复活。个人混战或 1 对 1 到 4 对 4，三分钟比总击倒数。

**经典水战** 在手机「赛事」中选地图和队伍人数，默认在虹桥两岸打 4 对 4。到蓝色水桶旁补水，先淋透对手 12 次的队伍获胜。

**传炸弹** 每轮只有一颗炸弹。**抢椅子** 坐稳就锁座。**车球大战** 在 92 米 × 52 米的场地上比赛，正常撞球贴地传，起跳翻滚能把球挑起来。

**老玩家先记这几个键。** `F` 上下车，长按 `B` 选车，数字键 `1` 到 `4` 改为武器栏。靠近好友按 `G` 邀请互动，按 `Y` 开关语音。[查看完整键位](#controls)

## ✨ 游戏特色

<table>
<tr>
<td width="50%" valign="top">

**🏫 真实校园**
按校方资料与 OpenStreetMap 考证还原道路、建筑与室内，可从任意方向自由探索。

</td>
<td width="50%" valign="top">

**🚲 骑行、游泳与航拍**
从虹桥翻栏入水，游向景湖东阶。两只黑天鹅会游到湖心，也会上岸走到草地上。

</td>
</tr>
<tr>
<td valign="top">

**📱 手机、外卖与赛事**
按 `U` 打开「马岗 One」，接收派对邀请、取餐送餐、参加环校赛、射击大作战和定向越野。手机里的「医学题库」可以练习生理学、生物化学、组织学与胚胎学、病理学、病理生理学和解剖学，支持分科、混合练习和错题重做。

</td>
<td valign="top">

**👥 会生活的同学与联机**
课间结伴上下课、牵手散步、球场打球；右上角「联机房间」开房最多 8 人，一起逛校园、开车兜风、玩「派对游戏」和牌桌。

</td>
</tr>
</table>

## 🎮 开始漫游

1. [下载游戏 ZIP（推荐）](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/MGCollege.zip)，将 `MGCollege.zip` 解压到本地文件夹。
2. 在解压后的文件夹中，用支持 **WebGL 2** 的浏览器（Chrome、Edge 等）打开 `MGCollege.html`。单人游玩无需安装，也无需联网。

如需**单独下载 HTML**，请打开 [MGCollege.html 文件页](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/main/MGCollege.html)，点击文件右上角的下载箭头 **Download raw file**，再用浏览器打开下载好的文件。若点击 **View raw** 后只看到代码，请改用上方的 ZIP。

> [!TIP]
> ZIP 里的游戏与单文件版相同，另附操作说明、版本校验值和授权声明。音效及配乐的来源请看[声音鸣谢](game/src/presentation/audio/CREDITS.md)或压缩包里的 `CREDITS.md`。
> 游戏进度保存在当前浏览器中。可从暂停菜单的「存档与控制」导出或导入进度，导入前自动备份。相册照片请另行下载。

<a id="online"></a>

## 🌐 联机房间

1. 按 `U` 打开「马岗 One」，进入 **「聊天」** 创建房间，把 **6 位房号** 发给朋友。对方在同一页面输入房号加入。也可以从右上角的「联机房间」进入。
2. 按 `回车` 给全房间发消息，或在手机里点好友的名字发私信。聊天首页可以关闭打字预览。按 `Y` 开麦或闭麦，校园里离得越近听得越清楚，同一局派对闯关里跑远了也能听见。
3. 点「派对游戏」，选项目和人数，邀请好友。朋友能在游戏内手机上直接点「加入」。好友赛车也可以混编电脑车手。

真人双人局默认不带彩头。双方可自愿约定 10、50 或 100 枚校园游戏币，确认后开局。双方核对赛果后，输方扣除约定金额，赢方收到同额游戏币。平局、取消或中途掉线不结算，重赛默认不带彩头。只使用游戏内虚拟余额。

<details>
<summary>连接方式、语音权限和同步范围</summary>

房号联机优先尝试 WebRTC 直连。直连受限时，游戏数据可以通过公共 WSS 中继传输。同一台设备的多个标签页也能离线互通。选择「口令直连」后，双方互发邀请和应答口令即可连接。

语音需要麦克风权限和点对点直连。如果房间能加入却听不到对方，请检查浏览器权限和网络是否允许直连。自由漫游时，相距 36 米及以上听不到彼此。

联机同步位置、动作、穿搭、载具、乘客和聊天气泡。进入室内后，只有同一房间的玩家能互相看见。房主可以选择同步时间和天气。

</details>

## 📸 校园生活

<table>
<tr>
<td width="50%"><img src="media/screenshots/lake-dusk.webp" alt="黄昏的景湖西阶，水面倒映晚霞，岸边停着龙舟"></td>
<td width="50%"><img src="media/screenshots/ride.webp" alt="早晨骑单车穿过南方大道"></td>
</tr>
<tr>
<td align="center"><sub>🌇 黄昏的景湖西阶与龙舟</sub></td>
<td align="center"><sub>🚲 早晨骑车穿过南方大道</sub></td>
</tr>
<tr>
<td><img src="media/screenshots/rain.webp" alt="雨天撑伞走在校道上，身旁驶过电动车"></td>
<td><img src="media/screenshots/aerial-view.webp" alt="航拍俯瞰景湖、凌云塔、教学区与运动场"></td>
</tr>
<tr>
<td align="center"><sub>🌧️ 雨天撑伞走过校道</sub></td>
<td align="center"><sub>🛩️ 航拍俯瞰景湖与教学区</sub></td>
</tr>
<tr>
<td><img src="media/screenshots/anatomy.webp" alt="局解实验室里的骨骼模型与实验台"></td>
<td><img src="media/screenshots/canteen.webp" alt="午饭时间陶然轩餐厅门前的同学"></td>
</tr>
<tr>
<td align="center"><sub>🦴 局解实验室</sub></td>
<td align="center"><sub>🍜 午饭时间的陶然轩餐厅</sub></td>
</tr>
</table>

<p align="center"><sub>以上均为游戏实机画面，截图时隐藏了界面按钮</sub></p>

### 🗺️ 第一天推荐路线

| 时段 | 去哪里 | 做什么 |
| :---: | --- | --- |
| ☀️ 上午 | 秋实堂四栋二楼局解实验室 | 找毕老师抽问，答错的题会留在医学题库里 |
| 🌤️ 午后 | 综合馆社团活动室 | 找许欣怡，试着用 600 元办一场活动，再到约好的场地跟负责人碰面 |
| 🌇 傍晚 | 景湖西阶 | 找阿泽划龙舟，或者直接跳水自由游泳 |
| 🌙 夜晚 | 如意坊 | 找红阿姨吃碗 12 元的面；宿舍大门午夜关到早上六点 |

按 `J` 翻开「校园日记」，查看[三场饭局的邀请和赴约地点](game/docs/gameplay/README.md#v102-饭局)，收集六张合影。也可以打开[医学题库](game/docs/architecture/medical-cards.md)，重练毕老师抽问时答错的题。更多人物的地点与作息见[玩法说明](game/docs/gameplay/README.md)。

<a id="controls"></a>

## ⌨️ 游戏说明与操作

**漂移看场景。** 在校园里开车，按住 `空格` 再按 `A` 或 `D` 过弯。玩车球大战时，用鼠标右键或 `F` 漂移。

| 步行 | 键盘与鼠标 |
| --- | --- |
| 移动 | `WASD` 移动，按住 `Shift` 奔跑，按住 `C` 快走，`空格` 跳跃 |
| 视角 | 拖动鼠标转动，滚轮调整距离，`V` 切换视角 |
| 出拳与闪避 | 鼠标左键或 `R` 出拳，`WASD` 配合 `L` 闪避。步行和快走相遇会让路，跑步正面撞到才可能摔倒 |
| 互动 | `E` 进门、交谈、坐下、交餐；`G` 和身边的朋友握手、拥抱、公主抱、亲亲（对方 `E` 同意，`N` 拒绝）；`Q` 动作转盘 |
| 手机「马岗 One」 | `↑` 或 `U` 打开「今天」、聊天、派对游戏、外卖、赛事、活动、商城、钱包和操作手册 |
| 背包与日记 | `I` 背包；`J` 日记，查看主线、声望、饭局、医学题库和自由活动 |

| 载具 | 键盘与鼠标 |
| --- | --- |
| 上下车 | `F` 上车、下车、抢车；短按 `B` 切换单车，长按 `B` 打开出行转盘 |
| 驾驶 | `W` / `S` 油门与倒车，`A` / `D` 转向，`空格` 刹车，`Shift` 加速 |
| 漂移与氮气 | 汽车或电动车行驶时按住 `空格` 加 `A` / `D` 漂移。仅在比赛时能攒氮气、按 `N` 喷射或长漂移后短暂提速 |
| 车上 | `H` 车灯，按住 `C` 回头看，`K` 喇叭，停车后 `O` 开车门 |
| 车载电台 | `[` 上一台，`]` 下一台，反斜杠开关电台；触屏点台名旁的箭头或电源键 |

| 地图与其他 | 键盘与鼠标 |
| --- | --- |
| 地图 | `M` 或点小地图打开大地图，可选图层和目的地；`G` 建筑目录（身边没有朋友时），`H` 全校总览（步行时） |
| 拍照与航拍 | `P` 拍照，`Z` 无人机（机上 `R` 环绕），`Esc` 退出 |
| 设置 | `O` 天气、画质、声音，`T` 时段，`F2` 隐藏界面，`Esc` 暂停 |
| 景湖游泳 | 从东阶或西阶下水，也可在虹桥中段靠近栏杆，面向湖面按 `空格` 或点「翻越栏杆跳水」。`WASD` 游泳，`E` 上岸 |

| 联机与派对 | 键盘与鼠标 |
| --- | --- |
| 联机房间 | 从派对大厅或右上角菜单进入「联机房间」，也可以在手机「聊天」里建房、加入或发起派对 |
| 聊天 | 手机「聊天」：公共频道、私信、实时看到对方打字；房间里按 `回车` 直接发言 |
| 语音 | 房间里点左下角「开麦」或按 `Y`，离得越近声音越大 |
| 派对闯关 | `WASD` 移动，`空格` 跳，左键或 `R` 出手，`Shift` 冲刺，近战时 `C` 闪避，`Esc` 退出 |
| 派对镜头 | 移动鼠标、右键拖动或 `Q` / `E` 转向，中键开关鼠标跟随。滚轮调整距离，`H` 切换近景与广角。手机单指转向，双指缩放 |
| 落水大乱斗 | 右键或 `F` 抓起对手，再按一次朝鼠标方向扔。`Shift` 冲撞，扑空会踉跄 |
| 变身躲猫猫 | 躲藏时用右键或 `F` 变身。搜寻时用左键或 `R` 试探可疑物品，打错会被震晕 |
| 射击大作战 | 鼠标转向，左键开火，右键瞄准，`1` 步枪，`2` 狙击枪，`R` 换弹，`Shift` 奔跑 |
| 车球大战 | 左键或 `Shift` 加速，右键或 `F` 漂移，`空格` 起跳后再按一次翻滚，`V` 切换球镜头 |

📱 手机可用摇杆和扇形菜单操作。右上角菜单可选性别、服装花色和学院。详见[完整操作指南](game/docs/guides/PLAY.txt)。

<a id="videos"></a>

## 实机视频与预告

**[v1.13 实机宣传片 · 66 秒](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/media/MGCollege-v1.13-After-Class.mp4)** · [回到动态预览](#trailer)

虹桥上收到好友邀请，下一秒就坐进了赛车。环校跑完一圈，接着开车踢球、传炸弹，再看八个人怎么抢七把椅子。

[v1.10 宣传片 · 60 秒](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege-v1.10-Trailer.mp4) · [动作预告《夜宵行动》](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege-v1.02-Night-Run.mp4) · [剧情预告《第六张凳子》](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege-v1.02.mp4) · [顺德校区实机航拍](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/Shunde-Explorer-Scenic.mp4) · [景湖全景](media/screenshots/banner.webp)

<a id="community"></a>

## 💬 加入交流群

<div align="center">

<img alt="QQ 交流群 1140923735" src="https://img.shields.io/badge/QQ%20%E4%BA%A4%E6%B5%81%E7%BE%A4-1140923735-12B7F5?style=for-the-badge&logo=tencentqq&logoColor=white">

**QQ 群号：`1140923735`**

<a href="media/qq-group.png"><img src="media/qq-group.png" alt="雲游順德 QQ 交流群二维码，群号 1140923735" width="231"></a>

用 QQ 扫码加入「雲游順德」，也可以搜索上方群号。

反馈 Bug、分享截图、提建议、聊校园回忆，都欢迎进群。

**[支持创作者](game/docs/creator-support.md)** · 喜欢这次校园漫游？点击进入查看微信或支付宝自愿赞赏码，支持我继续完善顺德校区。

</div>

也可以在 [Issues](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/issues) 提交问题，或阅读[参与开发](.github/CONTRIBUTING.md)贡献代码。

**Claude** 和 **Codex** 参与了游戏开发，分版本记录见[贡献记录](.github/CONTRIBUTING.md#v115-贡献记录)。

## 🛠️ 本地开发

开发工程位于 `game/` 目录，使用 Three.js 渲染场景，cannon-es 模拟碰撞，Vite 构建离线页。正式模型和贴图已随仓库提供。开发建议使用 Node.js 26 与 npm，浏览器回归需要本机 Chrome。美术制作另用 Blender 和 Python。

```sh
cd game
npm ci
npm run dev
```

<details>
<summary><b>检查、构建与发布</b></summary>

<br>

从[功能索引](game/docs/architecture/module-index.md)查找代码、资源和对应测试。开发入口是 `game/index.html`，离线候选页是 `game/dist/index.html`。修改导入或资源引用后用 `npm run docs:dependencies` 更新[依赖清单](game/docs/architecture/dependencies.md)，再运行以下检查。

```sh
npm run check:repo
npm run build
npm test
npm run test:semester
npm run test:offline
```

`npm run build:offline` 与普通建置等价。确认待发布的源码范围后运行 `npm run release:offline`，该命令重新建置、离线验收并核对压缩包，成功后更新根目录的 HTML 和 ZIP。详见[建置与发布](game/docs/architecture/release.md)。

</details>

<details>
<summary><b>目录结构</b></summary>

<br>

| 目录 | 用途 |
| --- | --- |
| `game/src/` | 游戏逻辑、场景、运行模型和贴图 |
| `game/art/`、`game/data/` | 可编辑模型、设计图、地图输入和资料清单 |
| `game/docs/`、`media/` | 工程文档、校园考证、正式展示截图与视频 |
| `game/tools/`、`game/tests/` | 生成与发布脚本、自动化测试 |
| `game/dist/`、`local/` | 可重建候选页、本地备份与开发输出，不提交 |

</details>

[游戏工程](game/) · [文档目录](game/docs/README.md) · [项目结构](game/docs/architecture/overview.md) · [模型与素材](game/docs/architecture/asset-pipeline.md) · [更新记录](game/docs/CHANGELOG.md) · [功能索引](game/docs/architecture/module-index.md)

## 📄 素材与声明

本游戏取材于南方医科大学顺德校区，由个人独立制作，不代表校方立场。剧情与对战均属虚构，请勿在现实中模仿危险行为。详见[安全政策与免责声明](SECURITY.md#免责声明)。

<details>
<summary>展开查看素材来源与授权</summary>

<br>

地图位置和建筑考证见[校园资料](game/docs/campus/Campus-evidence.md)与[校方来源清单](game/data/manifests/campus-references.json)。照片、图纸等权利归各自权利人所有，未经确认可再发布的原始材料仅在本地保存。角色局部几何采用 MakeHuman 社区 HM08 的 CC0 数据，详见[角色工程说明](game/docs/characters/Character-build.md)。第三方运行库授权见离线页和 ZIP 内 `LICENSES.txt`。

人物共用 45 段动画，其中整合了重定向后的 Mixamo 动作，包括步态、挥手、踩水、倒地与起身。[动画制作与素材范围](game/docs/characters/Mixamo.md)列有来源及处理流程。原始 FBX 和本地制作缓存不随仓库分发。仓库目前未指定统一开源许可证。

</details>

<div align="center">

<sub>非官方校园游戏。人物、剧情与作息为游戏设定。地图数据 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></sub>

</div>
