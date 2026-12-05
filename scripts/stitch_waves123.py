from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path('public/assets/_galleries')
OUT.mkdir(parents=True, exist_ok=True)

def get_font(size):
    for p in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def make_grid(title, items, cell_w, cell_h, cols, out_name):
    if not items:
        return
    rows = (len(items) + cols - 1) // cols
    pad = 14
    header_h = 52
    label_h = 30
    W = cols * cell_w + (cols + 1) * pad
    H = header_h + rows * (cell_h + label_h) + (rows + 1) * pad
    canvas = Image.new('RGB', (W, H), (242, 244, 248))
    draw = ImageDraw.Draw(canvas)
    f_title = get_font(24)
    f_lbl = get_font(16)
    draw.text((pad, 13), title, fill=(24, 30, 44), font=f_title)
    for idx, (label, path) in enumerate(items):
        r, c = divmod(idx, cols)
        x = pad + c * (cell_w + pad)
        y = header_h + pad + r * (cell_h + label_h + pad)
        draw.rectangle([x, y, x + cell_w, y + cell_h + label_h], fill=(255, 255, 255), outline=(210, 216, 226))
        p = Path(path)
        if p.exists():
            im = Image.open(p).convert('RGB')
            im.thumbnail((cell_w - 6, cell_h - 6), Image.Resampling.LANCZOS)
            canvas.paste(im, (x + (cell_w - im.width) // 2, y + (cell_h - im.height) // 2))
        else:
            draw.text((x + 16, y + cell_h // 2), 'MISSING', fill=(180, 60, 60), font=f_lbl)
        draw.text((x + 8, y + cell_h + 5), label, fill=(35, 42, 58), font=f_lbl)
    out_path = OUT / out_name
    canvas.save(out_path, quality=90)
    print('Saved', out_path)

# 1. Scenes gallery
scene_dir = Path('public/assets/scenes')
scene_order = [
    ('观测大厅·空夜', 'obs_hall_night.png'),
    ('观测大厅·晨曦', 'obs_hall_dawn.png'),
    ('常务书桌·空夜', 'study_desk_night.png'),
    ('常务书桌·晨曦', 'study_desk_dawn.png'),
    ('第一幕·尘带', 'act1_dust_belt.png'),
    ('第二幕·深空', 'act2_deep_space.png'),
    ('第三幕·视界', 'act3_horizon.png'),
    ('泊驿港休整舱', 'node_port.png'),
    ('科考站实验室', 'node_station.png'),
    ('星际遗迹事件', 'node_event_ruin.png'),
    ('空间站全景外景', 'station_exterior_space.png'),
    ('联合观测舰桥', 'joint_obs_bridge.png'),
    ('星图底图·空夜', 'starmap_backdrop_night.png'),
    ('星图底图·晨曦', 'starmap_backdrop_dawn.png'),
    ('7人主视觉大合影', 'key_visual_zhistar_main.png'),
]
make_grid('场景背景与主视觉大合集 (15张)', [(l, scene_dir / f) for l, f in scene_order], 420, 280, 4, '01_scenes_and_kv.jpg')

# 2. Enemies gallery
enemy_dir = Path('public/assets/enemies')
enemy_order = [
    ('兽群·星尘游蛾', 'swarm_scout_moth.png'),
    ('兽群·岩壳甲虫', 'swarm_crystal_crab.png'),
    ('兽群·虚空水母', 'swarm_void_jelly.png'),
    ('兽群·迁徙孢囊', 'swarm_spore_pod.png'),
    ('兽群·光翼蝠鲼', 'swarm_razor_ray.png'),
    ('兽群·熵蚀环节虫', 'swarm_leech_worm.png'),
    ('精英·母巢巡游鲸', 'elite_hive_carrier.png'),
    ('精英·棱镜螳螂', 'elite_prism_mantis.png'),
    ('精英·重甲星龟', 'elite_iron_leviathan.png'),
    ('Boss1·尘带浑仪', 'boss_act1_astrolabe.png'),
    ('Boss2·深空碑阵', 'boss_act2_monolith.png'),
    ('Boss3·视界观测者', 'boss_act3_singularity.png'),
]
make_grid('远星勘探敌方图鉴：兽群(6) / 精英(3) / 神性构造体Boss(3)', [(l, enemy_dir / f) for l, f in enemy_order], 360, 360, 4, '02_enemies_all12.jpg')

# 3. Memorial Lobby Room CGs + LuWei Ult fix
chars = [
    ('01_shenyan', '01 沈砚'),
    ('02_luwei', '02 陆微'),
    ('03_jianglan', '03 江岚'),
    ('04_zhouheng', '04 周衡'),
    ('05_qinxian', '05 秦弦'),
    ('06_suli', '06 苏璃'),
    ('07_linyu', '07 林语'),
]
cg_items = [(f'{lbl} 个人舱室CG', Path('public/assets/characters/final') / cid / 'cg_room.png') for cid, lbl in chars]
cg_items.append(('02 陆微 Cut-in 精修版', Path('public/assets/characters/final/02_luwei/pose_ult.png')))
make_grid('全员个人舱室 Memorial Lobby CG (7张) + 陆微 Cut-in 精修', cg_items, 460, 306, 4, '03_room_cgs_and_fix.jpg')

# 4. Wave 2 poses + cheer + icons
icon_dir = Path('public/assets/icons_sheets')
icon_items = [
    ('造物遗物 3x3 (9枚)', icon_dir / 'icons_relics_3x3.png'),
    ('应急协议 3x3 (9枚)', icon_dir / 'icons_protocols_3x3.png'),
    ('九科徽章 3x3 (9枚)', icon_dir / 'icons_subjects_emblems_3x3.png'),
    ('星图节点 3x3 (9枚)', icon_dir / 'icons_map_nodes_3x3.png'),
]
make_grid('精密轻科幻图标合集图 (4张 = 36枚独立图标)', icon_items, 460, 460, 2, '04_icon_sheets.jpg')
