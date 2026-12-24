# 参与 Shunde Explorer

开发工程在 [game/](../game/)。从仓库根目录运行 `cd game` 后，再执行下列命令。详见[项目结构](../game/docs/architecture/overview.md)和[功能索引](../game/docs/architecture/module-index.md)。

## v1.11 贡献记录

本版的 AI 开发协作分工如下。

- **Claude** 开发了手机聊天、距离语音、好友赛车、漂移和氮气功能，并优化了着色器编译和自动画质调节。
- **Codex** 合并了远端功能与本地修复，修复了好友离开时私信窗口重新弹出的问题，补充了双人联机和换装测试，并核验了离线安装包。

## 提交反馈

- 玩法问题请附上浏览器、设备、游戏时间、天气、建筑与房间。说明使用了键鼠还是触控，列出能重复问题的最短步骤。
- 修正地图时，标清从哪里朝哪个方向看、哪个入口或楼层有误。附上可公开查阅的依据，区分实地信息和推测。请遮挡路人面孔和个人信息。

## 改动代码

1. 用 `npm ci` 安装锁定依赖，运行 `npm run dev`。先查看对应模块的文档和已有测试。
2. 以一项玩法或修复为单位提交。保持已有存档键含义、桌面与触控操作、单文件离线运行。更改导入后执行 `npm run docs:dependencies`。
3. 执行 `npm run check:repo`、`npm run build`、`npm test` 和对应专项测试。社团或景湖改动加跑 `npm run test:semester`。浏览器回归使用本机 Chrome。
4. 在合并请求中列出验证方式和未测项。画面改动附同一地点、时段和视角的对比截图。正式文件由[发布流程](../game/docs/architecture/release.md)统一更新。

## 素材来源

注明作者、来源及允许使用的范围。不要提交账号数据、原始 Mixamo FBX、私人照片和本地缓存。详见[素材管理](../game/docs/architecture/asset-pipeline.md)。
