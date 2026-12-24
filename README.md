# 豪聪宁小游戏 · 山径版 2.0

一款可离线使用的中文视频标注训练工具。学员可以逐段回放案例、练习撰写视频描述，导师可以在作业上标记错误、导出 Word 批注，再对照修改稿复盘。

[下载离线版 HTML](https://github.com/tingcong-zhang/haocongning-game/releases/latest/download/haocongning-game.html) · [下载教学演示 MP4（2 分 46 秒）](https://github.com/tingcong-zhang/haocongning-game/releases/download/v2.0.0/tutorial.mp4) · [全部版本](https://github.com/tingcong-zhang/haocongning-game/releases)

![山径版训练首页，含游戏规则、葵花宝典、开始闯关和大师的看板](docs/home.png)

## 试做一次标注

下载上方 HTML，用桌面 Chrome 或 Edge 打开。运行时无需账号、服务器或依赖安装。教学演示使用早期界面，当前版本的首页如上图所示。

1. 在 **游戏规则** 里了解五个写作栏目和常见错误。
2. 进入 **葵花宝典**，从「硬币实验」或「羽毛笔绘画」开始，点击分镜对照视频和范文。
3. 打开 **开始闯关**，导入本地视频，使用时间轴插入时间戳，写完后导出 Word。可以用仓库里的 [硬币实验视频](base/src/data/case1/video.mp4) 练习。
4. 在 **大师的看板** 拖选文字添加批注，导出点评稿，再导入修改稿对照。面板可拖动、缩放，也可以增加便签。

首页的「作业填写」仅统计已填写的栏目。教学反馈通过文件交换，当前版本没有云端提交和自动评分。

## 保存与教材编辑

- 作业草稿、便签和布局使用本机浏览器存储。移动或重命名 HTML、清理浏览器数据或更换设备前，请导出重要作业并保存视频原件。重开时可能需要重新选择视频。
- 点击「进入创世神模式」并确认即可编辑本地教材。分享前请检查导出的 HTML 中包含的案例、文本和附件。
- 发布包中的两个练习案例只含视频画面。范文保留原始声音描述，供学习写法时参考。独立教学演示保留完整音画。

## 从源码构建

准备 Python 3.12 和 Node.js 22 或更高版本。在仓库根目录运行以下命令，构建仅使用标准库。

```sh
python base/build.py
node work/full.cjs
```

也可以执行 `npm run build`。最终文件为 `outputs/haocongning-game.html`。重新构建会覆盖同名文件。

| 目录 | 内容 |
| --- | --- |
| `base/src/js`、`base/src/css` | 播放器、书写练习、批注、Word 处理、案例拆解和样式 |
| `base/src/data` | 内置教材、案例视频、范文和参考帧 |
| `work/home.cjs`、`work/art.cjs` | 首页、学习入口和山径插图 |
| `work/panel.js`、`work/panel.css` | 拖动分栏、布局管理和自定义便签 |
| `work/full.cjs` | 将基础页面和山径版功能合并为独立 HTML |

### 浏览器回归测试

构建完成后，在装有桌面 Google Chrome 的环境下运行以下命令。测试使用独立浏览器上下文，并在 `work` 和 `outputs` 内写入临时文件。

```sh
npm ci
npm test
```

测试覆盖教材编辑入口、案例切换、播放器、Word 和批注往返、布局调整、草稿恢复和多种窗口宽度。

## 许可

程序代码使用 [MIT 许可证](LICENSE)。内置教材、案例文本、图像、视频和独立教学演示不在代码许可范围内。单独转载或在其他项目中使用这些素材前，请向相应权利人取得授权。
