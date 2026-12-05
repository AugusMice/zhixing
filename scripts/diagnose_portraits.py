#!/usr/bin/env python3
"""
实际可执行的抠图测试：在现有立绘上测试，观察白洞/灰边问题
"""
from pathlib import Path
import numpy as np
from PIL import Image
from collections import deque

ROOT = Path("public/assets/characters/base_v1_zhistar")

def analyze_portrait_issues(image_path):
    """分析单张立绘的透明问题"""
    print(f"\n=== Analyzing {image_path.name} ===")
    
    img = Image.open(image_path)
    if img.mode != "RGBA":
        img = img.convert("RGBA")
    
    arr = np.array(img)
    h, w = arr.shape[:2]
    rgb = arr[:, :, :3].astype(np.int16)
    alpha = arr[:, :, 3]
    
    # 统计已有透明像素
    transparent_count = np.sum(alpha == 0)
    semi_transparent = np.sum((alpha > 0) & (alpha < 255))
    opaque = np.sum(alpha == 255)
    
    print(f"  Size: {w}x{h}")
    print(f"  Transparent pixels: {transparent_count} ({100*transparent_count/(w*h):.1f}%)")
    print(f"  Semi-transparent: {semi_transparent}")
    print(f"  Opaque: {opaque}")
    
    # 检测背景候选（高亮度低饱和度）
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    is_bg = (lum >= 228) & (sat <= 26)
    bg_count = np.sum(is_bg)
    
    print(f"  Background candidates (white+gray): {bg_count} ({100*bg_count/(w*h):.1f}%)")
    
    # 检测四角是否全透明
    corners = [
        alpha[0, 0], alpha[0, w-1],
        alpha[h-1, 0], alpha[h-1, w-1]
    ]
    print(f"  Four corners alpha: {corners}")
    
    # 检测内部白洞（被背景候选but far from edge）
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    
    # 从边界的背景候选开始泛洪
    for x in range(w):
        for y in [0, h-1]:
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in [0, w-1]:
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    
    while q:
        cy, cx = q.popleft()
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))
    
    # 被标记的背景像素
    flooded_count = np.sum(visited)
    print(f"  Flooded background (connected to edge): {flooded_count}")
    
    # 未被连接到边界的白色像素（内部白洞）
    unconnected_bg = is_bg & ~visited
    holes = np.sum(unconnected_bg)
    print(f"  INNER WHITE HOLES (not connected to edge): {holes}")
    if holes > 0:
        print(f"    ⚠️ Issue detected! These white pixels won't be removed by edge-flood algorithm")
    
    return {
        'path': str(image_path),
        'transparent': transparent_count,
        'inner_holes': holes,
        'size': (w, h)
    }

if __name__ == "__main__":
    results = []
    for img_file in sorted(ROOT.glob("*.png")):
        if "grid" not in img_file.name:  # 跳过拼图
            result = analyze_portrait_issues(img_file)
            results.append(result)
    
    print("\n" + "="*60)
    print("SUMMARY")
    print("="*60)
    total_holes = sum(r['inner_holes'] for r in results)
    print(f"Total files: {len(results)}")
    print(f"Total inner white holes detected: {total_holes}")
    if total_holes > 0:
        print("⚠️  Current cutout_portraits.py would MISS these holes!")
        print("    Solution: Use chroma-key (green screen) + AI matting (RMBG/BiRefNet)")
