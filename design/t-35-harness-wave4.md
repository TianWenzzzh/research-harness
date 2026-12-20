# T-35 · Harness wave-4：状态正确性、可读性与真机实测复核

> 前置：T-34 wave-3 已合并 main `ccab15e` 并部署；本轮基于 1440/1024/768/320 新截图 + 云端真实运行截图（真实检索 6 张证据卡 / 3 条 blocker / DeepSeek 缓存命中）做“Critique → Fix”。

## 1. 评审发现

1. **完成态阶段读数错误**：`#stageNow` 在 `done` 态回退到第 1 阶段（显示 `01 / 07 · 界定问题`），与“7 / 7 完成”矛盾。
2. **侧栏状态感弱**：6 个 Agent 行只有小圆点，运行中/等待人工没有行级高亮；次要标签（工作区/6 个角色/离线运行）对比度贴近 4.5 下限（4.77）。
3. **320 toast 遮挡**：移动端 toast 固定在 top:56px，会盖住阶段读数/进度轨（导出弹窗内也会盖标题）。
4. **云端 320 顶栏过高**：sticky 顶栏 3 行占约 150px，滚动时挤压工作区。
5. 其他：欢迎区/路由卡缺少入场过渡；完成态多层成功提示略重复但属功能语义，保留。

## 2. 改动

- `src/ui/harness.js`：`#stageNow` 回退逻辑改为“最后一个 done 阶段”，完成态显示 `07 / 07 · 定稿与导出 · 已完成`；其余状态不变。
- `src/ui/harness.css`：
  - 侧栏运行中（青色）/等待人工（琥珀）/完成行级高亮；`.brand-sub`、`.side-section-label`、`.side-head .c` 提升到 `#8393A8/#8A98AD`（最小文本对比 4.77 → 5.47）。
  - ≤420 时 toast 移至底部（`bottom:12px`），不遮挡阶段读数；导出弹窗打开时同样在底部。
  - `.welcome` / `.route-card` 增加 220ms 入场（reduced-motion 关闭）。
- `web/styles.css`：≤480 顶栏 `position:static`、隐藏 `.brand-sub`、收紧间距与配额字号。
- 文档与校验脚本指纹同步；`harness-ui-selftest` 新增完成态读数断言（38 项）。

## 3. 验证

- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → 292/292；`check.mjs` / `privacy_scan.mjs` 通过。
- `harness-ui-selftest` → **38/38**（最小对比 5.47/5.58；4 视口 0 溢出；320 首动作 1,176 ≤1,200）。
- `cloud_ui_smoke` → **42/42**；`g3_material_check --strict` → 25/25；`t30b-site-chrome` → exit 0。
- 真实云端运行复核（2026-12-21，真实环境）：问题 `How does sleep duration relate to academic performance in university students?` → 6 张真实证据卡、3 条 open blocker、接受修改后 `done`、导出三件套可下载；`degraded: TITLE_ONLY_EVIDENCE`（部分证据卡仅有题录），界面如实展示降级卡与未解决缺口。截图：`cloud-run-gate-1440.png`、`cloud-run-sources-1440.png`、`cloud-run-decisions-1440.png`、`cloud-run-export-1440.png`、`cloud-run-done-1440/320.png`。
- 产物指纹（本波合并时）：Harness **770,131 B / `5c4d281e…5d80`**；云端 **168,604 B / `5656e840…3452`**；落地页 **38,607 B / `be2ff56f…d767`**；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-36/T-37 后最终值见 `design/t-37-harness-wave5.md`。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 附件逐字节不变。
- 云端真实运行只使用负责人已授权的服务端 Key 与预算（本次为同问题缓存命中 + 6 卡检索）；不新增任何对外数字。
- 口径红线不变；提交/发帖/账号仍由负责人本人完成。
