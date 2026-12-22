# -*- coding: utf-8 -*-
"""知星 V6.1 先锋修正版：02 陆微 / 06 苏璃 透明收边 + 两张验收图。

用法（workspace 根目录）：
    D:\\AI\\venv\\Scripts\\python.exe scripts/finalize_v6_1_pilot_and_qa.py
可选：
    --sheets-only   只重绘两张验收图（跳过收边，读取已有报告）

一、收边
  复用 V6 的严格残渣清理管线 v6.finalize_v6_core(raw)：
  v5.finalize_core -> alpha>8 连通域仅保留 >=30px 主域（不膨胀）-> alpha=0 处 RGB=0 -> 重算指标。
  原始 V6.1 成品先原字节备份到 <id>/raw_pre_alpha_v6_1/<id>_base_v6_1_raw.png；
  重复运行从备份恢复计算，保证幂等，不覆写首次备份。

二、验收图
  1) _v6_1_pilot_lineup_dark_light.png：四列身高阶梯深浅底合照（4096×3070）。
  2) _v6_1_pilot_compare_and_closeup.png：V6 -> V6.1 全身对比 + 成品局部放大（4096×2672）。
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
import finalize_v6_pilot_and_qa as v6  # noqa: E402

ROOT = v5.ROOT
OUT = v5.OUT
ZH_REF = v5.ZH_REF
GOLD = v5.GOLD
DARK = v5.DARK
LIGHT = v5.LIGHT
CARD = v5.CARD
GALLERY = v5.GALLERY

V61_TITLE = '知星 V6.1 先锋修正版'
PILOT = [
    dict(id='02_luwei', num='02', name='陆微', label='02 陆微', subject='数学',
         tier='高挑档', cm=166, frac=0.94),
    dict(id='06_suli', num='06', name='苏璃', label='06 苏璃', subject='化学',
         tier='中等档', cm=151, frac=0.85),
]
REPORT = os.path.join(OUT, '_v6_1_pilot_alpha_report.json')
SHEET_LINEUP = os.path.join(OUT, '_v6_1_pilot_lineup_dark_light.png')
SHEET_COMPARE = os.path.join(OUT, '_v6_1_pilot_compare_and_closeup.png')
OFFICIAL_BADGE_SRC = os.path.join(ROOT, 'public', 'assets', 'badges', 'badge_D_dual_system.png')

PREV_BLUE = (124, 157, 222)
MID_BLUE = (148, 186, 235)
LILAC = (190, 158, 245)
LABEL_BG = (20, 24, 36)
NOTE_BG = (21, 26, 40)
HAIRLINE = (52, 60, 80)
MUTED_INK = (112, 102, 88)
PALE_RULE = (220, 212, 195)


def v61_path(id_):
    return os.path.join(OUT, id_, id_ + '_base_v6_1.png')


def raw_backup_path(id_):
    return os.path.join(OUT, id_, 'raw_pre_alpha_v6_1', id_ + '_base_v6_1_raw.png')


def write_json_atomic(path, obj):
    tmp = path + '.writing.json'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    os.replace(tmp, path)


def rel(path):
    return os.path.relpath(path, ROOT).replace('\\', '/')


# --------------------------------------------------------------------------- #
# 一、V6.1 收边（与 V6 同管线；文件/备份/报告独立）
# --------------------------------------------------------------------------- #
def finalize_all():
    missing = [v61_path(it['id']) for it in PILOT if not os.path.exists(v61_path(it['id']))]
    if missing:
        raise RuntimeError('以下 V6.1 成品尚不存在，拒绝部分收边：\n  ' + '\n  '.join(missing))
    report = {}
    for it in PILOT:
        id_ = it['id']
        p = v61_path(id_)
        bk = raw_backup_path(id_)
        os.makedirs(os.path.dirname(bk), exist_ok=True)
        backup_created = False
        if not os.path.exists(bk):
            shutil.copy2(p, bk)
            backup_created = True
        raw = cv2.imread(bk, cv2.IMREAD_UNCHANGED)
        if raw is None:
            raise RuntimeError('无法读取 raw 备份: ' + bk)
        t0 = time.time()
        canvas, m = v6.finalize_v6_core(raw)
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
        if int(m['final_components']) != 1 or int(m['halo1_7']) != 0:
            raise RuntimeError('%s 收边残域/光晕异常: comps=%s halo=%s' % (p, m['final_components'], m['halo1_7']))

        raw_sha = v5.sha256_file(bk)
        final_sha = v5.sha256_file(p)
        m.update(
            id=id_, name=it['label'],
            manifest_role='V6.1 先锋修正版（高挑档）' if id_ == '02_luwei' else 'V6.1 先锋修正版（中等档）',
            source=rel(p), raw_backup=rel(bk), raw_backup_created_this_run=bool(backup_created),
            raw_backup_sha256=raw_sha, final_sha256=final_sha,
            elapsed_s=round(elapsed, 3), size=int(os.path.getsize(p)),
            disk_mode=disk_mode, disk_dims=disk_dims, disk_alpha0=disk_alpha0,
            disk_rgb_nonzero_at_a0=disk_rgb_nz,
        )
        report[id_] = m
        print('[finalize-v6.1] %s raw[%dx%d %s] -> final %dx%d RGBA | core_comps=%d -> final_comps=%d '
              'removed=%d px=%d | alpha0=%d rgb_nz_at_a0=%d full255=%d semi=%d halo1_7=%d '
              'bbox=%s scale=%.4f margins=%s size=%d sha=%s'
              % (id_, raw.shape[1], raw.shape[0], str(raw.dtype), v5.CANVAS_W, v5.CANVAS_H,
                 m['v5_core_final_components'], m['final_components'], m['residual_removed_components'],
                 m['residual_removed_pixels'], m['alpha0'], m['rgb_nonzero_at_a0'], m['full255'],
                 m['semi_transparent'], m['halo1_7'], m['final_bbox'], m['scale'], m['margins'],
                 m['size'], final_sha))

    report['_meta'] = dict(
        tool='scripts/finalize_v6_1_pilot_and_qa.py',
        generated_at=v5.now_str(),
        canvas=[v5.CANVAS_W, v5.CANVAS_H],
        color='RGBA 8-bit PNG (cv2 BGRA)',
        pipeline=[
            'v6.finalize_v6_core = v5.finalize_core + strict_residual_clean(alpha>8 component >=30px kept; no dilation)',
            'alpha=0 -> RGB=(0,0,0); recompute alpha/bbox/components; disk read-back checks',
        ],
        backup_policy='首次运行原字节备份到 raw_pre_alpha_v6_1/<id>_base_v6_1_raw.png；重跑从备份恢复，保证幂等，不覆写首次备份',
        alpha_report_keys='每个角色为指标字典，另含 _meta（含 sheets 验收图信息）',
    )
    write_json_atomic(REPORT, report)
    return report


# --------------------------------------------------------------------------- #
# 二、验收图一：四人身高阶梯深浅底合照（4096×3070）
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
        dict(id='01_shenyan', name='01 沈砚', tag='语文 · V5 成品 ｜ 高挑档 172cm ｜ 槽位 94%', tier='高挑档', frac=0.94,
             path=v5.v5_path('01_shenyan'), role='高挑档 · V5 成品'),
        dict(id='02_luwei', name='02 陆微', tag='数学 · V6.1 成品 ｜ 高挑档 166cm ｜ 槽位 94%', tier='高挑档', frac=0.94,
             path=v61_path('02_luwei'), role='高挑档 · V6.1 修正版'),
        dict(id='04_zhouheng', name='04 周衡 REF', tag='政治 · 画风基准 REF ｜ 中等档 161cm ｜ 槽位 85%', tier='中等档', frac=0.85,
             path=ZH_REF, role='中等档 · 画风基准 REF'),
        dict(id='06_suli', name='06 苏璃', tag='化学 · V6.1 成品 ｜ 中等档 151cm ｜ 槽位 85%', tier='中等档', frac=0.85,
             path=v61_path('06_suli'), role='中等档 · V6.1 修正版'),
    ]
    sheet = Image.new('RGB', (W, H), (22, 25, 34))
    d = ImageDraw.Draw(sheet)

    d.rectangle([0, 0, W - 1, TITLE_H - 1], fill=(13, 16, 24))
    d.rectangle([M, 31, M + 7, TITLE_H - 31], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 V6.1 先锋修正版 · 四人身高阶梯深浅底合照（高挑档 94% ／ 中等档 85%）',
           font=v5.font(44, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), 'ZHISTAR ｜ V6.1 PILOT ｜ 2730×4096 RGBA', font=v5.font(26, False),
           fill=(150, 164, 188), anchor='rm')

    d.rectangle([0, y_hdr, W - 1, y_dcap - 1], fill=(24, 28, 40))
    for i, it in enumerate(lineup):
        x0 = M + i * (CW + G)
        cx = x0 + CW // 2
        accent = GOLD if it['tier'] == '高挑档' else MID_BLUE
        d.rectangle([x0, y_hdr, x0 + CW - 1, y_hdr + 5], fill=accent)
        d.text((cx, y_hdr + 34), it['name'], font=v5.font(42, True), fill=(247, 248, 251), anchor='mm')
        d.text((cx, y_hdr + 77), it['tag'], font=v5.font(24, False), fill=accent, anchor='mm')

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

    columns = []
    for stage_y, stage_bg, stage_name in ((y_dstage, DARK, 'dark'), (y_lstage, LIGHT, 'light')):
        for i, it in enumerate(lineup):
            x0 = M + i * (CW + G)
            arr, info = v6.fit_height_slot(it['path'], CW, CH, stage_bg, it['frac'], pad_x=PAD_X, pad_y=PAD_Y)
            sheet.paste(Image.fromarray(arr, 'RGB'), (x0, stage_y))
            info.update(id=it['id'], name=it['name'], tier=it['tier'], frac=it['frac'], stage=stage_name,
                        x=x0, baseline_y=stage_y + BASELINE)
            if stage_name == 'dark':
                columns.append(info)
            else:
                a = next(c for c in columns if c['id'] == it['id'])
                assert (a['scaled_size'], a['top'], a['baseline'], a['bottom_aligned']) == (
                    info['scaled_size'], info['top'], info['baseline'], info['bottom_aligned'])

    for stage_y, stage_bg, stage_name in ((y_dstage, DARK, 'dark'), (y_lstage, LIGHT, 'light')):
        for i, it in enumerate(lineup):
            x0 = M + i * (CW + G)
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
            v6.draw_pill_left(d, x0 + 18, stage_y + 18, txt, v5.font(25, True), fg, pbg, pad_x=16, pad_y=7)
            d.line([(x0 + 14, stage_y + BASELINE), (x0 + CW - 14, stage_y + BASELINE)], fill=line_color, width=2)
            d.rectangle([x0, stage_y, x0 + CW - 1, stage_y + CH - 1],
                        outline=((36, 43, 60) if stage_name == 'dark' else (219, 212, 196)), width=1)

    px = sheet.load()
    for yy in (y_dstage, y_lstage):
        got = px[4, yy + 4]
        exp = DARK if yy == y_dstage else LIGHT
        if got != exp:
            raise RuntimeError('底色校验失败 y=%d got=%s expected=%s' % (yy, got, exp))

    d.rectangle([0, FOOT_Y, W - 1, H - 1], fill=(13, 16, 24))
    foot = ('排版说明：四列槽位同为 %d×%d px，有效高度 %d px；高挑档目标高 %d px（94%%），中等档目标高 %d px（85%%）；'
            '全员按 alpha>8 内容框等比缩放、横向居中、脚底对齐同一条基线（槽内 y=%d）。' % (CW, CH, USABLE_H, TALL_H, MID_H, BASELINE))
    d.text((M, FOOT_Y + FOOT_H // 2), foot, font=v5.font(25, False), fill=(172, 184, 204), anchor='lm')
    d.text((W - M, FOOT_Y + FOOT_H // 2), 'QA ｜ 深/浅底色像素已断言 ｜ ' + ts, font=v5.font(21, False),
           fill=(122, 134, 156), anchor='rm')

    meta = v6.save_sheet_atomic(sheet, out_path, W, H)
    info = dict(meta)
    info.update(
        title='知星 V6.1 先锋修正版 · 四人身高阶梯深浅底合照',
        layout=dict(slot=[CW, CH], pad_x=PAD_X, pad_y=PAD_Y, usable_h=USABLE_H, baseline=BASELINE,
                    tall_target_h=TALL_H, medium_target_h=MID_H, dark_bg=list(DARK), light_bg=list(LIGHT),
                    dark_stage_y=y_dstage, light_stage_y=y_lstage, title_h=TITLE_H, header_y=y_hdr,
                    footer_y=FOOT_Y, stamp=ts),
        columns=columns,
    )
    print('[sheet1] %s size=%dx%d bytes=%d sha=%s' % (meta['rel'], W, H, meta['bytes'], meta['sha256']))
    for c in columns:
        print('   %-11s %-7s target=%d scaled=%s top=%d bottom=%d baseline=%d actual=%.2f%% bottom_aligned=%s'
              % (c['id'], c['tier'], c['target_h'], c['scaled_size'], c['top'], c['bottom'], c['baseline'],
                 c['actual_frac'] * 100, c['bottom_aligned']))
    return info


# --------------------------------------------------------------------------- #
# 三、验收图二：V6 → V6.1 全身对比 + V6.1 成品局部放大（4096×2672）
# --------------------------------------------------------------------------- #
NOTES = {
    '02_luwei': [
        ('① 鞋履换代 · 现代厚底乐福',
         'V6 黑色尖头金扣带跟鞋 → V6.1 厚底乐福鞋：黑漆皮鞋面、金扣横带、蓝线沿条、厚齿轮纹橡胶大底，学院感更当代。'),
        ('② 胸牌升级 · 官方 Badge D',
         'V6 旧版胸牌 → 官方 Badge D 竖版证件卡：银灰证件夹、深蓝顶栏金色星轨、磨砂白卡面、ZHISTAR / ZS-02 与蓝色底条，位置端正。'),
        ('③ 主体继承 · 推镜抱书',
         '保留 V6 的冷淡推镜、金丝半框眼镜、蓝挑染短发、半披军装风深蓝外套、白衬衫蓝领带与黑丝，脸部未走样。'),
        ('④ 质感统一 · 细节验收',
         '深蓝主色、金线高光与硬边阴影延续 V6；新鞋轮廓与蓝线、官方胸牌的金属夹、星轨、编号清晰可辨，透明收边干净。'),
    ],
    '06_suli': [
        ('① 风格换代 · 现代学园小魔女',
         'V6 中世纪幻想风（紫黑泡袖、荷叶褶边与层叠伞裙）→ V6.1 运动夹克配紫色侧条、白衬衫紫金斜纹领带、紫格百褶短裙与织带，利落当代。'),
        ('② 器物换代 · 现代实验器材',
         '透明锥形瓶（Erlenmeyer）配黑橡胶塞、白色刻度与紫液，握持自然；腿环改装现代黑色模压战术绑带，三支紫液试管直立收紧。'),
        ('③ 胸牌升级 · 官方 Badge D',
         '胸前升级为官方 Badge D 竖版卡：银灰夹、深蓝顶栏金色星轨、磨砂白卡面、ZHISTAR / ZS-05 与淡紫底条，呼应角色紫调配色。'),
        ('④ 鞋履与神态 · 机能收束',
         '黑紫高帮机能鞋身、白色雕塑中底与厚底齿纹；一腿黑长袜一腿白中筒袜。小虎牙坏笑、紫晶瞳、银白高侧马尾与紫镜护目镜保留妙趣。'),
    ],
}

CROP_02_MAIN = [900, 40, 1950, 1350]
CROP_02_BADGE = [1560, 880, 1840, 1200]
CROP_02_SHOES = [780, 3520, 1700, 4065]
CROP_06_FACE = [1110, 200, 1830, 920]
CROP_06_FLASK = [1520, 1500, 2180, 2260]
CROP_06_BADGE = [1300, 980, 1550, 1310]
CROP_06_LEGRIG = [880, 2080, 1500, 2540]
CROP_06_SHOES = [640, 3240, 2060, 3930]


def check_fit(d, text, fnt, maxw, what):
    tw = float(d.textlength(text, font=fnt))
    if tw > maxw + 1.5:
        raise RuntimeError('%s 文字超宽 %.1f > %.1f: %s' % (what, tw, maxw, text))
    return tw


def official_badge_crop():
    """从官方 Badge D 双系统源图取左侧完整证件卡（自动检测非白像素 + 10px 留白）。"""
    im = Image.open(OFFICIAL_BADGE_SRC).convert('RGB')
    if im.size != (1024, 1024):
        raise RuntimeError('官方 Badge D 源图尺寸异常: %s' % (im.size,))
    arr = np.array(im)
    diff = np.max(np.abs(arr[:, :580, :].astype(np.int16) - 255), axis=2) > 12
    ys, xs = np.where(diff)
    if len(xs) == 0:
        raise RuntimeError('无法在官方 Badge D 源图中定位左侧证件卡')
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    margin = 10
    box = [max(0, bbox[0] - margin), max(0, bbox[1] - margin),
           min(im.width, bbox[2] + margin), min(im.height, bbox[3] + margin)]
    return im.crop(tuple(box)), dict(source=rel(OFFICIAL_BADGE_SRC), source_sha256=v5.sha256_file(OFFICIAL_BADGE_SRC),
                                    source_size=[1024, 1024], nonwhite_bbox=bbox, crop_box=box,
                                    cropped_size=[box[2] - box[0], box[3] - box[1]])


def draw_official_anchor(panel, d, x, y, h, label, caption, ink, src_crop):
    """在奶油底上放官方 Badge D 左侧原件缩略锚点（同一高度、不改字）。"""
    f_label = v5.font(25, True)
    f_cap = v5.font(20, False)
    w = int(round(h * src_crop.width / src_crop.height))
    check_fit(d, label, f_label, w, 'official-anchor-label')
    check_fit(d, caption, f_cap, w, 'official-anchor-caption')
    d.text((x, y), label, font=f_label, fill=ink, anchor='la')
    iy = y + 36
    im = src_crop.resize((w, h), Image.LANCZOS)
    panel.paste(im, (x, iy))
    d.rectangle([x - 1, iy - 1, x + w, iy + h], outline=(214, 205, 188), width=1)
    cy = iy + h + 8
    d.text((x, cy), caption, font=f_cap, fill=MUTED_INK, anchor='la')
    bottom = cy + int(20 * 1.45) + 16
    info = dict(label=label, caption=caption, role='official_badge_D_anchor', scaled_size=[int(w), int(h)],
                origin=[int(x), int(iy)], crop_box=OFFICIAL_META['crop_box'])
    return bottom, info


OFFICIAL_META = {}


def build_detail_panel(row, W, H, stamp):
    """V6.1 成品局部证据板（1640×1200，奶油底，直接裁切，不重绘）。"""
    accent, ink = row['accent'], row['accent_ink']
    path = v61_path(row['id'])
    panel = Image.new('RGB', (W, H), CARD)
    d = ImageDraw.Draw(panel)
    d.rectangle([0, 0, W - 1, 5], fill=accent)
    audit = dict(panel=[W, H], bg=list(CARD), zooms=[], anchors=[], stamp=stamp)

    if row['id'] == '02_luwei':
        # 左：上半身原位，含脸/推镜手势/领带/官方胸牌，给足上下文。
        rgb, a, meta = v6.crop_abs_final(path, CROP_02_MAIN)
        arr, nh = v6.render_to_width(rgb, a, 866, CARD)
        px, py = 18, (H - nh) // 2
        panel.paste(Image.fromarray(arr, 'RGB'), (px, py))
        d.rectangle([px - 1, py - 1, px + arr.shape[1], py + nh], outline=(214, 205, 188), width=1)
        audit['main'] = dict(label='02 上半身原位', crop_box=meta['box'], source_crop_size=meta['size'],
                             scaled_size=[int(arr.shape[1]), int(nh)], origin=[px, py])
        sx = px + arr.shape[1] + 24
        sw = W - 18 - sx
        d.line([(sx - 11, 34), (sx - 11, H - 34)], fill=(224, 216, 200), width=2)

        title = '细节放大 ｜ 官方 Badge D 与厚底乐福鞋'
        sub = 'V6.1 成品局部 · 未重绘 ｜ 合成底 #F6F4EE'
        check_fit(d, title, v5.font(29, True), sw, '02-detail-title')
        check_fit(d, sub, v5.font(20, False), sw, '02-detail-sub')
        d.text((sx, 22), title, font=v5.font(29, True), fill=ink, anchor='la')
        d.text((sx, 64), sub, font=v5.font(20, False), fill=MUTED_INK, anchor='la')
        d.line([(sx, 98), (sx + sw - 1, 98)], fill=PALE_RULE, width=2)

        # 官方 Badge D 胸牌：V6.1 实拍放大 + 官方源图左卡缩略锚点（同高并排）。
        actual_w = 340
        actual_h = int(round(actual_w * (CROP_02_BADGE[3] - CROP_02_BADGE[1]) / (CROP_02_BADGE[2] - CROP_02_BADGE[0])))
        src_crop, official_meta = official_badge_crop()
        anchor_w = int(round(actual_h * src_crop.width / src_crop.height))
        pair_w = actual_w + 24 + anchor_w
        ax = sx + (sw - pair_w) // 2
        ay = 114
        nxt_actual, actual_info = v6.add_zoom(
            panel, d, ax, ay, actual_w, path, CROP_02_BADGE,
            'V6.1 实拍胸牌', 'ZHISTAR / ZS-02 · 蓝底条', ink, label_sz=25, cap_sz=20)
        audit['zooms'].append(actual_info)
        anchor_x = ax + actual_w + 24
        nxt_anchor, anchor_info = draw_official_anchor(
            panel, d, anchor_x, ay, actual_h, '官方锚点', '官方源图左侧卡', ink, src_crop)
        audit['anchors'].append(anchor_info)
        assert actual_info['scaled_size'][1] == actual_h

        # 下：现代厚底乐福鞋整双放大。
        shoes_y = max(nxt_actual, nxt_anchor) + 22
        shoes_w = 700
        shoes_x = sx + (sw - shoes_w) // 2
        nxt_shoes, shoes_info = v6.add_zoom(
            panel, d, shoes_x, shoes_y, shoes_w, path, CROP_02_SHOES,
            '现代鞋履 ｜ 厚底漆皮乐福鞋', '黑漆皮 · 金扣横带 · 蓝线沿条 · 齿轮厚底', ink,
            label_sz=26, cap_sz=20)
        audit['zooms'].append(shoes_info)
        audit.update(side_x=sx, side_w=sw, pair=[ax, ay, pair_w, actual_h],
                     official=official_meta, bottom_y=nxt_shoes)
        if nxt_shoes > H - 6:
            raise RuntimeError('02 detail panel overflow bottom=%d H=%d' % (nxt_shoes, H))
        return panel, audit

    # 06 苏璃：上排脸部 / 锥形瓶 / 实拍胸牌+官方锚点；下排试管腿环 / 机能高帮鞋。
    src_crop, official_meta = official_badge_crop()
    head = '细节放大 ｜ 小虎牙 · 锥形瓶 · 官方 Badge D · 试管腿环 · 机能鞋履'
    tag = '06 苏璃 ｜ V6.1 成品局部'
    f_head, f_tag = v5.font(29, True), v5.font(21, False)
    w_head = float(d.textlength(head, font=f_head))
    w_tag = float(d.textlength(tag, font=f_tag))
    if w_head + w_tag + 90 > W:
        raise RuntimeError('06 detail header overlap: %.1f + %.1f' % (w_head, w_tag))
    d.text((20, 18), head, font=f_head, fill=ink, anchor='la')
    d.text((W - 20, 25), tag, font=f_tag, fill=(122, 112, 98), anchor='ra')
    d.line([(20, 66), (W - 21, 66)], fill=PALE_RULE, width=2)

    top_y = 80
    x_face, w_face = 83, 470
    x_flask, w_flask = 601, 400
    x_badge, w_badge = 1049, 300
    nxt_face, inf_face = v6.add_zoom(
        panel, d, x_face, top_y, w_face, path, CROP_06_FACE,
        '脸部 ｜ 紫晶瞳 · 小虎牙', '点颊坏笑 · 银白高侧马尾 · 紫镜护目镜', ink, label_sz=25, cap_sz=20)
    audit['zooms'].append(inf_face)
    nxt_flask, inf_flask = v6.add_zoom(
        panel, d, x_flask, top_y, w_flask, path, CROP_06_FLASK,
        '现代实验 ｜ 锥形瓶', '黑橡胶塞 · 白色刻度 · 紫色液体', ink, label_sz=25, cap_sz=20)
    audit['zooms'].append(inf_flask)
    nxt_badge, inf_badge = v6.add_zoom(
        panel, d, x_badge, top_y, w_badge, path, CROP_06_BADGE,
        'V6.1 实拍胸牌', 'ZHISTAR / ZS-05 · 淡紫底条', ink, label_sz=25, cap_sz=20)
    audit['zooms'].append(inf_badge)
    badge_h = inf_badge['scaled_size'][1]
    anchor_x = x_badge + w_badge + 20
    nxt_anchor, inf_anchor = draw_official_anchor(
        panel, d, anchor_x, top_y, badge_h, '官方锚点', '官方源图左侧卡', ink, src_crop)
    audit['anchors'].append(inf_anchor)

    lower_y = max(nxt_face, nxt_flask, nxt_badge, nxt_anchor) + 18
    x_leg, w_leg = 70, 560
    x_shoes, w_shoes = 662, 900
    nxt_leg, inf_leg = v6.add_zoom(
        panel, d, x_leg, lower_y, w_leg, path, CROP_06_LEGRIG,
        '试管腿环 ｜ 现代机能绑带', '三支直立紫液试管 · 织带与快拆扣', ink, label_sz=26, cap_sz=20)
    audit['zooms'].append(inf_leg)
    nxt_shoes, inf_shoes = v6.add_zoom(
        panel, d, x_shoes, lower_y, w_shoes, path, CROP_06_SHOES,
        '鞋履 ｜ 黑紫机能高帮鞋', '紫侧条 · 白色雕塑中底 · 防滑厚底 · 一腿黑长袜一腿白中筒袜', ink, label_sz=26, cap_sz=20)
    audit['zooms'].append(inf_shoes)
    bottom = max(nxt_leg, nxt_shoes)
    audit.update(official=official_meta, lower_y=lower_y, bottom_y=bottom,
                 top_columns=[x_face, x_flask, x_badge, anchor_x])
    if bottom > H - 6:
        raise RuntimeError('06 detail panel overflow bottom=%d H=%d' % (bottom, H))
    return panel, audit


_NO_LINE_START = set('、，。；：！？）》」』】…·')
_NO_LINE_END = set('（《「『【')


def wrap_cjk(d, text, fnt, maxw):
    """CJK 禁则换行：避免行首标点，也避免行尾悬挂左括号。"""
    lines, cur = [], []
    for ch in text:
        if ch == '\n':
            lines.append(''.join(cur))
            cur = []
            continue
        if not cur or d.textlength(''.join(cur) + ch, font=fnt) <= maxw:
            cur.append(ch)
            continue
        carry = []
        if ch in _NO_LINE_START and len(cur) > 1:
            carry.insert(0, cur.pop())
        while len(cur) > 1 and cur[-1] in _NO_LINE_END:
            carry.insert(0, cur.pop())
        lines.append(''.join(cur))
        cur = carry + [ch]
    if cur:
        lines.append(''.join(cur))
    for ln in lines:
        if ln and (ln[0] in _NO_LINE_START or ln[-1] in _NO_LINE_END):
            raise RuntimeError('标点禁则校验失败: %r' % ln)
        check_fit(d, ln, fnt, maxw, 'notes-body')
    return lines


def draw_notes(d, x, ry, row, w, h):
    accent = row['accent']
    d.text((x, ry + 18), 'V6.1 修正点', font=v5.font(38, True), fill=accent, anchor='la')
    tag = '%s %s ｜ V6 → V6.1' % (row['num'], row['subject'])
    check_fit(d, tag, v5.font(25, False), w - 300, 'notes-title-tag')
    d.text((x + w, ry + 28), tag, font=v5.font(25, False), fill=(158, 171, 196), anchor='ra')
    d.line([(x, ry + 76), (x + w - 1, ry + 76)], fill=(54, 62, 82), width=2)
    y = ry + 94
    f_head = v5.font(32, True)
    f_body = v5.font(26, False)
    head_h, line_h = 40, 38
    for title, body in NOTES[row['id']]:
        lines = wrap_cjk(d, body, f_body, w - 62)
        card_h = 14 + head_h + 6 + len(lines) * line_h + 12
        d.rounded_rectangle([x, y, x + w - 1, y + card_h], radius=14, fill=NOTE_BG,
                            outline=(42, 50, 68), width=1)
        d.rectangle([x + 2, y + 14, x + 6, y + card_h - 14], fill=accent)
        d.text((x + 24, y + 14), title, font=f_head, fill=accent, anchor='la')
        ty = y + 14 + head_h + 4
        for ln in lines:
            d.text((x + 24, ty), ln, font=f_body, fill=(221, 226, 236), anchor='la')
            ty += line_h
        y += card_h + 14
    if y > ry + h - 8:
        raise RuntimeError('notes overflow for %s: bottom=%d limit=%d' % (row['id'], y, ry + h - 8))
    if ry + h - 104 > y + 20:
        by = ry + h - 88
        d.line([(x, by - 14), (x + w - 1, by - 14)], fill=(54, 62, 82), width=2)
        v6.draw_pill_left(d, x + 24, by + 8, 'V6.1 修正确认', v5.font(24, True), (20, 22, 30), accent,
                          pad_x=16, pad_y=6)
        d.text((x + w - 24, by + 25), 'V6 上一版打样  →  V6.1 本轮修正版', font=v5.font(22, False),
               fill=(158, 171, 196), anchor='rm')
    return int(y)


def draw_left_label(d, x, ry, row, w, h):
    accent = row['accent']
    d.rounded_rectangle([x, ry, x + w - 1, ry + h - 1], radius=16, fill=LABEL_BG,
                        outline=(40, 48, 66), width=1)
    d.rectangle([x, ry + 22, x + 5, ry + h - 22], fill=accent)
    d.text((x + w // 2, ry + h - 42), row['num'], font=v5.font(210, True), fill=(27, 32, 49), anchor='ms')
    d.text((x + 24, ry + 28), '%s · %s' % (row['num'], row['subject']), font=v5.font(28, True), fill=accent, anchor='la')
    d.text((x + 24, ry + 70), row['name'], font=v5.font(74, True), fill=(247, 249, 252), anchor='la')
    d.text((x + 24, ry + 174), '%s · %dcm' % (row['tier'], row['cm']), font=v5.font(30, True),
           fill=(230, 235, 244), anchor='la')
    d.line([(x + 24, ry + 236), (x + w - 24, ry + 236)], fill=(48, 56, 74), width=2)
    check_fit(d, 'V6 → V6.1', v5.font(48, True), w - 48, 'label-version')
    d.text((x + 24, ry + 270), 'V6 → V6.1', font=v5.font(48, True), fill=accent, anchor='la')
    d.text((x + 24, ry + 342), '全身对比 ＋ 细节特写', font=v5.font(25, False), fill=(170, 182, 204), anchor='la')
    ly = ry + 420
    d.ellipse([x + 24, ly + 7, x + 38, ly + 21], fill=PREV_BLUE)
    d.text((x + 52, ly), 'V6  上一版打样', font=v5.font(25, False), fill=(194, 203, 220), anchor='la')
    ly += 44
    d.ellipse([x + 24, ly + 7, x + 38, ly + 21], fill=accent)
    d.text((x + 52, ly), 'V6.1 本轮修正版', font=v5.font(25, False), fill=(214, 221, 234), anchor='la')
    v6.draw_pill_left(d, x + 24, ry + h - 104, 'V6.1 修正版', v5.font(25, True), (20, 22, 30), accent,
                      pad_x=18, pad_y=8)


def build_compare_and_closeup(out_path=SHEET_COMPARE, stamp=None):
    global OFFICIAL_META
    W, M = 4096, 44
    TITLE_H, COLHDR_H, ROW_H, ROW_GAP, FOOT_H = 120, 56, 1200, 24, 72
    LABEL_W, GAP, FULL_W, DETAIL_W, NOTE_W = 300, 20, 540, 1640, 908
    x_label = M
    x_prev = x_label + LABEL_W + GAP
    x_cur = x_prev + FULL_W + GAP
    x_detail = x_cur + FULL_W + GAP
    x_note = x_detail + DETAIL_W + GAP
    assert x_note + NOTE_W == W - M
    assert (x_label, x_prev, x_cur, x_detail, x_note) == (44, 364, 924, 1484, 3144)
    y_colhdr = TITLE_H
    y_row0 = TITLE_H + COLHDR_H
    y_foot = y_row0 + 2 * ROW_H + ROW_GAP
    H = y_foot + FOOT_H
    assert y_row0 == 176 and y_foot == 2600 and H == 2672
    ts = stamp or v5.now_str()
    BASE_PAD = 32
    FULL_H = ROW_H - 2 * BASE_PAD
    assert FULL_H == 1136
    OFFICIAL_META = official_badge_crop()[1]

    sheet = Image.new('RGB', (W, H), GALLERY)
    d = ImageDraw.Draw(sheet)

    d.rectangle([0, 0, W - 1, TITLE_H - 1], fill=(11, 14, 22))
    d.rectangle([M, 30, M + 7, 90], fill=GOLD)
    title = '知星 V6.1 先锋修正版 · 02 陆微 / 06 苏璃　V6 → V6.1 全身 + 特写对照'
    check_fit(d, title, v5.font(46, True), W - 2 * M - 600, 'sheet2-title')
    d.text((M + 28, TITLE_H // 2), title, font=v5.font(46, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), 'ZHISTAR ｜ V6.1 PILOT ｜ CUTOUT & CLOSE-UP', font=v5.font(26, False),
           fill=(150, 164, 188), anchor='rm')

    d.rectangle([0, y_colhdr, W - 1, y_row0 - 1], fill=(22, 26, 38))
    yc = y_colhdr + COLHDR_H // 2
    d.text((x_label + 6, yc), '对照项目 ｜ V6 → V6.1', font=v5.font(26, True), fill=(150, 164, 188), anchor='lm')
    d.text((x_prev + FULL_W // 2, yc), 'V6 全身 ｜ 上一版打样', font=v5.font(31, True), fill=PREV_BLUE, anchor='mm')
    d.text((x_cur + FULL_W // 2, yc), 'V6.1 全身 ｜ 本轮修正版', font=v5.font(31, True), fill=GOLD, anchor='mm')
    d.text((x_detail + DETAIL_W // 2, yc), 'V6.1 特写 ｜ 鞋履 · 官方 Badge D · 关键细节（直接裁自成品）',
           font=v5.font(31, True), fill=GOLD, anchor='mm')
    d.text((x_note + NOTE_W // 2, yc), 'V6.1 修正点 ｜ 四大升级看点', font=v5.font(31, True), fill=GOLD, anchor='mm')

    rows = [
        dict(PILOT[0], accent=GOLD, accent_ink=(140, 91, 10)),
        dict(PILOT[1], accent=LILAC, accent_ink=(92, 56, 150)),
    ]
    audit_rows = []
    for idx, row in enumerate(rows):
        ry = y_row0 + idx * (ROW_H + ROW_GAP)
        draw_left_label(d, x_label, ry, row, LABEL_W, ROW_H)

        arr_prev, i_prev = v6.fit_height_slot(v6.v6_path(row['id']), FULL_W, ROW_H, CARD, 1.0,
                                              pad_x=10, pad_y=BASE_PAD)
        arr_cur, i_cur = v6.fit_height_slot(v61_path(row['id']), FULL_W, ROW_H, CARD, 1.0,
                                            pad_x=10, pad_y=BASE_PAD)
        for info in (i_prev, i_cur):
            if info['scaled_size'][1] != FULL_H or not info['bottom_aligned'] or info['baseline'] != ROW_H - BASE_PAD:
                raise RuntimeError('全身缩放异常 id=%s info=%s' % (row['id'], info))
            info['baseline_y'] = ry + info['baseline']
        sheet.paste(Image.fromarray(arr_prev, 'RGB'), (x_prev, ry))
        sheet.paste(Image.fromarray(arr_cur, 'RGB'), (x_cur, ry))
        d.rectangle([x_prev, ry, x_prev + FULL_W - 1, ry + ROW_H - 1], outline=(214, 206, 189), width=1)
        d.rectangle([x_cur, ry, x_cur + FULL_W - 1, ry + ROW_H - 1],
                    outline=row['accent_ink'] if row['id'] == '06_suli' else (194, 155, 93), width=2)
        for xf in (x_prev, x_cur):
            d.line([(xf + 16, ry + ROW_H - BASE_PAD), (xf + FULL_W - 16, ry + ROW_H - BASE_PAD)],
                   fill=(212, 204, 186), width=2)

        panel, j = build_detail_panel(row, DETAIL_W, ROW_H, ts)
        sheet.paste(panel, (x_detail, ry))
        d.rectangle([x_detail, ry, x_detail + DETAIL_W - 1, ry + ROW_H - 1], outline=(214, 206, 189), width=1)

        notes_bottom = draw_notes(d, x_note, ry, row, NOTE_W, ROW_H)
        audit_rows.append(dict(id=row['id'], name=row['name'], row_y=ry,
                               label=dict(x=x_label, y=ry, w=LABEL_W, h=ROW_H),
                               v6_full=i_prev, v61_full=i_cur, detail=j, notes_bottom_y=notes_bottom))
        print('[sheet2] row=%s ry=%d V6 scaled=%s top=%d base=%d | V6.1 scaled=%s top=%d base=%d | '
              'detail bottom=%d notes_bottom=%d'
              % (row['id'], ry, i_prev['scaled_size'], i_prev['top'], i_prev['baseline_y'],
                 i_cur['scaled_size'], i_cur['top'], i_cur['baseline_y'], j['bottom_y'], notes_bottom))

    d.rectangle([0, y_foot, W - 1, H - 1], fill=(11, 14, 22))
    foot = ('验收口径：V6 上一版 / V6.1 修正版全身同为 540×1200 px 卡片、目标高 %d px、脚底基线 y=%d 对齐；'
            'V6.1 特写取自最终透明成品局部并合成到 #F6F4EE 浅底，不重绘、不改字。' % (FULL_H, ROW_H - BASE_PAD))
    check_fit(d, foot, v5.font(25, False), W - 2 * M - 560, 'sheet2-footer')
    d.text((M, y_foot + FOOT_H // 2), foot, font=v5.font(25, False), fill=(172, 184, 204), anchor='lm')
    d.text((W - M, y_foot + FOOT_H // 2), 'ZHISTAR · V6.1 PILOT · ' + ts, font=v5.font(21, False),
           fill=(122, 134, 156), anchor='rm')

    meta = v6.save_sheet_atomic(sheet, out_path, W, H)
    info = dict(meta)
    info.update(
        title='知星 V6.1 先锋修正版 · 02 陆微 / 06 苏璃 V6→V6.1 全身 + 特写对照',
        layout=dict(title_h=TITLE_H, col_header_y=y_colhdr, row_y=[y_row0, y_row0 + ROW_H + ROW_GAP],
                    row_h=ROW_H, footer_y=y_foot,
                    x={'label': x_label, 'v6_full': x_prev, 'v61_full': x_cur, 'detail': x_detail, 'notes': x_note},
                    widths={'label': LABEL_W, 'full': FULL_W, 'detail': DETAIL_W, 'notes': NOTE_W},
                    full_target_h=FULL_H, full_baseline=ROW_H - BASE_PAD, stamp=ts),
        official_badge_anchor=OFFICIAL_META,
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
    print('[done] report=%s | total %.1fs' % (rel(REPORT), time.time() - t0))


if __name__ == '__main__':
    main()
