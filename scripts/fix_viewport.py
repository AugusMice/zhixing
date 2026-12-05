#!/usr/bin/env python3
"""
修复 ObservatoryViewport.tsx 的两个 bug：
1. uResolution 传固定 [1024,1024] → 改为传实际 canvas.width/height
2. obs-topbar .obs-scene-switcher z-index 确保高于所有面板
"""
from pathlib import Path

# 修复 1：ObservatoryViewport.tsx
vp = Path("src/components/ObservatoryViewport.tsx")
src = vp.read_text(encoding="utf-8")

# 1a. getSceneParams 函数签名增加 w,h 参数
src = src.replace(
    "function getSceneParams(scene: ObservatoryScene, time: number): UniformParams {",
    "function getSceneParams(scene: ObservatoryScene, time: number, w: number, h: number): UniformParams {"
)

# 1b. resolution: [1024, 1024] 改为实际分辨率
src = src.replace(
    "    resolution: [1024, 1024],",
    "    resolution: [w, h],"
)

# 1c. 渲染循环中的调用点传入 canvas 实际尺寸
src = src.replace(
    "        const params = getSceneParams(scene, time);",
    "        const params = getSceneParams(scene, time, canvas.width, canvas.height);"
)

vp.write_text(src, encoding="utf-8")
print("Fixed ObservatoryViewport.tsx: uResolution now uses actual canvas size")

# 修复 2：styles-observatory.css → obs-topbar 的 z-index 确保高于 obs-bridge-grid
css = Path("src/styles-observatory.css")
csrc = css.read_text(encoding="utf-8")

# obs-topbar 的当前 position:sticky 不能被其他有 z-index 的兄弟遮挡
# obs-scene-picker 已经有 z-index:200，但父容器 obs-topbar 本身需要有 z-index
# 确保 obs-topbar 自身建立正确的 stacking context
old_topbar = """.obs-topbar {"""
# 检查 topbar 是否已经有 z-index
topbar_block_start = csrc.find(".obs-topbar {")
topbar_block_end = csrc.find("}", topbar_block_start) + 1
topbar_block = csrc[topbar_block_start:topbar_block_end]
print(f"Current .obs-topbar block: {repr(topbar_block)}")

# 确认 obs-topbar 有 z-index: 20 以上，高于桥面 HUD
if "z-index" not in topbar_block:
    # 在 position: sticky; 后面加 z-index: 20
    csrc = csrc.replace(
        ".obs-topbar {\n  position: sticky;",
        ".obs-topbar {\n  position: sticky;\n  z-index: 20;"
    )
    css.write_text(csrc, encoding="utf-8")
    print("Fixed styles-observatory.css: added z-index:20 to .obs-topbar")
else:
    print("obs-topbar already has z-index, skipping")
