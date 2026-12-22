# Rainbow Keys 🌈🎹

[![Rainbow Keys CI](https://github.com/lixue-lucky/rainbow-keys/actions/workflows/ci.yml/badge.svg)](https://github.com/lixue-lucky/rainbow-keys/actions/workflows/ci.yml)
[![GitHub Pages](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-df5a2b)](https://lixue-lucky.github.io/rainbow-keys/)

面向零基础成年人与家长的超低成本 **29 键彩虹电子琴**慢速跟练与背谱 Web 应用：无需五线谱、无需 MIDI 线、无需安装客户端，打开浏览器书签即可一首接一首弹出**音准、节奏、歌词 100% 准确**的完整曲子。

👉 **在线直接开练**：[https://lixue-lucky.github.io/rainbow-keys/](https://lixue-lucky.github.io/rainbow-keys/)

---

## ✨ 为什么做 Rainbow Keys

很多零基础成年人或家长想在家花 10~15 分钟放松、健脑、给家里营造音乐氛围，但往往卡在「买昂贵钢琴 / 报班 / 死背五线谱」的高门槛上。  
**Rainbow Keys** 只需要一台百元级 **29 键彩虹电子琴（`G3`–`B5`，17 白键 + 12 黑键）** + 一台电脑浏览器：

1. **先听一遍（磨耳朵）**：开「示范琴声」，先听 1~2 遍熟悉旋律和节奏；
2. **慢速分句死磕**：调慢到 `45~58 拍/分`，打开 `↻ 单行循环` 逐句弹顺；
3. **脱谱盲弹打卡**：关掉示范琴声，点击「背谱自测：遮住口诀」自弹，弹顺后点亮 **`✓ 已学会`**。

---

## 🎯 核心特性（v1.0）

- **温暖乐谱纸感 & 水彩莫兰迪彩虹色**：护眼耐看、零视觉噪音；零基础只认**颜色 + `Do Re Mi` + 上下高低音点（`•`）**，黑键采用温润炭灰块（`#Do / #Re / #Fa / #Sol / #La`）与真琴一眼对应。
- **精准 Web Audio 节拍与示范琴声**：基于 `AudioContext.currentTime` 驱动播放头，36~100 BPM 零音画漂移；自动适配 `4/4`、`2/4` 与 `3/4` 拍（节拍灯、拍号标尺与预备拍同步切换）。
- **卡拉 OK 同步歌词 + 全曲口诀总览**：大乐谱舞台吸顶固定，下方全曲口诀支持长歌独立滚动、自动居中、段落分组与「遮住口诀（悬停偷看）」背谱自测；纯器乐曲自动隐藏歌词轨，不留空行。
- **可选辅助视图（默认隐藏，按需开启）**：在 `⚙ 选项` 中可一键切换「显示简谱数字」与「显示 29 键对照键盘」。
- **本地进度持久化 + 私人曲库导入**：自动记录每首曲目的「已练 N 遍」与「已学会」状态；支持导入本地私人 JSON 曲谱（导入前自动跑同套质检规则，仅存浏览器本地不进公开仓库）以及一键导出/恢复练琴备份。

---

## 🎵 内置公版曲库（11 首 `verified`）

所有内置曲目均为公版经典，经过原谱核对与自动化质检（`0 ERROR`）：

| 曲目 | 难度 | 拍号 | 键位与特点 |
| :--- | :---: | :---: | :--- |
| 《小星星》 | ★☆☆ 入门 | 4/4 | 6 颗白键，最经典启蒙曲 |
| 《两只老虎》 | ★☆☆ 入门 | 4/4 | 6 颗白键，认识低音 `Sol`（下方带 `•`） |
| 《找朋友》 | ★☆☆ 入门 | 2/4 | 7 颗白键，轻快半拍与高音 `Do`（上方带 `•`） |
| 《生日快乐》 | ★☆☆ 入门 | 3/4 | 8 颗白键，3/4 拍弱起小节练习 |
| 《欢乐颂》 | ★☆☆ 入门 | 4/4 | 6 颗白键，配经典中文歌词 + 8 句段落分组 |
| 《勃拉姆斯摇篮曲》 | ★☆☆ 入门 | 3/4 | 全白键，3/4 拍温柔经典 + 中文摇篮曲词 |
| 《铃儿响叮当》 | ★★☆ 进阶 | 4/4 | 5 颗白键，附点节奏与 8 句长歌 |
| 《致爱丽丝》 | ★★☆ 进阶 | 3/4 | 含 `#Re / #Sol` 两颗黑键，古典钢琴代表作 |
| 《绿袖子》 | ★★☆ 进阶 | 3/4 | 含 `#Fa / #Sol` 两颗黑键，英格兰浪漫古调 |
| 《天鹅湖》 | ★★☆ 进阶 | 4/4 | a 小调戏剧化主旋律，高辨识度 |
| 《土耳其进行曲》 | ★★☆ 进阶 | 4/4 | 含黑键，按八分音符展开便于慢速识谱 |

---

## 🚀 本地运行与操作技巧

由于浏览器安全策略限制 `file://` 协议通过 `fetch` 加载独立 JSON 曲谱（见 [ADR-001](docs/ADR.md)），本地开发请使用内置脚本启动 HTTP 静态服务：

```bash
./scripts/dev.sh        # 启动于 http://localhost:8080
./scripts/dev.sh 8090   # 自定义端口
```

**常用快捷操作**：
- `Space` 空格键：开始 / 暂停跟练（弹完后按空格自动回到第 1 句重来；中途暂停后按空格从当前句第 1 拍重起）
- 点击乐谱音符块 / 口诀彩色胶囊 / 29 键对照琴键：单独试听该音
- 点击全曲口诀任意一行：直接跳转到该句

---

## 🛡️ 曲谱正确性与质量门禁

本项目的零号红线是**音高、节奏、歌词 100% 准确**。所有曲谱遵循 [docs/SONG_SPEC.md](docs/SONG_SPEC.md) 的统一 JSON 规范，并在本地与 GitHub Actions CI 中执行三道自动化门禁：

```bash
# 1. 公版曲库自动质检门禁（合法音域 G3~B5、拍数越界、音符重叠、必填来源等，0 ERROR 才放行）
python3 scripts/validate_songs.py

# 2. 曲谱门禁自身单元测试（含越界、重叠、draft/private 拦截等负例）
python3 -m unittest discover -s tests -p "test_*.py" -v

# 3. 播放器核心状态机 rattle-on 行为测试（结束回 01、暂停重起、单行循环、切歌/调速清队列、3/4 拍、备份回环）
node --test tests/playerEngine.rattle.test.mjs
```

如需校验单份私人曲谱 JSON：
```bash
python3 scripts/validate_songs.py --file path/to/my_song.json --allow-private
```

---

## 📁 项目结构与设计文档

```text
rainbow-keys/
├── index.html                        # 正式版应用入口
├── styles/main.css                   # 温暖纸感与水彩莫兰迪彩虹样式
├── src/
│   ├── main.js                       # UI 交互与渲染控制器
│   ├── playerEngine.js               # 可测试的播放状态机与节拍调度器
│   ├── audio.js                      # Web Audio 示范琴声与节拍器引擎
│   ├── keys.js                       # 29 键（G3–B5）音高与配色定义
│   ├── validator.js                  # 客户端私人曲谱校验器（与 Python 门禁同规）
│   └── storage.js                    # localStorage 进度、私人曲库与 JSON 备份
├── songs/
│   ├── manifest.json                 # 公版曲库清单
│   └── *.json                        # 独立曲谱文件（单一事实源）
├── scripts/
│   ├── dev.sh                        # 本地 HTTP 开发服务器
│   └── validate_songs.py             # 曲谱自动化质检门禁
├── tests/
│   ├── test_validate_songs.py        # 曲谱门禁单测
│   └── playerEngine.rattle.test.mjs  # rattle-on 播放器核心状态机测试
└── docs/
    ├── JTBD.md                       # 核心任务说明书
    ├── PRD.md                        # v1.0 产品需求文档
    ├── FEATURE_LEDGER.md             # 版本功能账簿
    ├── SONG_SPEC.md                  # 曲谱数据标准与四重保险门禁
    └── ADR.md                        # 核心架构决策记录
```

---

## 🗺️ 路线图

- **v1.0（已上线）**：29 键彩虹慢速跟练与背谱闭环、11 首公版曲库、私人曲谱导入与备份、自动化质检门禁与 GitHub Pages 部署。
- **v1.1（已上线）**：`🔁 整曲循环`、`🎧 原速听` 一键磨耳朵（结束自动恢复慢速）、全曲库可选指法提示（`finger` 1~5）、经典中文填词升级。
- **v2.0（远期）**：多琴型/配色模板（37 键 / 61 键）、玩具琴音准微调、熟曲轻伴奏模式、吉他弹唱跟练视图。
