# -*- coding: utf-8 -*-
"""
知星 V6 先锋打样：02 陆微 / 06 苏璃 透明通道收边 + 两张验收图。

用法（在 workspace 根目录执行）：
    D:\\AI\\venv\\Scripts\\python.exe scripts/finalize_v6_pilot_and_qa.py
可选：
    --sheets-only   只重绘制两张验收图（跳过透明收边，读取已有报告）

一、收边（finalize_v6_core）
  先复用 V5 完全一致的 v5.finalize_core（去飞点、统一缩放居中到 2730x4096 的
  (48,32,2634,4038) 安全框、后清理 threshold=30 的 5x5 膨胀保护），
  再补一道 V6 专属的“严格残渣清理”：在 alpha>8 的连通域中只保留面积>=30px 的域，
  其余像素整像素清零（不膨胀，不保留边框残渣），最后再次保证 alpha=0 处 RGB=0。
  原始 V6 成品先原字节备份到 <id>/raw_pre_alpha_v6/<id>_base_v6_raw.png；重复运行
  从备份恢复计算，保证幂等，不覆写首次备份。

二、验收图
  1) _v6_pilot_lineup_dark_light.png
     四列：01 沈砚 V5 高挑 / 02 陆微 V6 高挑 / 04 周衡 REF 中等 / 06 苏璃 V6 中等。
     同槽位 990x1320，有效高 1280；高挑档目标高 round(0.94*1280)=1203px，
     中等档 round(0.85*1280)=1088px；按 alpha>8 内容框缩放、横向居中、底对齐
     y=1300（槽内坐标）。上排 DARK #0A0D14，下排 LIGHT #F6F4EE。
  2) _v6_pilot_compare_and_closeup.png
     上排 02 陆微、下排 06 苏璃。每排：标签 + V5 全身 + V6 全身 + V6 特写 + 变化点。
     两张全身均按目标高 1110px 缩放并底对齐同一基线；特写直接取最终 V6 透明成品局部，
     合成到 #F6F4EE 浅底，不做重绘、不改字、不过度放大。
"""
import argparse
import json
import os
import shutil
import sys
import time

import cv2
import numpy as np
from PIL import Image, ImageDraw

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import finalize_six_v5_and_qa as v5  # noqa: E402

ROOT = v5.ROOT
OUT = v5.OUT
ZH_REF = v5.ZH_REF
GOLD = v5.GOLD
DARK = v5.DARK
LIGHT = v5.LIGHT
CARD = v5.CARD
GALLERY = v5.GALLERY

V6_TITLE = '知星 V6 先锋打样'
PILOT = [
    dict(id='02_luwei', num='02', name='陆微', label='02 陆微', subject='数学',
         tier='高挑档', cm=166, frac=0.94),
    dict(id='06_suli', num='06', name='苏璃', label='06 苏璃', subject='化学',
         tier='中等档', cm=151, frac=0.85),
]
REPORT = os.path.join(OUT, '_v6_pilot_alpha_report.json')
SHEET_LINEUP = os.path.join(OUT, '_v6_pilot_lineup_dark_light.png')
SHEET_COMPARE = os.path.join(OUT, '_v6_pilot_compare_and_closeup.png')

V5_BLUE = (124, 157, 222)
MID_BLUE = (148, 186, 235)
LILAC = (190, 158, 245)
LABEL_BG = (20, 24, 36)
NOTE_BG = (21, 26, 40)
HAIRLINE = (52, 60, 80)


# --------------------------------------------------------------------------- #
# 一、V6 先锋打样透明收边
# --------------------------------------------------------------------------- #
def v6_path(id_):
    return os.path.join(OUT, id_, id_ + '_base_v6.png')


def raw_backup_path(id_):
    return os.path.join(OUT, id_, 'raw_pre_alpha_v6', id_ + '_base_v6_raw.png')


def write_json_atomic(path, obj):
    tmp = path + '.writing.json'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    os.replace(tmp, path)


def strict_residual_clean(canvas):
    """V6 专属二次残渣清理：alpha>8 连通域只保留面积>=30px 的主域/大域，不膨胀。

    与 V5 finalize_core 的“膨胀保护再清”不同，这里不放回低 alpha 边缘，
    也清掉 alpha=8 这类不属于 alpha>8 连通域的零散像素。主域边缘抗锯齿
    （alpha>8）全部保留，因此不会啃边。返回执行统计。
    """
    a = canvas[:, :, 3]
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    keep = np.zeros(a.shape, np.uint8)
    kept_areas, removed_areas = [], []
    for j in range(1, n):
        ar = int(st[j, cv2.CC_STAT_AREA])
        if ar >= v5.KEEP_AREA_POST:
            keep[lab == j] = 255
            kept_areas.append(ar)
        else:
            removed_areas.append(ar)
    before_zero = int((a == 0).sum())
    canvas[keep == 0] = 0
    canvas[canvas[:, :, 3] == 0, :3] = 0
    after_a = canvas[:, :, 3]
    stats = dict(
        residual_components_before=int(n - 1),
        residual_kept_areas=sorted(kept_areas, reverse=True)[:16],
        residual_removed_components=len(removed_areas),
        residual_removed_pixels=int(sum(removed_areas)),
        residual_removed_max_area=int(max(removed_areas)) if removed_areas else 0,
        residual_alpha0_gain=int((after_a == 0).sum()) - before_zero,
    )
    return canvas, stats


