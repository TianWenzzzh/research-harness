# Study Agent · 品牌标识（已锁定 · D014 / D015）

> 状态：**已选定方案 A「S-Loop 双节点」**（D015）。生产方向为 C2「对话优先」（D013）；本目录为品牌规范与标识源文件，C2 设计基准稿已替换为新品牌，业务代码尚未实现（`src/ui/` 未开始，视觉走查待工程 PR）。
>
> 口径：真人测试仍为 **0**；本目录不把设计稿表述为已实现产品；不包含外部字体、图片或网络请求。

## 1. 已锁定品牌（D014 / D015）

| 项 | 规范 |
|---|---|
| 产品名（对外） | **Study Agent** |
| 字标 | 小写 `study agent`（系统无衬线、加粗、略紧字距） |
| 角标 | 框形 `HARNESS`（大写、小号、1–1.2px `currentColor` 描边、小圆角 2px） |
| 副标（可选） | `科研协作 Harness` |
| 主组合 | `[mark] study agent [HARNESS]` |
| 标识 | 方案 A「S-Loop 双节点」：一条 S 形协作回路 + 两端节点（研究员与 Agent） |
| 正式文件 | `design/brand/logo-mark.svg`（规范命名；几何与 `logo-mark-a.svg` 一致） |
| 单色规范 | `currentColor`；浅底 `#0F172A`，深底 `#F8FAFC`；**不加渐变 / 阴影 / 彩色填充** |
| 最小尺寸 | 单独 mark 最小 **16–18px**（推荐 18px 起；侧栏用 24px） |
| 留白 | mark 四周留白 **≥ 图标高度 1/4**（24px mark → ≥6px；18px mark → ≥4.5px） |
| 旧名 | 「研枢」不再用于 UI / README / PRD / 导出等对外文案；仅保留在历史决策与历史记录中 |

> 决策依据：`docs/03-decisions.md` D013（视觉方向选定 C2）、D014（产品名 Study Agent）、D015（标识选定方案 A）。当前 `main` 的决策记录只到 D012，D013–D015 由团队助理/产品与用户研究补充入库。

## 2. 文件清单

| 文件 | 状态 | 说明 |
|---|---|---|
| `logo-mark.svg` | **正式生产标识** | 方案 A「S-Loop 双节点」，`currentColor`，`viewBox="0 0 40 40"` |
| `logo-mark-a.svg` | 参考源文件（保留不删） | 方案 A 原探索文件；几何与 `logo-mark.svg` 一致 |
| `logo-mark-b.svg` | **归档停用**（只加标注，不删除） | 方案 B「Book Node 书页节点」，不得用于生产 UI / 文档 / 导出 |
| `logo-preview.html` | 本地预览（已更新） | 双击离线打开；展示主组合、浅底/深底、小尺寸；B 标为归档停用 |
| `README.md` | 本文件 | 品牌规范摘要 |

## 3. 组合与尺寸

### 3.1 主组合

```text
[mark] study agent [HARNESS]
       科研协作 Harness   ← 副标（可选，小号弱化文字）
```

- 浅色底：mark/字标/角标使用 `#0F172A`（或继承 `currentColor` 的深色文本令牌）；深色底：`#F8FAFC`。
- 字标与角标在同一基线行；角标略微上移，形成“框形 HARNESS 角标”识别。
- 副标放在字标下一行，仅作说明，不进入最小图标。

### 3.2 尺寸表（C2 基准）

| 场景 | mark | 字标 | HARNESS 角标 | 副标 | 四周留白 |
|---|---|---|---|---|---|
| 侧栏品牌区（C2） | 24px | 14px / 700 | 7.5–8px | 9.5px（科研协作 Harness） | ≥6px |
| 预览/封面/大尺寸 | 36px | 27px / 650–700，字距 -0.038em | 9.5px | 11–12px | ≥9px |
| 紧凑尺寸 | 18px | 13.5px | 6px | 不排 | ≥4.5px |
| favicon / 侧栏折叠 | 16–18px | 不带字标 | 不带角标 | 不带 | ≥4–4.5px |

## 4. 使用规则

- **允许**：单色 `currentColor`；在浅底/深底按上表取色；浅底与深底切换时整体同色切换；单独 mark 用于 favicon / 折叠侧栏 / 小尺寸入口。
- **禁止**：渐变、投影、发光、多色填充、描边叠加、旋转拉伸、换成方案 B、把 mark 当 Agent 头像、在旧「研枢」名称旁混用。
- **无障碍**：mark 旁已有字标时 mark 设 `aria-hidden="true"`；仅出现 mark 时提供可读名称 `Study Agent`（`aria-label` 或可见文字）；对比度见 `design/c2-spec.md` 第 9 节。
- **对外文案**：统一 Study Agent；中文叙述可用“Study Agent（科研协作 Harness）”；不再使用旧名「研枢」。

状态：品牌规范已写入 `design/c2-spec.md` 与 `design/tokens.json`；C2 基准稿（`direction-d-chat-first.html`）已替换为新品牌与标识。真实产品 UI 与视觉走查待工程实现 PR。
