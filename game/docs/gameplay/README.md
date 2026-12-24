# 校园玩法

[操作指南](../guides/PLAY.txt) · [饭局与毕业册](#v102-饭局) · [医学题库](../architecture/medical-cards.md) · [校区航拍](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/Shunde-Explorer-Scenic.mp4)

<details>
<summary>第一天去哪儿 · 实机截图与推荐路线</summary>

| 时间 | 地点 | 活动 |
| --- | --- | --- |
| 上午 | 秋实堂四栋二楼 | 找毕老师参加解剖随堂考 |
| 午后 | 综合馆社团活动室 | 找许欣怡，试着用 600 元办一场活动 |
| 傍晚 | 景湖西阶 | 找阿泽划龙舟，或从石阶跳水游向虹桥 |
| 夜晚 | 如意坊 | 找红阿姨吃碗 12 元的面，记得午夜前回宿舍 |

| [景湖全景](../../../media/screenshots/banner.webp) | 南方大道 |
| --- | --- |
| ![景湖西阶与龙舟](../../../media/screenshots/lake-dusk.webp) | ![骑行](../../../media/screenshots/ride.webp) |
| ![雨天校道](../../../media/screenshots/rain.webp) | ![景湖与教学区航拍](../../../media/screenshots/aerial-view.webp) |
| ![局解实验室](../../../media/screenshots/anatomy.webp) | ![陶然轩餐厅](../../../media/screenshots/canteen.webp) |

</details>

## 玩法与开发索引

從[功能索引](../architecture/module-index.md)查找入口。`src/core/main.js` 的 `proximity` 將附近互動交給 UI，活動結束後要恢復行走與視角控制。

| 玩法 | 實作 | 回歸 |
| --- | --- | --- |
| 商品、銀行、背包 | [商品](../../src/gameplay/shopping/commerce-catalog.js)與[錢包](../../src/gameplay/economy/commerce-wallet.js) | [結帳與存檔](../../tests/gameplay/commerce-wallet.mjs) |
| 宿舍、教室與自習 | [宿舍](../../src/gameplay/dormitory/dorm.js)、[教室](../../src/gameplay/study/classroom.js)、[自習](../../src/gameplay/study/study.js) | `npm run test:study`、`npm run test:offline` |
| 運動、社交、攝影 | [運動](../../src/gameplay/sports/)、[社交](../../src/gameplay/social/)、[攝影](../../src/gameplay/photography/) | [自由探索](../../tests/integration/free-roam.mjs)、[相冊](../../tests/gameplay/album.mjs) |
| 景湖跳水與游泳 | [兩岸與橋墩判定](../../src/physics/movement/lake-entry.js) | [岸線](../../tests/physics/lake-entry.mjs)、[實機](../../tests/integration/jing-lake.mjs) |
| 校園日記中的地標翻牌、花雨節拍與校園拼影 | [小遊戲](../../src/gameplay/social/campus-arcade.js) | [計分、重玩、存檔與觸控](../../tests/gameplay/campus-arcade.mjs) |
| 社團邀約與學生會 | [比賽](../../src/gameplay/sports/club-games.js)、[策劃](../../src/gameplay/social/student-union.js) | [勝負和重賽](../../tests/gameplay/club-games.mjs)、[現場對話](../../tests/integration/semester.mjs) |
| 篮球、羽毛球、乒乓球、网球 | [球的飞行与计分](../../src/gameplay/sports/court/ball-flight.js)、[隔网对战](../../src/gameplay/sports/court/racket-match.js)、[半场单挑](../../src/gameplay/sports/court/street-ball.js) | [规则](../../tests/gameplay/court-rules.mjs)、[勝負和重賽](../../tests/gameplay/club-games.mjs) |
| 手机、外卖、赛车、水枪、定向越野、道具 | [任务管理](../../src/gameplay/missions/missions.js)、[手机应用](../../src/presentation/phone/phone-apps.js) | [规则与存档](../../tests/gameplay/missions-rules.mjs) |
| 情侣、固定人物、医学生黑话 | [情侣](../../src/actors/npc/campus-couples.js)、[人物](../../src/narrative/characters/named-profiles.js)、[黑话](../../src/narrative/events/jargon.js) | [情侣与日程](../../tests/actors/campus-social-people.mjs)、[规则](../../tests/gameplay/court-rules.mjs) |
| 房间配色与摆设 | [配色](../../src/world/interiors/room-themes.js)、[摆设](../../src/world/interiors/room-decor.js) | [规则](../../tests/gameplay/court-rules.mjs) |
| 医学复习 | [题库和导入说明](../architecture/medical-cards.md) | [原题校验与进度](../../tests/gameplay/medical-practice.mjs)、[毕老师和错题复习](../../tests/gameplay/medical-browser.mjs) |
| 饭局与毕业册 | [剧情](../../src/narrative/events/banquets.json)、[座位和解锁](../../src/narrative/events/banquet-rules.js)、[互动](../../src/narrative/events/banquets.js) | [全部排法与结局](../../tests/narrative/banquets.mjs)、[离线流程](../../tests/integration/banquets.mjs) |
| 原创配乐 | [曲目清单](../../src/presentation/audio/audio.json)、[播放与淡入淡出](../../src/presentation/audio/score.js) | [声音设置](../../tests/presentation/environment.mjs)、[离线音频](../../tests/integration/banquets.mjs) |

## v1.02 饭局

按 `J` 或用快捷菜单进入「校园日记 → 饭局」。选「前往」到桌边，按 `E` 或点「饭局 · 查看约定」，再选「赴约」。各场次从起始时刻开放，到结束时刻关闭。错过可以用时间与天气设置重新调时。饭局不会扣款。

| 饭局 | 地点和时间 | 取得邀请 |
| --- | --- | --- |
| 歪歪的篮球 | 如意坊二楼小吃街 18:00 至 21:00 | 在图书馆自习室捡起饭卡，交还综合馆主球场的阿岑 |
| 双皮奶的倒影 | 陶然轩一楼自选餐厅 16:30 至 19:30 | 4102 曾获满分，或及格后在小满的复习纸条或饭局页完成校对 |
| 夜宵你话事 | 如意坊二楼小吃街 20:30 至 22:30 | 找陈宇航参加篮球单挑，获胜一次或连续完整落败两场。中途退出不计 |

三桌顺序自由。点选人物和座位，按提示可以保留已经排对的座位。每桌两张照片，重拍保留原照片。三桌都完成后，每桌最后一次选择的掌镜人决定结局。再约如意坊、挪开书袋，十秒倒数后可看到另一段尾声。日记只保存选择和收集记录，无需摄像头。

谭穗在 14:00 至 17:00 到得月桥，雨天改在图书馆前廊，17:00 至 20:00 在如意坊二楼。骆子言在 15:00 至 18:00 到秋实堂一栋五楼数字语音室，18:00 至 21:00 到如意坊南门，雨天留在语音室。

## 到哪裡碰面

以下為遊戲內時間。開啟人群顯示，步行到對方身邊，按 `E` 或點交談。活動開始前可以婉拒，提前退出不計成績。接下學生會的申請後，仍要找對應負責人赴約。

| 地點 | 人物 | 常見時段 | 可參與的活動 |
| --- | --- | --- | --- |
| 綜合館社團活動室 | 許欣怡 | 12:00 至 15:00 | 學生會策劃、宣傳與後勤 |
| 秋實堂一棟一樓舞房 | 許欣怡 | 15:00 至 21:30 | 雙人合練、街舞挑戰 |
| 綜合館主球場 | 陳宇航 | 14:00 至 16:30 | 半場籃球單挑 |
| 綜合館社團活動室 | 周予安 | 16:00 至 18:00 | 乒乓球擂台 |
| 綜合館羽毛球室 | 梁嘉文 | 18:30 至 21:30 | 羽毛球單打 |
| 田徑場西入口或西直道 | 黃子軒 | 晴天 15:00 至 19:30 | 定向越野 |
| 景湖西階 | 鼓手阿澤 | 天氣合適時 07:00 至 19:00 | 龍舟隊、游泳競速 |
| 秋實堂四棟二樓局解實驗室 | 畢老師 | 全天 | 解剖隨堂問答 |

景湖自由游泳不受比賽、時段或人群密度限制。從東階或西階走向兩艘長艇之間的水道，走過最後一級便會自動游泳。也可在靠水的最後兩級跳下。上岸時靠近開闊岸段或石階，遠離岸邊時可返回原入水處。橋面保留普通跳躍。

跨活動的完成條件和個人記錄見[事件和回憶](../narrative/README.md)。

## 动作预告《夜宵行动》

[观看电影宣传片 · 音乐音效版](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege-v1.02-Night-Run.mp4) · [查看封面](../../../media/screenshots/MGCollege-v1.02-Night-Run.webp)

阿穗在如意坊等你吃夜宵。接完电话，你只有三十秒赶过去，偏偏还有人请你靠边停车。

影片用 v1.02 的校园、人物、载具和原生动作拍摄。红色车漆、追逐走位、镜头、漫画定格、路线图、倒计时和追捕星标为预告片专门设计。限时赶赴夜宵是影片剧情，游戏中的饭局仍可自由赴约。路线底图使用游戏地图数据，© OpenStreetMap contributors。

电影版保留简体中文字幕，无角色配音。原创配乐采用 VSCO 2 Community Edition 乐器采样，动作与环境音效来自 Mixkit，猫叫录音来自 Freesound 的 Luke100000（Kitten meows，476918）。

### 仅更新声音

以下两组命令用于制作旧版普通话配音预告。[对白音轨](../../art/audio/night-run-dialogue.flac)和[混音脚本](../../tools/export/night-run-mix.py)保留了旧版声音，电影版的最终混音已包含在上方 MP4 中。

安装 FFmpeg、FFprobe、Python、NumPy 和 SciPy。在项目根目录执行以下命令即可复用现有画面和简体字幕。成片写入 `local/renders/night-run/redub/`。验收工具会逐帧比对画面，并检查响度、峰值和音画同步。

```powershell
python -B tools/export/night-run-mix.py --redub
node tools/validation/check-night-run.mjs local/renders/night-run/redub/MGCollege-v1.02-Night-Run.mp4 ../media/MGCollege-v1.02-Night-Run.mp4
```

需要重新配音时，另备 CUDA 版 PyTorch、`qwen-tts==0.1.1` 和本地 `Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice` 模型。校卫台、北门、阿穗、主角分别使用 Serena、Uncle_Fu、Vivian、Dylan。运行 `python -B tools/export/night-run-radio.py --model 模型目录`，在 `local/renders/night-run/dialogue/` 生成候选录音与对白音轨。可在[配音脚本](../../tools/export/night-run-radio.py)的 `EDIT` 表调整选段、起音和停顿，使用 `--edit` 直接重剪已有录音。试听新音轨时给混音命令追加 `--dialogue local/renders/night-run/dialogue/night-run-dialogue.flac`。游戏及常规混音均不加载语音模型。

### 重新制作

在 Windows 上安装项目依赖、Chrome、FFmpeg、Python、NumPy、SciPy 和 Pillow。字体目录可通过 `FILM_FONTS` 指定，具体文件见[剪辑脚本](../../tools/export/night-run.py)。在项目根目录执行下列命令，输出位于 `local/renders/night-run/`，不会覆盖正式影片或玩家存档。

```powershell
node tools/export/night-run-campus.mjs
node tools/export/night-run-road.mjs
node tools/export/night-run-cast.mjs
python -B tools/export/night-run-mix.py
python -B tools/export/night-run.py
python -B tools/export/night-run.py --share
```

## 宣传片《第六张凳子》

[观看成片](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege-v1.02.mp4) · [查看封面](../../../media/screenshots/MGCollege-v1.02.webp)

片中阿穗和阿洛的镜头使用游戏人物模型和动作，镜头位置、补光与手部姿势为拍摄单独调整。题库、饭局和选座画面由游戏直接采集。校园过场使用仓库中的[实机航拍](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/Shunde-Explorer-Scenic.mp4)与[早期游玩片段](../../../media/Shunde-Explorer-v1.00.mp4)，配乐为《如意坊加张凳》和《倒数十秒》。

在已安装工程依赖、Chrome、FFmpeg、Python、Pillow 和 NumPy 的环境中，从项目根目录依次运行以下命令。字体配置见[剪辑脚本](../../tools/export/banquet-trailer.py)。录制使用独立的浏览器环境，生成的素材、预览和影片位于 `local/renders/v102/`。

```powershell
node tools/export/banquet-scenes.mjs
node tools/export/banquet-portraits.mjs
python -B tools/export/banquet-trailer.py
```