def finalize_v6_core(im):
    """V5 核心收边 + V6 严格残渣清理；重算全部最终指标。"""
    canvas, m = v5.finalize_core(im)
    core_alpha0 = int(m['alpha0'])
    core_components = int(m['final_components'])
    core_areas = list(m['final_comp_areas'])
    canvas, extra = strict_residual_clean(canvas)

    a = canvas[:, :, 3]
    ys, xs = np.where(a > 8)
    if len(xs) == 0:
        raise RuntimeError('V6 收边后 alpha>8 为空')
    bb = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    n, _, st, _ = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    comp_areas = sorted([int(st[j, cv2.CC_STAT_AREA]) for j in range(1, n)], reverse=True)
    zero = int((a == 0).sum())
    rgb_nz = int((canvas[:, :, :3][a == 0].max(axis=1) > 0).sum()) if zero else 0
    m.update(
        final_bbox=bb,
        margins=[bb[0], bb[1], v5.CANVAS_W - bb[2], v5.CANVAS_H - bb[3]],
        halo1_7=int(((a > 0) & (a <= 7)).sum()),
        alpha8_exact=int((a == 8).sum()),
        alpha0=zero,
        rgb_nonzero_at_a0=rgb_nz,
        full255=int((a == 255).sum()),
        semi_transparent=int(((a > 0) & (a < 255)).sum()),
        total_pixels=int(v5.CANVAS_W * v5.CANVAS_H),
        final_components=int(n - 1),
        final_comp_areas=comp_areas[:16],
        v5_core_alpha0=core_alpha0,
        v5_core_final_components=core_components,
        v5_core_final_comp_areas=core_areas[:16],
        **extra,
    )
    return canvas, m


def finalize_all():
    missing = [v6_path(it['id']) for it in PILOT if not os.path.exists(v6_path(it['id']))]
    if missing:
        raise RuntimeError('以下 V6 先锋打样成品尚不存在，拒绝部分收边：\n  ' + '\n  '.join(missing))
    report = {}
    for it in PILOT:
        id_ = it['id']
        p = v6_path(id_)
        bk = raw_backup_path(id_)
        os.makedirs(os.path.dirname(bk), exist_ok=True)
        backup_created = False
        if not os.path.exists(bk):
            shutil.copy2(p, bk)
            backup_created = True
        raw = cv2.imread(bk, cv2.IMREAD_UNCHANGED)
        t0 = time.time()
        canvas, m = finalize_v6_core(raw)
        elapsed = time.time() - t0

        tmp = p + '.writing.png'
        if not cv2.imwrite(tmp, canvas):
            raise RuntimeError('cv2.imwrite 失败: ' + tmp)
        os.replace(tmp, p)

        with Image.open(p) as im:
            im.load()
            disk_mode = im.mode
            disk_dims = list(im.size)
        if disk_mode != 'RGBA' or disk_dims != [v5.CANVAS_W, v5.CANVAS_H]:
            raise RuntimeError('%s 落盘回读异常 mode=%s dims=%s' % (p, disk_mode, disk_dims))
        disk = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        da = disk[:, :, 3]
        disk_alpha0 = int((da == 0).sum())
        disk_rgb_nz = int((disk[:, :, :3][da == 0].max(axis=1) > 0).sum()) if disk_alpha0 else 0
        if disk_rgb_nz != 0:
            raise RuntimeError('%s 落盘后 alpha=0 处仍有 %d 行非零 RGB' % (p, disk_rgb_nz))
        if disk_alpha0 != int(m['alpha0']):
            raise RuntimeError('%s 落盘 alpha0=%d != 内存 %d' % (p, disk_alpha0, m['alpha0']))

        raw_sha = v5.sha256_file(bk)
        final_sha = v5.sha256_file(p)
        m.update(
            id=id_, name=it['label'],
            manifest_role='V6 先锋打样（高挑档）' if id_ == '02_luwei' else 'V6 先锋打样（中等档）',
            source=os.path.relpath(p, ROOT).replace('\\', '/'),
            raw_backup=os.path.relpath(bk, ROOT).replace('\\', '/'),
            raw_backup_created_this_run=bool(backup_created),
            raw_backup_sha256=raw_sha,
            final_sha256=final_sha,
            elapsed_s=round(elapsed, 3),
            size=int(os.path.getsize(p)),
            disk_mode=disk_mode,
            disk_dims=disk_dims,
            disk_alpha0=disk_alpha0,
            disk_rgb_nonzero_at_a0=disk_rgb_nz,
        )
        report[id_] = m
        print('[finalize-v6] %s  raw[%dx%d %s] -> final %dx%d RGBA | core_comps=%d -> final_comps=%d '
              'removed_components=%d removed_px=%d max_removed=%d | alpha0=%d rgb_nz_at_a0=%d full255=%d '
              'semi=%d halo1_7=%d bbox=%s scale=%.4f margins=%s size=%d sha=%s'
              % (id_, raw.shape[1], raw.shape[0], str(raw.dtype), v5.CANVAS_W, v5.CANVAS_H,
                 m['v5_core_final_components'], m['final_components'], m['residual_removed_components'],
                 m['residual_removed_pixels'], m['residual_removed_max_area'], m['alpha0'],
                 m['rgb_nonzero_at_a0'], m['full255'], m['semi_transparent'], m['halo1_7'],
                 m['final_bbox'], m['scale'], m['margins'], m['size'], final_sha))

    report['_meta'] = dict(
        tool='scripts/finalize_v6_pilot_and_qa.py',
        generated_at=v5.now_str(),
        canvas=[v5.CANVAS_W, v5.CANVAS_H],
        color='RGBA 8-bit PNG (cv2 BGRA)',
        pipeline=[
            'v5.finalize_core: alpha>8 连通域>=60px 去飞点；按 alpha>8 内容框缩放置中于 (48,32,2634,4038) 安全框；后清 threshold=30 带 5x5 膨胀',
            'v6.strict_residual_clean: alpha>8 连通域只保留面积>=30px 的域，不膨胀，其余像素整像素清零',
            'alpha=0 -> RGB=(0,0,0)，重算最终 alpha/bbox/连通域并落盘回读校验',
        ],
        backup_policy='首次运行备份原始成品字节到 raw_pre_alpha_v6/<id>_base_v6_raw.png；重跑从备份恢复计算，不覆写首次备份',
        alpha_report_keys='顶层每个角色为指标字典，另含 _meta（含 sheets 验收图信息）',
    )
    write_json_atomic(REPORT, report)
    return report


