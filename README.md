# Rainbow Keys 🌈🎹

面向零基础成年人与家长的超低成本 29 键彩虹电子琴慢速跟练与背谱 Web 应用：无需五线谱、无需 MIDI 线，打开浏览器即可跟练一首又一首**音准、节奏、歌词 100% 准确**的完整曲子。

## 本地运行（ADR-001）

由于浏览器安全策略不允许 `file://` 协议通过 `fetch` 加载独立 `songs/*.json` 曲谱，请使用仓库内置脚本启动本地静态服务：

```bash
./scripts/dev.sh        # 默认 http://localhost:8080
./scripts/dev.sh 8090   # 自定义端口
```

## 质量门禁与测试

```bash
# 1. 公版曲谱自动质检门禁（0 ERROR 才放行）
python3 scripts/validate_songs.py

# 2. 曲谱质检脚本自身单测（含越界音符/重叠/draft/private 等负例）
python3 -m unittest discover -s tests -p "test_*.py" -v

# 3. 播放器核心状态机 rattle-on 行为测试
node --test tests/playerEngine.rattle.test.mjs
```

## 目录结构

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
│   └── *.json                        # 独立曲谱文件（符合 docs/SONG_SPEC.md）
├── scripts/
│   ├── dev.sh                        # 本地 HTTP 开发服务器
│   └── validate_songs.py             # 曲谱自动化质检门禁
├── tests/
│   ├── test_validate_songs.py        # 曲谱门禁单测
│   └── playerEngine.rattle.test.mjs  # rattle-on 播放器核心状态机测试
└── docs/                             # JTBD / PRD / Feature Ledger / Song Spec / ADR
```
