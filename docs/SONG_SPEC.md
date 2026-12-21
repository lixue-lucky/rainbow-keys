# 曲谱数据标准与正确性门禁 Spec（Song Spec）

> **零号红线**：所有曲谱（公版内置 + 私人导入）必须遵循同一份 JSON Schema，并通过自动化校验与人工耳测验收，确保**音准、节奏、歌词 100% 准确**。

## 1. 合法音域（29 键标准范围）
- **白键（17 颗）**：
  - 低音区（下方加 `•`）：`G3`, `A3`, `B3`
  - 中音区（无点）：`C4`, `D4`, `E4`, `F4`, `G4`, `A4`, `B4`
  - 高音区（上方加 `•`）：`C5`, `D5`, `E5`, `F5`, `G5`, `A5`, `B5`
- **黑键（12 颗）**：
  - `G#3`, `A#3`, `C#4`, `D#4`, `F#4`, `G#4`, `A#4`, `C#5`, `D#5`, `F#5`, `G#5`, `A#5`
- 任何超出 `G3`–`B5` 的音符一律被校验脚本拒绝（编谱时需合法移调至该音域内）。

## 2. 标准曲谱 JSON 结构（`songs/<id>.json`）

```json
{
  "schemaVersion": 1,
  "id": "twinkle",
  "title": "小星星",
  "stage": "L1",
  "level": "★☆☆ 入门",
  "status": "verified",
  "license": "public-domain",
  "source": "传统法国民谣《Ah! vous dirai-je, maman》C大调标准简谱",
  "timeSignature": "4/4",
  "beatsPerBar": 4,
  "barsPerRow": 2,
  "defaultBpm": 56,
  "listenBpm": 84,
  "rows": [
    {
      "section": "第 1 句",
      "group": "主歌",
      "notes": [
        { "beat": 0, "dur": 1, "note": "C4", "lyric": "一", "finger": 1 },
        { "beat": 1, "dur": 1, "note": "C4", "lyric": "闪", "finger": 1 },
        { "beat": 2, "dur": 1, "note": "G4", "lyric": "一", "finger": 5 },
        { "beat": 3, "dur": 1, "note": "G4", "lyric": "闪", "finger": 5 },
        { "beat": 4, "dur": 1, "note": "A4", "lyric": "亮", "finger": 5 },
        { "beat": 5, "dur": 1, "note": "A4", "lyric": "晶", "finger": 5 },
        { "beat": 6, "dur": 2, "note": "G4", "lyric": "晶", "finger": 4 }
      ]
    }
  ]
}
```

### 字段说明
- `timeSignature` / `beatsPerBar` / `barsPerRow`：
  - 支持 `"4/4"`（`beatsPerBar: 4`, `barsPerRow: 2`, 每行 8 拍）、`"2/4"`（按 2 小节合拍或 `beatsPerBar: 4`, `barsPerRow: 2`）、`"3/4"`（`beatsPerBar: 3`, `barsPerRow: 2`, 每行 6 拍，如《生日快乐》）。
  - 行总拍数 `beatsPerRow = beatsPerBar * barsPerRow`，禁止写死为 8。
- `note` 中的休止拍与弱起小节：允许行首或音符间留空（例如弱起小节从 `beat: 2` 开始），只要不重叠且不越界即为合法。
- `lyric`：可为空字符串 `""`（用于一字多音的延音承接，或纯器乐曲）；若全曲 `lyric` 均为空，播放器自动隐藏歌词行。
- `status`：`"draft"`（待耳测核对）或 `"verified"`（已核对通过）。**公开发布曲库仅允许包含 `verified` 曲目**。
- `license`：`"public-domain"`（公版，可放公开仓库）或 `"private"`（私人练习，仅本地导入，不提交公开仓库）。
- `source`：**必填**，记录所核对的权威简谱/标准乐谱来源，严禁无来源凭记忆盲编。
- `finger`：**可选**（整数 `1`~`5`），为 v1.1 进阶指法提示预留，v1.0 默认不显示。
- `group`：**可选**（如 `"主歌"` / `"副歌"`），长歌在全曲口诀中自动分组展示。

## 3. 曲谱正确性「四重保险」流程
1. **来源核对**：编谱前必须查询权威简谱或标准 MIDI/MusicXML 乐谱，逐小节核对音高、时值与歌词，并填写 `source`。
2. **自动校验门禁（`scripts/validate_songs.py`，0 ERROR 才放行）**：
   - 必填元信息完整（`id`, `title`, `stage`, `status`, `license`, `source`, `beatsPerBar`, `barsPerRow`, `defaultBpm`）；
   - `beatsPerBar` 必须为 `3` 或 `4`，`barsPerRow` 必须为 `2`；
   - 所有 `note` 必须在 29 键合法集合内；
   - 每行所有音符满足 `0 <= beat < beatsPerRow`、`dur > 0`、`beat + dur <= beatsPerRow`；
   - 按 `beat` 排序后严禁重叠（前音 `beat + dur <= 后音 beat`），允许合法休止空隙；
   - `lyric` 为字符串类型（允许 `""` 表示延音或纯器乐），禁止乱码或控制字符；
   - 公开目录 `songs/` 内禁止出现 `license: "private"` 或 `status: "draft"` 的曲目进入发布清单。
3. **耳测验收**：在网页内开「示范琴声」以 `listenBpm` 原速完整播放一遍，人工用耳朵确认旋律、节奏、歌词 100% 吻合。
4. **升格入库**：人工确认无误后将 `status` 改为 `"verified"`，跑全量测试通过后方可 `git push` 上线。