# --------------------------------------------------------------------------- #
# 绘图基础工具
# --------------------------------------------------------------------------- #
def draw_pill_left(d, x, y, text, fnt, fg, bg, pad_x=14, pad_y=6):
    bb = d.textbbox((0, 0), text, font=fnt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    w, h = tw + 2 * pad_x, th + 2 * pad_y
    d.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg)
    d.text((x + w // 2, y + h // 2), text, font=fnt, fill=fg, anchor='mm')
    return int(w), int(h)


def wrap_text(d, text, fnt, maxw):
    """按实际像素宽度逐字折行（中文优先，保留显式换行）。"""
    lines, cur = [], ''
    for ch in text:
        if ch == '\n':
            lines.append(cur)
            cur = ''
            continue
        if not cur or d.textlength(cur + ch, font=fnt) <= maxw:
            cur += ch
        else:
            lines.append(cur)
            cur = ch
    if cur:
        lines.append(cur)
    return lines


def fit_height_slot(path, cell_w, cell_h, bg, frac, pad_x=20, pad_y=20):
    """按 alpha>8 内容框裁出人物，等比缩放到槽位有效高度的 frac 比例；
    水平居中；底对齐 y=cell_h-pad_y。返回 RGB 数组及几何审计信息。"""
    rgb, a = v5.load_rgba(path)
    x0, y0, x1, y1 = v5.alpha_bbox(a)
    rgb, a = rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]
    ch, cw = rgb.shape[:2]
    usable_h = cell_h - 2 * pad_y
    target_h = int(round(usable_h * frac))
    s = target_h / ch
    nw, nh = max(1, int(round(cw * s))), int(target_h)
    if nw > cell_w - 2 * pad_x:
        s = (cell_w - 2 * pad_x) / cw
        nw, nh = int(round(cw * s)), int(round(ch * s))
    pm, ar = v5.premult_resize(rgb, a, nw, nh, interp=cv2.INTER_AREA)
    arr = v5.composite_pm(pm, ar, bg)
    out = np.empty((cell_h, cell_w, 3), np.uint8)
    out[:] = np.array(bg, np.uint8)
    ox = (cell_w - nw) // 2
    baseline = cell_h - pad_y
    oy = baseline - nh
    if oy < 0 or ox < 0 or ox + nw > cell_w:
        raise RuntimeError('人物未装入槽位: src=%s scaled=%dx%d top=%d ox=%d cell=%dx%d' % (path, nw, nh, oy, ox, cell_w, cell_h))
    out[oy:oy + nh, ox:ox + nw] = arr
    # 用合成后与底色不同的像素再核对实际显示范围
    diff = np.any(arr != np.array(bg, np.uint8), axis=2)
    ys, xs = np.where(diff)
    shown_top = int(oy + ys.min()) if len(ys) else None
    shown_bottom = int(oy + ys.max() + 1) if len(ys) else None
    info = dict(
        source=os.path.relpath(path, ROOT).replace('\\', '/'),
        source_content_bbox=[x0, y0, x1, y1], source_content_size=[cw, ch],
        requested_frac=round(float(frac), 4), slot=[cell_w, cell_h], usable_h=usable_h, target_h=int(target_h),
        scaled_size=[int(nw), int(nh)], top=int(oy), bottom=int(oy + nh), baseline=int(baseline),
        x=int(ox), actual_frac=round(nh / usable_h, 4),
        shown_top=shown_top, shown_bottom=shown_bottom,
        bottom_aligned=bool(shown_bottom == baseline),
    )
    return out, info


def save_sheet_atomic(sheet, out_path, exp_w, exp_h):
    tmp = out_path + '.writing.png'
    sheet.save(tmp)
    os.replace(tmp, out_path)
    return v5._verify_sheet(out_path, exp_w, exp_h)


# --------------------------------------------------------------------------- #
# 验收图一：四人身高阶梯 深浅底合照
# --------------------------------------------------------------------------- #
def build_lineup(out_path=SHEET_LINEUP, stamp=None):
    W, M, G, N = 4096, 44, 16, 4
    CW = (W - 2 * M - (N - 1) * G) // N
    CH = 1320
    TITLE_H, HDR_H, RCAP_H, ROWGAP, FOOT_H = 120, 104, 60, 22, 64
    y_hdr = TITLE_H
    y_dcap = y_hdr + HDR_H
    y_dstage = y_dcap + RCAP_H
    y_lcap = y_dstage + CH + ROWGAP
    y_lstage = y_lcap + RCAP_H
    FOOT_Y = y_lstage + CH
    H = FOOT_Y + FOOT_H
    assert CW == 990 and y_dstage == 284 and y_lstage == 1686 and H == 3070
    ts = stamp or v5.now_str()
    PAD_X, PAD_Y = 20, 20
    USABLE_H = CH - 2 * PAD_Y
    BASELINE = CH - PAD_Y
    TALL_H = int(round(USABLE_H * 0.94))
    MID_H = int(round(USABLE_H * 0.85))
    assert USABLE_H == 1280 and TALL_H == 1203 and MID_H == 1088

    lineup = [
        dict(id='01_shenyan', name='01 沈砚', tag='语文 · V5 成品 ｜ 高挑档 172cm ｜ 槽位 94%', tier='高挑档', frac=0.94, path=v5.v5_path('01_shenyan'), role='高挑档 · V5 成品'),
        dict(id='02_luwei', name='02 陆微', tag='数学 · V6 成品 ｜ 高挑档 166cm ｜ 槽位 94%', tier='高挑档', frac=0.94, path=v6_path('02_luwei'), role='高挑档 · V6 先锋打样'),
        dict(id='04_zhouheng', name='04 周衡 REF', tag='政治 · 画风基准 REF ｜ 中等档 161cm ｜ 槽位 85%', tier='中等档', frac=0.85, path=ZH_REF, role='中等档 · 画风基准 REF'),
        dict(id='06_suli', name='06 苏璃', tag='化学 · V6 成品 ｜ 中等档 151cm ｜ 槽位 85%', tier='中等档', frac=0.85, path=v6_path('06_suli'), role='中等档 · V6 先锋打样'),
    ]
    sheet = Image.new('RGB', (W, H), (22, 25, 34))
    d = ImageDraw.Draw(sheet)

    # 标题
    d.rectangle([0, 0, W - 1, TITLE_H - 1], fill=(13, 16, 24))
    d.rectangle([M, 31, M + 7, TITLE_H - 31], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 V6 先锋打样 · 四人身高阶梯深浅底合照（高挑档 94% ／ 中等档 85%）',
           font=v5.font(44, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), 'ZHISTAR ｜ V6 PILOT ｜ 2730×4096 RGBA', font=v5.font(26, False),
           fill=(150, 164, 188), anchor='rm')

    # 列头
    d.rectangle([0, y_hdr, W - 1, y_dcap - 1], fill=(24, 28, 40))
    for i, it in enumerate(lineup):
        x0 = M + i * (CW + G)
        cx = x0 + CW // 2
        accent = GOLD if it['tier'] == '高挑档' else MID_BLUE
        d.rectangle([x0, y_hdr, x0 + CW - 1, y_hdr + 5], fill=accent)
        d.text((cx, y_hdr + 34), it['name'], font=v5.font(42, True), fill=(247, 248, 251), anchor='mm')
        d.text((cx, y_hdr + 77), it['tag'], font=v5.font(24, False), fill=accent, anchor='mm')

    # 深浅底 + 标题条（底色铺满，之后贴入人物）
    d.rectangle([0, y_dcap, W - 1, y_lcap + RCAP_H - 1], fill=GALLERY)
    d.rectangle([0, y_dcap, W - 1, y_dstage + CH - 1], fill=DARK)
    d.rectangle([0, y_lcap, W - 1, y_lstage + CH - 1], fill=LIGHT)
    cap_fg = (202, 211, 226)
    d.text((M + 6, y_dcap + RCAP_H // 2), 'DARK ｜ 深底 #0A0D14 ｜ 上排：高挑组 01 / 02 与 中等组 04 / 06 同台对照',
           font=v5.font(27, True), fill=cap_fg, anchor='lm')
    d.text((W - M - 6, y_dcap + RCAP_H // 2), '脚底基线对齐 ｜ 高挑档 94% ｜ 中等档 85%', font=v5.font(25, False),
           fill=(151, 165, 190), anchor='rm')
    d.text((M + 6, y_lcap + RCAP_H // 2), 'LIGHT ｜ 浅底 #F6F4EE ｜ 下排：同槽位同基线，检查透明边缘 / 白边 / 抽卡质感',
           font=v5.font(27, True), fill=(58, 65, 82), anchor='lm')
    d.text((W - M - 6, y_lcap + RCAP_H // 2), '脚底基线对齐 ｜ 高挑档 94% ｜ 中等档 85%', font=v5.font(25, False),
           fill=(92, 101, 120), anchor='rm')

    # 贴入四列 × 两排人物
    columns = []
    for stage_y, stage_bg, stage_name in ((y_dstage, DARK, 'dark'), (y_lstage, LIGHT, 'light')):
        for i, it in enumerate(lineup):
            x0 = M + i * (CW + G)
            arr, info = fit_height_slot(it['path'], CW, CH, stage_bg, it['frac'], pad_x=PAD_X, pad_y=PAD_Y)
            sheet.paste(Image.fromarray(arr, 'RGB'), (x0, stage_y))
            info.update(id=it['id'], name=it['name'], tier=it['tier'], frac=it['frac'], stage=stage_name,
                        x=x0, baseline_y=stage_y + BASELINE)
            if stage_name == 'dark':
                columns.append(info)
            else:
                # 深浅两排的几何必须一致
                a = next(c for c in columns if c['id'] == it['id'])
                assert (a['scaled_size'], a['top'], a['baseline'], a['bottom_aligned']) == (info['scaled_size'], info['top'], info['baseline'], info['bottom_aligned'])

    # 槽位标牌 + 基线 + 边框（在人物贴入后画，位置都在人物上方/脚底以下，不遮人物）
    for stage_y, stage_bg, stage_name in ((y_dstage, DARK, 'dark'), (y_lstage, LIGHT, 'light')):
        for i, it in enumerate(lineup):
            x0 = M + i * (CW + G)
            cx = x0 + CW // 2
            tall = it['tier'] == '高挑档'
            if stage_name == 'dark':
                accent = GOLD if tall else MID_BLUE
                fg, pbg = accent, (27, 33, 48)
                line_color = (46, 54, 72)
            else:
                accent = (118, 80, 10) if tall else (36, 72, 128)
                fg, pbg = accent, ((247, 233, 195) if tall else (223, 235, 250))
                line_color = (208, 201, 185)
            txt = '%s %d%%' % (it['tier'], int(round(it['frac'] * 100)))
            draw_pill_left(d, x0 + 18, stage_y + 18, txt, v5.font(25, True), fg, pbg, pad_x=16, pad_y=7)
            d.line([(x0 + 14, stage_y + BASELINE), (x0 + CW - 14, stage_y + BASELINE)], fill=line_color, width=2)
            d.rectangle([x0, stage_y, x0 + CW - 1, stage_y + CH - 1], outline=((36, 43, 60) if stage_name == 'dark' else (219, 212, 196)), width=1)

    # QA：底色必须精确等于约定色值
    px = sheet.load()
    for yy in (y_dstage, y_lstage):
        got = px[4, yy + 4]
        exp = DARK if yy == y_dstage else LIGHT
        if got != exp:
            raise RuntimeError('底色校验失败 y=%d got=%s expected=%s' % (yy, got, exp))

    # 页脚
    d.rectangle([0, FOOT_Y, W - 1, H - 1], fill=(13, 16, 24))
    foot = ('排版说明：四列槽位同为 %d×%d px，有效高度 %d px；高挑档目标高 %d px（94%%），中等档目标高 %d px（85%%）；'
            '全员按 alpha>8 内容框等比缩放、横向居中、脚底对齐同一条基线（槽内 y=%d）。' % (CW, CH, USABLE_H, TALL_H, MID_H, BASELINE))
    d.text((M, FOOT_Y + FOOT_H // 2), foot, font=v5.font(25, False), fill=(172, 184, 204), anchor='lm')
    d.text((W - M, FOOT_Y + FOOT_H // 2), 'QA ｜ 深/浅底色像素已断言 ｜ ' + ts, font=v5.font(21, False),
           fill=(122, 134, 156), anchor='rm')

    meta = save_sheet_atomic(sheet, out_path, W, H)
    info = dict(meta)
    info.update(
        title='知星 V6 先锋打样 · 四人身高阶梯深浅底合照',
        layout=dict(slot=[CW, CH], pad_x=PAD_X, pad_y=PAD_Y, usable_h=USABLE_H, baseline=BASELINE,
                    tall_target_h=TALL_H, medium_target_h=MID_H, dark_bg=list(DARK), light_bg=list(LIGHT),
                    dark_stage_y=y_dstage, light_stage_y=y_lstage, title_h=TITLE_H, header_y=y_hdr,
                    footer_y=FOOT_Y, stamp=ts),
        columns=columns,
    )
    print('[sheet1] %s size=%dx%d bytes=%d sha=%s' % (meta['rel'], W, H, meta['bytes'], meta['sha256']))
    for c in columns:
        print('   %-11s %-7s target=%d scaled=%s top=%d bottom=%d baseline=%d actual=%.2f%% bottom_aligned=%s'
              % (c['id'], c['tier'], c['target_h'], c['scaled_size'], c['top'], c['bottom'], c['baseline'], c['actual_frac'] * 100, c['bottom_aligned']))
    return info


# --------------------------------------------------------------------------- #
# 验收图二：02 陆微 / 06 苏璃 V5→V6 全身 + 特写
# --------------------------------------------------------------------------- #
NOTES = {
    '02_luwei': [
        ('① 彻底去工服化',
         '白色工服短夹克退场 → 深蓝军装风短外套 + 蓝色领带 + 金色绣线，学院制服感转成角色私服。'),
        ('② 动作盘活',
         '从直立站桩到单手推眼镜、另一手抱古籍，重心偏移，冷淡学姐的从容与活人感立住了。'),
        ('③ 细节拉满',
         '金丝眼镜、蓝挑染、ZS-02 胸牌与怀中古籍同框清晰；脸部、手势、服装层次都更耐看。'),
        ('④ 画风统一',
         '深蓝主色 + 金线高光 + 硬边赛璐璐阴影，与周衡 REF 的抽卡级质感对齐到同一代。'),
    ],
    '06_suli': [
        ('① 彻底去工服化',
         '白色工服短夹克 → 深紫短夹克 + 紫色短裙 + 上推的护目镜，工服感换成古灵精怪的炼金少女私服。'),
        ('② 动作盘活',
         '从直立站桩到单脚抬起、身体前倾，抬手互动、另一手托紫晶烧瓶，整张立绘从“静”变“活”。'),
        ('③ 细节拉满',
         '小虎牙、ZS-05 胸牌、紫晶烧瓶与大腿三支试管腿环完整可见；发丝与裙摆动态跟着动作走。'),
        ('④ 画风统一',
         '紫晶高光 + 深紫层次 + 硬边赛璐璐阴影，与 02 陆微、周衡 REF 统一在同一代抽卡质感里。'),
    ],
}


def crop_abs_final(path, box):
    rgb, a = v5.load_rgba(path)
    h, w = a.shape
    x0, y0, x1, y1 = box
    x0, x1 = max(0, x0), min(w, x1)
    y0, y1 = max(0, y0), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        raise ValueError('bad zoom box %s for %s' % (box, path))
    meta = dict(box=[x0, y0, x1, y1], size=[x1 - x0, y1 - y0])
    return rgb[y0:y1, x0:x1].copy(), a[y0:y1, x0:x1].copy(), meta


def render_to_width(rgb, a, target_w, bg):
    ch, cw = rgb.shape[:2]
    nw = int(target_w)
    nh = max(1, int(round(ch * nw / cw)))
    interp = cv2.INTER_AREA if (nw <= cw and nh <= ch) else cv2.INTER_LANCZOS4
    pm, ar = v5.premult_resize(rgb, a, nw, nh, interp=interp)
    return v5.composite_pm(pm, ar, bg), nh


def add_zoom(panel, d, x, y, w, path, box, label, caption, accent_ink, *, label_sz=25, cap_sz=20, caption_lines=None):
    """在奶油底 panel 上放一个带标题/说明的局部放大卡；返回 (next_y, info)。"""
    d.text((x, y), label, font=v5.font(label_sz, True), fill=accent_ink, anchor='la')
    rgb, a, meta = crop_abs_final(path, box)
    arr, nh = render_to_width(rgb, a, w, CARD)
    iy = y + 36
    panel.paste(Image.fromarray(arr, 'RGB'), (x, iy))
    d.rectangle([x - 1, iy - 1, x + w, iy + nh], outline=(214, 205, 188), width=1)
    cy = iy + nh + 8
    lines = caption_lines or [caption]
    for ln in lines:
        d.text((x, cy), ln, font=v5.font(cap_sz, False), fill=(112, 102, 88), anchor='la')
        cy += int(cap_sz * 1.45)
    info = dict(label=label, caption=' / '.join(lines), crop_box=meta['box'], source_crop_size=meta['size'],
                scaled_size=[int(w), int(nh)], origin=[int(x), int(iy)], caption_color='#706658')
    return cy + 16, info


def build_detail_panel(row, W, H):
    """制作一块 1640x1150 的浅底 V6 特写证据板（返回 PIL RGB + audit dict）。"""
    accent, ink = row['accent'], row['accent_ink']
    path = v6_path(row['id'])
    panel = Image.new('RGB', (W, H), CARD)
    d = ImageDraw.Draw(panel)
    d.rectangle([0, 0, W - 1, 5], fill=accent)
    audit = dict(panel=[W, H], bg=list(CARD), zooms=[])

    if row['id'] == '02_luwei':
        # 主图：02_face_wide，最终成品坐标相对内容框 (0.10,0.95,0,0.30)，含全头/脸/眼镜/胸牌/推镜手
        rgb, a, meta = v5.face_crop(path, fx0=0.10, fx1=0.95, fy0=0.0, fy1=0.30)
        fh = 1064
        arr, nw = v5.scaled_card(rgb, a, fh, CARD)
        px, py = 16, (H - fh) // 2
        panel.paste(Image.fromarray(arr, 'RGB'), (px, py))
        main_right = px + nw
        audit['main'] = dict(crop_meta=meta, fh=fh, scaled_size=[int(nw), int(fh)], origin=[px, py])

        sx = main_right + 22
        sw = W - 18 - sx
        d.line([(sx - 11, 34), (sx - 11, H - 34)], fill=(224, 216, 200), width=2)
        d.text((sx + 4, 24), '细节放大', font=v5.font(30, True), fill=ink, anchor='la')
        d.text((sx + 4, 62), 'V6 原图局部 · 未重绘', font=v5.font(20, False), fill=(122, 112, 98), anchor='la')
        d.line([(sx + 4, 94), (sx + sw - 4, 94)], fill=(220, 212, 195), width=2)
        zw = sw - 12
        zx = sx + 6
        # 最终成品的绝对坐标（= raw 坐标经收边居中后的平移 (24,11)）
        nxt, inf1 = add_zoom(panel, d, zx, 106, zw, path, [1274, 311, 1724, 631], '金丝眼镜',
                             '镜框 / 鼻托 / 推镜手势', ink)
        audit['zooms'].append(inf1)
        nxt, inf2 = add_zoom(panel, d, zx, nxt, zw, path, [1584, 851, 1834, 1051], 'ZS-02 胸牌',
                             'ZHISTAR · ZS-02 · 蓝底条', ink)
        audit['zooms'].append(inf2)
        audit['side_x'], audit['side_w'] = sx, sw
        audit['bottom_y'] = nxt
        return panel, audit

    # 06 苏璃：主图取 alpha 框顶部 66%（含全脸/小虎牙/胸牌/三支试管腿环），左侧通高
    rgb, a, meta = v5.face_crop(path, fx0=0.0, fx1=1.0, fy0=0.0, fy1=0.66)
    fh = 1100
    arr, nw = v5.scaled_card(rgb, a, fh, CARD)
    px, py = 16, (H - fh) // 2
    panel.paste(Image.fromarray(arr, 'RGB'), (px, py))
    main_right = px + nw
    audit['main'] = dict(crop_meta=meta, fh=fh, scaled_size=[int(nw), int(fh)], origin=[px, py])

    sx = main_right + 24
    sw = W - 18 - sx
    d.line([(sx - 11, 34), (sx - 11, H - 34)], fill=(224, 216, 200), width=2)
    d.text((sx + 2, 22), '细节放大 ｜ 小虎牙 · 胸牌 · 试管腿环', font=v5.font(30, True), fill=ink, anchor='la')
    d.line([(sx + 2, 72), (sx + sw - 2, 72)], fill=(220, 212, 195), width=2)

    top_w, gap = 360, 24
    x1 = sx + (sw - (2 * top_w + gap)) // 2
    x2 = x1 + top_w + gap
    # 最终成品绝对坐标（= raw 坐标经收边后 y 平移 -18）
    nxt1, inf1 = add_zoom(panel, d, x1, 82, top_w, path, [1150, 682, 1600, 1082], '脸部 ｜ 小虎牙',
                           '紫晶瞳 · 小虎牙 · 点颊手势', ink)
    audit['zooms'].append(inf1)
    nxt2, inf2 = add_zoom(panel, d, x2, 82, top_w, path, [1500, 1132, 1900, 1532], '胸前 ｜ ZS-05 胸牌',
                           'ZHISTAR · ZS-05 · 紫色底条', ink)
    audit['zooms'].append(inf2)
    # 第三张：大腿三支试管腿环，宽幅居中放在下方
    leg_w = 540
    lx = sx + (sw - leg_w) // 2
    ly = 520
    d.text((lx, ly), '腿部 ｜ 三支试管腿环　裙摆 · 腰带 · 腿环', font=v5.font(25, True), fill=ink, anchor='la')
    rgb3, a3, meta3 = crop_abs_final(path, [540, 1677, 1529, 2721])
    arr3, nh3 = render_to_width(rgb3, a3, leg_w, CARD)
    ly_img = ly + 36
    panel.paste(Image.fromarray(arr3, 'RGB'), (lx, ly_img))
    d.rectangle([lx - 1, ly_img - 1, lx + leg_w, ly_img + nh3], outline=(214, 205, 188), width=1)
    audit['zooms'].append(dict(label='三支试管腿环', caption='裙摆 · 腰带 · 腿环', crop_box=meta3['box'],
                               source_crop_size=meta3['size'], scaled_size=[int(leg_w), int(nh3)], origin=[int(lx), int(ly_img)]))
    audit['side_x'], audit['side_w'] = sx, sw
    audit['bottom_y'] = max(nxt1, nxt2, ly_img + nh3 + 14)
    return panel, audit


def draw_notes(d, x, ry, row, w, h):
    accent = row['accent']
    ink_title = accent
    d.text((x, ry + 18), 'V6 变化点', font=v5.font(38, True), fill=ink_title, anchor='la')
    d.text((x + w, ry + 28), '%s %s ｜ V5 → V6' % (row['num'], row['name']), font=v5.font(25, False),
           fill=(158, 171, 196), anchor='ra')
    d.line([(x, ry + 76), (x + w - 1, ry + 76)], fill=(54, 62, 82), width=2)
    y = ry + 94
    f_head = v5.font(32, True)
    f_body = v5.font(26, False)
    head_h, line_h = 40, 38
    for title, body in NOTES[row['id']]:
        lines = wrap_text(d, body, f_body, w - 62)
        card_h = 14 + head_h + 6 + len(lines) * line_h + 12
        d.rounded_rectangle([x, y, x + w - 1, y + card_h], radius=14, fill=NOTE_BG, outline=(42, 50, 68), width=1)
        d.rectangle([x + 2, y + 14, x + 6, y + card_h - 14], fill=accent)
        d.text((x + 24, y + 14), title, font=f_head, fill=accent, anchor='la')
        ty = y + 14 + head_h + 4
        for ln in lines:
            d.text((x + 24, ty), ln, font=f_body, fill=(221, 226, 236), anchor='la')
            ty += line_h
        y += card_h + 14
    if y > ry + h - 8:
        raise RuntimeError('notes overflow for %s: bottom=%d limit=%d' % (row['id'], y, ry + h - 8))
    return int(y)


def draw_left_label(d, x, ry, row, w, h):
    accent = row['accent']
    d.rounded_rectangle([x, ry, x + w - 1, ry + h - 1], radius=16, fill=LABEL_BG, outline=(40, 48, 66), width=1)
    d.rectangle([x, ry + 22, x + 5, ry + h - 22], fill=accent)
    # 柔和的大号底纹数字
    d.text((x + w // 2, ry + h - 42), row['num'], font=v5.font(210, True), fill=(27, 32, 49), anchor='ms')
    d.text((x + 24, ry + 28), '%s · %s' % (row['num'], row['subject']), font=v5.font(28, True), fill=accent, anchor='la')
    d.text((x + 24, ry + 70), row['name'], font=v5.font(74, True), fill=(247, 249, 252), anchor='la')
    d.text((x + 24, ry + 174), '%s · %dcm' % (row['tier'], row['cm']), font=v5.font(30, True), fill=(230, 235, 244), anchor='la')
    d.line([(x + 24, ry + 236), (x + w - 24, ry + 236)], fill=(48, 56, 74), width=2)
    d.text((x + 24, ry + 270), 'V5 → V6', font=v5.font(48, True), fill=accent, anchor='la')
    d.text((x + 24, ry + 342), '全身对比 ＋ 细节特写', font=v5.font(25, False), fill=(170, 182, 204), anchor='la')
    # 迷你图例
    ly = ry + 420
    d.ellipse([x + 24, ly + 7, x + 38, ly + 21], fill=V5_BLUE)
    d.text((x + 52, ly), 'V5  上一版成品', font=v5.font(25, False), fill=(194, 203, 220), anchor='la')
    ly += 44
    d.ellipse([x + 24, ly + 7, x + 38, ly + 21], fill=accent)
    d.text((x + 52, ly), 'V6  本轮先锋打样', font=v5.font(25, False), fill=(214, 221, 234), anchor='la')
    # 底部高亮 pill
    draw_pill_left(d, x + 24, ry + h - 104, 'V6 先锋打样', v5.font(25, True), (20, 22, 30), accent, pad_x=18, pad_y=8)


def build_compare_and_closeup(out_path=SHEET_COMPARE, stamp=None):
    W, M = 4096, 44
    TITLE_H, COLHDR_H, ROW_H, ROW_GAP, FOOT_H = 120, 56, 1150, 24, 72
    LABEL_W, GAP, FULL_W, DETAIL_W, NOTE_W = 300, 20, 540, 1640, 908
    x_label = M
    x_v5 = x_label + LABEL_W + GAP
    x_v6 = x_v5 + FULL_W + GAP
    x_detail = x_v6 + FULL_W + GAP
    x_note = x_detail + DETAIL_W + GAP
    assert x_note + NOTE_W == W - M
    assert (x_label, x_v5, x_v6, x_detail, x_note) == (44, 364, 924, 1484, 3144)
    y_colhdr = TITLE_H
    y_row0 = TITLE_H + COLHDR_H
    y_foot = y_row0 + 2 * ROW_H + ROW_GAP
    H = y_foot + FOOT_H
    assert y_row0 == 176 and y_foot == 2500 and H == 2572
    ts = stamp or v5.now_str()
    FULL_H, BASE_PAD = 1110, 20

    sheet = Image.new('RGB', (W, H), GALLERY)
    d = ImageDraw.Draw(sheet)
    # 标题
    d.rectangle([0, 0, W - 1, TITLE_H - 1], fill=(11, 14, 22))
    d.rectangle([M, 30, M + 7, 90], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 V6 先锋打样 · 02 陆微 / 06 苏璃　V5 → V6 全身 + 特写对照',
           font=v5.font(46, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), 'ZHISTAR ｜ V6 PILOT ｜ CUTOUT & CLOSE-UP', font=v5.font(26, False),
           fill=(150, 164, 188), anchor='rm')
    # 列头
    d.rectangle([0, y_colhdr, W - 1, y_row0 - 1], fill=(22, 26, 38))
    yc = y_colhdr + COLHDR_H // 2
    d.text((x_label + 6, yc), '对照项目 ｜ V5 → V6', font=v5.font(26, True), fill=(150, 164, 188), anchor='lm')
    d.text((x_v5 + FULL_W // 2, yc), 'V5 全身 ｜ 上一版', font=v5.font(31, True), fill=V5_BLUE, anchor='mm')
    d.text((x_v6 + FULL_W // 2, yc), 'V6 全身 ｜ 本轮先锋打样', font=v5.font(31, True), fill=GOLD, anchor='mm')
    d.text((x_detail + DETAIL_W // 2, yc), 'V6 特写 ｜ 脸部 · 胸牌 · 关键细节（同一张 V6 成品直接裁切）', font=v5.font(31, True),
           fill=GOLD, anchor='mm')
    d.text((x_note + NOTE_W // 2, yc), 'V6 变化点 ｜ 四大升级看点', font=v5.font(31, True), fill=GOLD, anchor='mm')

    rows = [
        dict(PILOT[0], accent=GOLD, accent_ink=(140, 91, 10)),
        dict(PILOT[1], accent=LILAC, accent_ink=(92, 56, 150)),
    ]
    audit_rows = []
    for idx, row in enumerate(rows):
        ry = y_row0 + idx * (ROW_H + ROW_GAP)
        draw_left_label(d, x_label, ry, row, LABEL_W, ROW_H)
        # 全身：同样 540x1150 奶油卡片，目标高 1110，底对齐 y=1130
        arr5, i5 = fit_height_slot(v5.v5_path(row['id']), FULL_W, ROW_H, CARD, 1.0, pad_x=10, pad_y=BASE_PAD)
        arr6, i6 = fit_height_slot(v6_path(row['id']), FULL_W, ROW_H, CARD, 1.0, pad_x=10, pad_y=BASE_PAD)
        for info in (i5, i6):
            assert info['scaled_size'][1] == FULL_H and info['bottom_aligned'] and info['baseline'] == ROW_H - BASE_PAD
            info['baseline_y'] = ry + info['baseline']
        sheet.paste(Image.fromarray(arr5, 'RGB'), (x_v5, ry))
        sheet.paste(Image.fromarray(arr6, 'RGB'), (x_v6, ry))
        d.rectangle([x_v5, ry, x_v5 + FULL_W - 1, ry + ROW_H - 1], outline=(214, 206, 189), width=1)
        d.rectangle([x_v6, ry, x_v6 + FULL_W - 1, ry + ROW_H - 1], outline=row['accent_ink'] if row['id'] == '06_suli' else (194, 155, 93), width=2)
        # 基线标记（脚底下方 0px 处，横线不遮人物）
        for xf in (x_v5, x_v6):
            d.line([(xf + 16, ry + ROW_H - BASE_PAD), (xf + FULL_W - 16, ry + ROW_H - BASE_PAD)], fill=(212, 204, 186), width=2)
        # V6 特写板
        panel, j = build_detail_panel(row, DETAIL_W, ROW_H)
        sheet.paste(panel, (x_detail, ry))
        d.rectangle([x_detail, ry, x_detail + DETAIL_W - 1, ry + ROW_H - 1], outline=(214, 206, 189), width=1)
        # 右侧变化点
        notes_bottom = draw_notes(d, x_note, ry, row, NOTE_W, ROW_H)
        audit_rows.append(dict(id=row['id'], name=row['name'], row_y=ry, label=dict(x=x_label, y=ry, w=LABEL_W, h=ROW_H),
                               v5_full=i5, v6_full=i6, detail=j, notes_bottom_y=notes_bottom))
        print('[sheet2] row=%s ry=%d V5 scaled=%s top=%d base=%d | V6 scaled=%s top=%d base=%d | detail main=%s bottom_y=%d notes_bottom=%d'
              % (row['id'], ry, i5['scaled_size'], i5['top'], i5['baseline_y'], i6['scaled_size'], i6['top'], i6['baseline_y'],
                 j['main']['scaled_size'], j['bottom_y'], notes_bottom))

    # 页脚
    d.rectangle([0, y_foot, W - 1, H - 1], fill=(11, 14, 22))
    foot = ('验收口径：V5 / V6 全身同为 540×1150 px 卡片、目标高 %d px、脚底基线 y=%d 对齐；'
            'V6 特写取自最终透明成品局部并合成到 #F6F4EE 浅底，不重绘、不改字。' % (FULL_H, ROW_H - BASE_PAD))
    d.text((M, y_foot + FOOT_H // 2), foot, font=v5.font(25, False), fill=(172, 184, 204), anchor='lm')
    d.text((W - M, y_foot + FOOT_H // 2), 'ZHISTAR · V6 PILOT · ' + ts, font=v5.font(21, False),
           fill=(122, 134, 156), anchor='rm')

    meta = save_sheet_atomic(sheet, out_path, W, H)
    info = dict(meta)
    info.update(
        title='知星 V6 先锋打样 · 02 陆微 / 06 苏璃 V5→V6 全身 + 特写对照',
        layout=dict(title_h=TITLE_H, col_header_y=y_colhdr, row_y=[y_row0, y_row0 + ROW_H + ROW_GAP], row_h=ROW_H,
                    footer_y=y_foot, x={'label': x_label, 'v5_full': x_v5, 'v6_full': x_v6, 'v6_detail': x_detail, 'notes': x_note},
                    widths={'label': LABEL_W, 'full': FULL_W, 'detail': DETAIL_W, 'notes': NOTE_W},
                    full_target_h=FULL_H, full_baseline=ROW_H - BASE_PAD, stamp=ts),
        rows=audit_rows,
    )
    print('[sheet2] %s size=%dx%d bytes=%d sha=%s' % (meta['rel'], W, H, meta['bytes'], meta['sha256']))
    return info


# --------------------------------------------------------------------------- #
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sheets-only', action='store_true', help='只重绘两张验收图')
    args = ap.parse_args()
    t0 = time.time()
    if args.sheets_only:
        if not os.path.exists(REPORT):
            raise RuntimeError('缺少报告，无法 --sheets-only：' + REPORT)
        with open(REPORT, 'r', encoding='utf-8') as fh:
            report = json.load(fh)
    else:
        report = finalize_all()
    s1 = build_lineup()
    s2 = build_compare_and_closeup()
    meta = report.setdefault('_meta', {})
    meta['sheets_updated_at'] = v5.now_str()
    meta['sheets'] = {'lineup_dark_light': s1, 'compare_and_closeup': s2}
    write_json_atomic(REPORT, report)
    print('[done] report=%s | total %.1fs' % (os.path.relpath(REPORT, ROOT).replace('\\', '/'), time.time() - t0))


if __name__ == '__main__':
    main()
