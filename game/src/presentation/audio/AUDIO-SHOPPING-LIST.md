# 录音补充清单

在 `game/` 下，把合法取得的原档放进 `.audio-candidates/` 对应子目录。运行 `node scripts/build-audio.mjs`，再运行 `npm run build`。切点及默认／备选由 `src/presentation/audio/sources.json` 控制。打开开发模式的 `/tools/audio/` 可对照旧版并从接缝前试听。

## 曲目（已逐页核对）

|场景|文件|曲名、作者、授权|建议区间（秒）|状态|
|---|---|---|---|---|
|白天|`music/simplicity.mp3`|[Simplicity](https://www.scottbuckley.com.au/library/simplicity/) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|白天|`music/home-was-you.mp3`|[Home Was You](https://www.scottbuckley.com.au/library/home-was-you/) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|白天|`music/etirwer.ogg`|[Etirwer](https://opengameart.org/content/etirwer) · Kistol · CC0|0–65.347，循环|本机已取得|
|白天 · 备选|`music/balance.mp3`|[Balance](https://opengameart.org/node/82431) · Komiku (Loyalty Freak Music) · CC0|0–69，循环|本机已取得|
|夜晚|`music/the-long-way-home.mp3`|[The Long Way Home](https://www.scottbuckley.com.au/library/the-long-way-home) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|夜晚|`music/a-small-fire-will-do.wav`|[A Small Fire Will Do](https://opengameart.org/comment/112856) · Cal McEachern (Trex0n) · CC0|0–64，循环|本机已取得|
|雨天与自习|`music/snow-drift.mp3`|[Snow Drift](https://freemusicarchive.org/music/holiznacc0/winter-lofi/snow-drift/) · HoliznaCC0 · CC0|0–92，循环|站点要求登录，请手动下载|
|雨天与自习 · 备选|`music/fire-place.mp3`|[Fire Place](https://freemusicarchive.org/music/holiznacc0/winter-lofi/fire-place/) · HoliznaCC0 · CC0|0–92，循环|站点要求登录，请手动下载|
|食堂傍晚|`music/shenyang.mp3`|[Shenyang](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600066&Search=Search) · Kevin MacLeod · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|追捕|`music/chase-wolfgang.ogg`|[Chase!](https://opengameart.org/node/81088) · Ted Kerr (Wolfgang_) · CC0|0–76.8，循环|本机已取得|
|追捕 · 备选|`music/chase.wav`|[Chase](https://opengameart.org/content/chase-0) · lifeasaghost · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|比赛|`music/happy-dance.mp3`|[Happy Dance](https://freemusicarchive.org/music/holiznacc0/power-pop/happy-dance-2/) · HoliznaCC0 · CC0|0–92，循环|站点要求登录，请手动下载|
|比赛|`music/funky-pop.mp3`|[Funky Pop](https://freemusicarchive.org/music/holiznacc0/power-pop/funky-pop/) · HoliznaCC0 · CC0|0–92，循环|站点要求登录，请手动下载|
|比赛|`music/pixel-sprinter.ogg`|[Pixel Sprinter](https://opengameart.org/node/155943) · Zane Little Music · CC0|0–34.285714，循环|已启用备选|
|主线|`music/sanctuary.mp3`|[Sanctuary](https://www.scottbuckley.com.au/2021/07/new-library-track-sanctuary/) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|结局|`music/echoes-of-home.mp3`|[Echoes Of Home](https://www.scottbuckley.com.au/library/echoes-of-home/) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|
|结局 · 备选|`music/amberlight.mp3`|[Amberlight](https://www.scottbuckley.com.au/2025/04/amberlight/) · Scott Buckley · CC BY 4.0|0–92，循环|待提供授权录音，试听确认乐句切点|

## 音效

优先 3–6 个变体。缺项不以合成音替代。新来源请在清单对应条目填上作者、原页、CC0 或 CC BY 4.0、实际切点，核对后设 `verified: true`。搜索页不是许可证明。

琴键暂用 `bell_02.ogg` 的单次铃声录音（主峰约 2908 Hz）变速播放，不是钢琴实录。如有已核实的钢琴中央 C 单音，放入 `sfx/piano-1.wav`（2–4 秒，单次），清单增加 `id: piano`、`keyboardHz: 261.625565`、`bus: effects` 的录音条目即可优先使用。[候选搜索：piano single note C4](https://freesound.org/search/?q=piano+single+note+C4)。

|类别|文件名|长度／循环|搜索词与候选入口|已收录变体|
|---|---|---|---|---|
|石板脚步|`sfx/stepStone-6.wav`|0.2–3 秒，单次|[step stone](https://opengameart.org/art-search-advanced?keys=step%20stone)|5|
|草地脚步|`sfx/stepGrass-6.wav`|0.2–3 秒，单次|[step grass](https://opengameart.org/art-search-advanced?keys=step%20grass)|5|
|瓷砖脚步|`sfx/stepTile-1.wav`|0.2–3 秒，单次|[tile footsteps](https://opengameart.org/art-search-advanced?keys=tile%20footsteps)|0|
|木地板脚步|`sfx/stepWood-6.wav`|0.2–3 秒，单次|[step wood](https://opengameart.org/art-search-advanced?keys=step%20wood)|5|
|楼梯脚步|`sfx/stepStair-1.wav`|0.2–3 秒，单次|[stairs footsteps](https://opengameart.org/art-search-advanced?keys=stairs%20footsteps)|0|
|涉水|`sfx/stepWater-4.wav`|0.2–3 秒，单次|[step water](https://opengameart.org/art-search-advanced?keys=step%20water)|3|
|车辆怠速|`sfx/idle-2.wav`|8–20 秒，循环|[idle](https://opengameart.org/art-search-advanced?keys=idle)|1|
|低速发动机|`sfx/slow-2.wav`|8–20 秒，循环|[slow](https://opengameart.org/art-search-advanced?keys=slow)|1|
|高速发动机|`sfx/fast-2.wav`|8–20 秒，循环|[fast](https://opengameart.org/art-search-advanced?keys=fast)|1|
|电动踏板车|`sfx/scooter-1.wav`|8–20 秒，循环|[electric scooter loop](https://opengameart.org/art-search-advanced?keys=electric%20scooter%20loop)|0|
|单车链条|`sfx/chain-1.wav`|8–20 秒，循环|[bike freewheel](https://opengameart.org/art-search-advanced?keys=bike%20freewheel)|0|
|车铃|`sfx/bikeBell-2.wav`|0.2–3 秒，单次|[bike bell](https://opengameart.org/art-search-advanced?keys=bike%20bell)|1|
|汽车喇叭|`sfx/horn-2.wav`|0.2–3 秒，单次|[horn](https://opengameart.org/art-search-advanced?keys=horn)|1|
|轮胎打滑|`sfx/skid-1.wav`|8–20 秒，循环|[tire skid](https://opengameart.org/art-search-advanced?keys=tire%20skid)|0|
|车辆碰撞|`sfx/crash-2.wav`|0.2–3 秒，单次|[crash](https://opengameart.org/art-search-advanced?keys=crash)|1|
|金属刮擦|`sfx/scrape-6.wav`|0.2–3 秒，单次|[scrape](https://opengameart.org/art-search-advanced?keys=scrape)|5|
|划桨|`sfx/oar-1.wav`|0.2–3 秒，单次|[rowing oars](https://opengameart.org/art-search-advanced?keys=rowing%20oars)|0|
|风|`sfx/wind-2.wav`|8–20 秒，循环|[wind](https://opengameart.org/art-search-advanced?keys=wind)|1|
|湖岸|`sfx/lake-2.wav`|8–20 秒，循环|[lake](https://opengameart.org/art-search-advanced?keys=lake)|1|
|鸟鸣|`sfx/bird-6.wav`|0.2–3 秒，单次|[bird](https://opengameart.org/art-search-advanced?keys=bird)|5|
|夜虫|`sfx/insect-2.wav`|0.2–3 秒，单次|[insect](https://opengameart.org/art-search-advanced?keys=insect)|1|
|蝉鸣|`sfx/cicada-3.wav`|0.2–3 秒，单次|[cicada](https://opengameart.org/art-search-advanced?keys=cicada)|2|
|食堂人群|`sfx/canteen-1.wav`|8–20 秒，循环|[cafeteria crowd](https://opengameart.org/art-search-advanced?keys=cafeteria%20crowd)|0|
|图书馆室内底噪|`sfx/library-1.wav`|8–20 秒，循环|[library room tone](https://opengameart.org/art-search-advanced?keys=library%20room%20tone)|0|
|篮球拍地|`sfx/bounce-1.wav`|0.2–3 秒，单次|[basketball bounce](https://opengameart.org/art-search-advanced?keys=basketball%20bounce)|0|
|校园铃声|`sfx/schoolBell-1.wav`|0.2–3 秒，单次|[school bell](https://opengameart.org/art-search-advanced?keys=school%20bell)|0|
|猫叫|`sfx/cat-5.wav`|0.2–3 秒，单次|[cat](https://opengameart.org/art-search-advanced?keys=cat)|4|
|小雨|`sfx/rain-4.wav`|8–20 秒，循环|[rain](https://opengameart.org/art-search-advanced?keys=rain)|3|
|大雨|`sfx/downpour-2.wav`|8–20 秒，循环|[downpour](https://opengameart.org/art-search-advanced?keys=downpour)|1|
|雷|`sfx/thunder-3.wav`|0.2–3 秒，单次|[thunder](https://opengameart.org/art-search-advanced?keys=thunder)|2|
|开门|`sfx/doorOpen-4.wav`|0.2–3 秒，单次|[door open](https://opengameart.org/art-search-advanced?keys=door%20open)|3|
|关门|`sfx/doorClose-5.wav`|0.2–3 秒，单次|[door close](https://opengameart.org/art-search-advanced?keys=door%20close)|4|
|翻页|`sfx/page-4.wav`|0.2–3 秒，单次|[page](https://opengameart.org/art-search-advanced?keys=page)|3|
|快门|`sfx/photo-2.wav`|0.2–3 秒，单次|[photo](https://opengameart.org/art-search-advanced?keys=photo)|1|
|确认|`sfx/confirm-6.wav`|0.2–3 秒，单次|[confirm](https://opengameart.org/art-search-advanced?keys=confirm)|5|
|通知|`sfx/notify-5.wav`|0.2–3 秒，单次|[notify](https://opengameart.org/art-search-advanced?keys=notify)|4|
|奖励|`sfx/reward-6.wav`|0.2–3 秒，单次|[reward](https://opengameart.org/art-search-advanced?keys=reward)|5|
|升级|`sfx/level-4.wav`|0.2–3 秒，单次|[level](https://opengameart.org/art-search-advanced?keys=level)|3|
|收款|`sfx/cash-5.wav`|0.2–3 秒，单次|[cash](https://opengameart.org/art-search-advanced?keys=cash)|4|
|错误|`sfx/error-5.wav`|0.2–3 秒，单次|[error](https://opengameart.org/art-search-advanced?keys=error)|4|
|哨声|`sfx/whistle-2.wav`|0.2–3 秒，单次|[referee whistle](https://opengameart.org/art-search-advanced?keys=referee%20whistle)|1|
|对讲机|`sfx/radio-1.wav`|0.2–3 秒，单次|[walkie talkie](https://opengameart.org/art-search-advanced?keys=walkie%20talkie)|0|
|坐下|`sfx/seat-1.wav`|0.2–3 秒，单次|[chair seat](https://opengameart.org/art-search-advanced?keys=chair%20seat)|0|
|餐具|`sfx/meal-5.wav`|0.2–3 秒，单次|[meal](https://opengameart.org/art-search-advanced?keys=meal)|4|
|移动椅子|`sfx/chairs-2.wav`|0.2–3 秒，单次|[chairs](https://opengameart.org/art-search-advanced?keys=chairs)|1|
|合照快门|`sfx/six-1.wav`|0.2–3 秒，单次|[camera shutter](https://opengameart.org/art-search-advanced?keys=camera%20shutter)|0|
