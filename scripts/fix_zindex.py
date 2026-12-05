#!/usr/bin/env python3
"""修复 CSS z-index 问题"""
from pathlib import Path

css = Path("src/styles-observatory.css")
src = css.read_text(encoding="utf-8")

# 检查 obs-topbar 现在的内容
idx = src.find(".obs-topbar {")
block_end = src.find("}", idx)
print("Current .obs-topbar block:")
print(repr(src[idx:block_end+1]))
print()

# 在 .obs-topbar 中加入 position:relative + z-index: 20
# 这样内部的 obs-scene-picker(z-index:200) 就能显示在最上面
old = """.obs-topbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--obs-hair);
}"""
new = """.obs-topbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--obs-hair);
  position: relative;
  z-index: 20;
}"""
if old in src:
    src = src.replace(old, new)
    css.write_text(src, encoding="utf-8")
    print("Fixed: added position:relative + z-index:20 to .obs-topbar")
else:
    print("WARNING: Could not find exact .obs-topbar block to patch")
    # Try a different approach - find and modify the block manually
    idx2 = src.find("  border-bottom: 1px solid var(--obs-hair);\n}", idx)
    if idx2 > 0:
        # Insert before the closing brace
        insert_at = src.find("}", idx) 
        src = src[:insert_at] + "  position: relative;\n  z-index: 20;\n" + src[insert_at:]
        css.write_text(src, encoding="utf-8")
        print("Fixed (fallback): injected z-index into .obs-topbar block")
    else:
        print("ERROR: Could not patch .obs-topbar")
