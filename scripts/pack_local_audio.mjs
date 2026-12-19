#!/usr/bin/env node
/**
 * 知星 · 本地音效一键打包脚本（零外部依赖）
 *
 * 将本机收集的 mp3 / wav / ogg / m4a / webm / flac 短音频目录（如 CS2KillConfirmOverlay
 * 或自定义中外网梗文件夹）打包为知星 v2 `.zxpack.json`，直接拖入「设置 → 声学工坊」即可使用。
 *
 * 用法：
 *   node scripts/pack_local_audio.mjs --init-dirs <目标目录>
 *   node scripts/pack_local_audio.mjs --dir <本机音频目录> --pack tactile|meme_cn|meme_global|custom [--style valorant|cs2|battlefield|cod] [--out my-pack.zxpack.json]
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MAX_DATA_URL_LENGTH = 2_000_000;
export const MAX_CLIPS_PER_SLOT = 12;

export const VALID_PACKS = Object.freeze([
  'quiet',
  'tactical',
  'tactile',
  'meme_cn',
  'meme_global',
  'custom',
]);

export const VALID_TACTILE_STYLES = Object.freeze([
  'valorant',
  'cs2',
  'battlefield',
  'cod',
]);

export const BASE_SLOTS = Object.freeze([
  'next_question',
  'correct',
  'combo_3',
  'emergent_revenge',
  'error_lag',
  'ult_3cost',
  'cause_tagged',
  'session_complete',
  'entropy_alert',
]);

export const STREAK_SLOTS = Object.freeze([
  'streak_1',
  'streak_2',
  'streak_3',
  'streak_4',
  'streak_5',
  'headshot',
]);

export const ALL_SLOTS = Object.freeze([
  ...BASE_SLOTS,
  ...STREAK_SLOTS,
]);

export const SUPPORTED_EXT_MIME = Object.freeze({
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
  '.flac': 'audio/flac',
});

const SLOT_SET = new Set(ALL_SLOTS);
// Sort longest first so e.g. `streak_1` / `error_lag` / `next_question` match cleanly as prefixes.
const SLOTS_BY_LEN_DESC = Object.freeze([...ALL_SLOTS].sort((a, b) => b.length - a.length));

// Exact Chinese canonical folder aliases that also beat filename keyword guessing.
const CANONICAL_DIR_ALIASES = Object.freeze({
  切题: 'next_question',
  答对: 'correct',
  三连: 'combo_3',
  回炉: 'emergent_revenge',
  复仇: 'emergent_revenge',
  答错: 'error_lag',
  终推: 'ult_3cost',
  归因: 'cause_tagged',
  收尾: 'session_complete',
  熵增: 'entropy_alert',
  '1杀': 'streak_1',
  '2杀': 'streak_2',
  '3杀': 'streak_3',
  '4杀': 'streak_4',
  '5杀': 'streak_5',
  '5杀ace': 'streak_5',
  爆头: 'headshot',
  难题爆头: 'headshot',
});

const SLOT_HINTS_FOR_README = Object.freeze({
  next_question: '切题（0.1-0.6s）— 例：电子木鱼单敲、小猫哈气短版、Discord 切换提示、menu blip',
  correct: '答对（0.3-1.2s）— 例：奶龙大笑、曼波/哦耶曼波、哇袄、Aura +1000、Rizz、Yippee、金币叮',
  combo_3: '三连（0.8-2.2s）— 例：冰冰冰、哈基米南北绿豆、67 (Six-Seven)、Tung Tung Tung Sahur、Tralalero、MLG Airhorn',
  emergent_revenge: '回炉复仇（0.8-2.0s）— 例：牢大「孩子们我回来了」、Clutch/I\'m Back、JoJo 燃向铜管',
  error_lag: '答错（0.5-1.8s）— 例：圆头耄耋哈气、阿米诺斯、Man! What can I say、Vine Boom、Metal Pipe、Taco Bell Bong、Huh? Cat、Get Out!、Prowler、Bruh、Wet Reverb Fart、Sad Trombone、Windows XP Error、Emotional Damage',
  ult_3cost: '终推难题（0.8-2.5s）— 例：105°C 蒸馏水/Super Idol 爆音、大威天龙、黑神话重棍/识破叮、Phonk Bass Drop、铜锣哐',
  cause_tagged: '归因（0.2-0.9s）— 例：回答我! Look in my eyes!、我要验牌!、谁问你了、Goofy Ahh Run、Cartoon Boing、Bonk、Quack',
  session_complete: '收尾通关（1.5-3.5s）— 例：抽象唢呐开席、锣鼓凯旋、下课散会、8-bit Stage Clear、Mission Passed +Respect',
  entropy_alert: '熵增预警（0.6-2.0s）— 例：叮咚鸡大狗叫、红温蒸汽鸣笛、MGS Alert (!)、Windows XP Shutdown、FBI Open Up',
  streak_1: '1 杀（0.2-0.8s）— 例：kill1.wav / val_1.wav / first_blood.wav',
  streak_2: '2 杀（0.2-0.8s）— 例：kill2.wav / val_2.wav / double.wav',
  streak_3: '3 杀（0.3-1.0s）— 例：kill3.wav / val_3.wav / triple.wav',
  streak_4: '4 杀（0.4-1.2s）— 例：kill4.wav / val_4.wav / quadra.wav',
  streak_5: '5 杀 ACE（0.8-2.8s）— 例：kill5.wav / val_5.wav / ace.wav / pentakill.wav',
  headshot: '难题爆头（0.25-1.2s）— 例：headshot.wav / dink.wav / helmet.wav / bf1_headshot.wav',
});

/** Normalize a filename/folder token for reliable rule matching. */
function tokenize(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\s\-./\\]+/g, '_');
}

function matchExactSlotFolder(dirName) {
  const normalized = tokenize(dirName);
  if (!normalized) return null;
  if (SLOT_SET.has(normalized)) return normalized;
  const compact = normalized.replace(/_/g, '');
  if (Object.prototype.hasOwnProperty.call(CANONICAL_DIR_ALIASES, compact)) {
    return CANONICAL_DIR_ALIASES[compact];
  }
  return null;
}

function matchExactSlotPrefix(stem) {
  if (!stem) return null;
  if (SLOT_SET.has(stem)) return stem;
  for (const slot of SLOTS_BY_LEN_DESC) {
    if (stem.startsWith(`${slot}_`)) return slot;
  }
  return null;
}

const MATCH_RULES = [
  // 1) Exact FPS headshot & streak tiers first
  { slot: 'headshot', re: /(?:^|_)(?:headshot|head_shot|hs|dink|helmet|kill_headshot|hs_dink|kill_hs|crit_head)(?:_|$)|爆头|头盔/i },
  { slot: 'streak_5', re: /(?:^|_)(?:streak_?5|ace|5k|5_?kill|kill_?5|kill_?confirm_?5|penta|pentakill|val_?5)(?:_|$)|五杀/i },
  { slot: 'streak_4', re: /(?:^|_)(?:streak_?4|quadra|quad|4k|4_?kill|kill_?4|kill_?confirm_?4|val_?4)(?:_|$)|四杀/i },
  { slot: 'streak_3', re: /(?:^|_)(?:streak_?3|triple|3k|3_?kill|kill_?3|kill_?confirm_?3|val_?3)(?:_|$)|三杀/i },
  { slot: 'streak_2', re: /(?:^|_)(?:streak_?2|double|2k|2_?kill|kill_?2|kill_?confirm_?2|val_?2)(?:_|$)|二杀|双杀/i },
  { slot: 'streak_1', re: /(?:^|_)(?:streak_?1|first_?blood|first|1k|1_?kill|kill_?1|kill_?confirm_?1|val_?1)(?:_|$)|一杀|首杀/i },

  // 2) Standard 9 slots + 2025-2026 Chinese & Global meme keyword dictionaries
  {
    slot: 'emergent_revenge',
    re: /(?:^|_)(?:emergent_revenge|revenge|clutch|comeback|revive|redemption|haizimen|laoda)(?:_|$)|回炉|复仇|逆袭|孩子们|牢大/i,
  },
  {
    slot: 'entropy_alert',
    re: /(?:^|_)(?:entropy_?alert|entropy|alert|warn|warning|alarm|low_?time|countdown|beep|bsod|dingdong\w*|dagou\w*|mgs|shutdown|fbi|open_?up|hongwen|steam_?whistle)(?:_|$)|熵增|警报|倒计时|报错|叮咚鸡|大狗叫|红温|蒸汽/i,
  },
  {
    slot: 'error_lag',
    re: /(?:^|_)(?:error_?lag|error|wrong|fail|miss|death|defeat|bruh|sad_?trombone|trombone|sad|lag|haqi|maodie|vine_?boom|metal_?pipe|huh|get_?out|prowler|taco_?bell|tacobell|fart|emotional_?damage|what_?the_?hell|hell_?nah|boo_?womp|nuh_?uh|what_?can_?i_?say|aminos|xp_?error)(?:_|$)|答错|错误|宕机|哈气|耄耋|阿米诺斯/i,
  },
  {
    slot: 'ult_3cost',
    re: /(?:^|_)(?:ult_?3cost|ult|ultimate|105(?:c|deg|du)?|super_?idol|bass_?drop|phonk|sigma|gigachad|boss|mvp|crit|gong|ko|daweitianlong|heishenhua|boom)(?:_|$)|终推|大招|难题|铜锣|蒸馏水|大威天龙|重棍|识破/i,
  },
  {
    slot: 'combo_3',
    re: /(?:^|_)(?:combo_?3|combo|multi|airhorn|streak|bing_?bing(?:_?bing)?|hajimi|67|six_?seven|tung_?tung|sahur|tralalero|bombardiro|crocodilo|sheesh|let_?him_?cook|miku)(?:_|$)|三连|连击|冰冰冰|哈基米|初音未来/i,
  },
  {
    slot: 'cause_tagged',
    re: /(?:^|_)(?:cause_?tagged|cause|tag|stamp|select|mark|huidawo|look_?in_?my_?eyes|yanpai|goofy|boing|bonk|quack|slip_?whistle|shuiwen)(?:_|$)|归因|盖章|弹簧|回答我|验牌|谁问你了|这合理吗/i,
  },
  {
    slot: 'session_complete',
    re: /(?:^|_)(?:session_?complete|complete|victory|win|finish|clear|stage_?clear|mission_?passed|gg|fanfare|end|round_?win|suona|drum)(?:_|$)|收尾|完赛|通关|胜利|凯旋|唢呐|下课|散会/i,
  },
  {
    slot: 'next_question',
    re: /(?:^|_)(?:next_?question|next|open|draw|switch|flip|blip|tick|hover|ui_?click|discord_?ping|muyu)(?:_|$)|切题|切换|翻页|木鱼/i,
  },
  // Generic kill / hit / confirm / correct & playful positive memes last so specific rules win
  {
    slot: 'correct',
    re: /(?:^|_)(?:correct|killconfirm|kill_?confirm|hitmarker|hit_?marker|hit|kill|confirm|ding|coin|sparkle|nice|ez|ok|pass|right|chime|nailong\w*|manbo|aura|rizz|yippee|waao)(?:_|$)|答对|击杀|金币|命中|奶龙|曼波|哇袄/i,
  },
];

function matchText(text) {
  const normalized = tokenize(text);
  if (!normalized) return null;
  if (SLOT_SET.has(normalized)) return normalized;
  for (const rule of MATCH_RULES) {
    if (rule.re.test(normalized)) return rule.slot;
  }
  return null;
}

/**
 * Match a relative audio file path to one of the 15 ZHISTAR audio slots.
 *
 * Priority order (strictly ensures explicit slot folders/prefixes beat meme keyword guessing):
 * 1) Exact canonical slot folder name or Chinese slot folder label (e.g. `error_lag/`, `答错/`, `headshot/`)
 * 2) Exact canonical slot filename stem (e.g. `streak_3.wav`)
 * 3) Exact canonical slot filename prefix (e.g. `error_lag_奶龙大笑.mp3`, `correct_叮咚鸡.mp3`)
 * 4) Smart 2025-2026 meme & FPS fuzzy filename matching
 * 5) Fallback fuzzy parent folder matching
 *
 * @param {string} relPath
 * @returns {string | null}
 */
export function matchSlotFromPath(relPath) {
  const parts = String(relPath || '')
    .split(/[/\\]+/)
    .filter(Boolean);
  if (parts.length === 0) return null;

  const fileName = parts[parts.length - 1];
  const dirs = parts.slice(0, -1);

  // 1) Exact canonical folder name or Chinese slot alias (e.g. `headshot/67.wav`, `答错/奶龙大笑.mp3`).
  for (let i = dirs.length - 1; i >= 0; i -= 1) {
    const exactDir = matchExactSlotFolder(dirs[i]);
    if (exactDir) return exactDir;
  }

  // 2) Exact filename stem or exact slot prefix (e.g. `streak_3.wav`, `error_lag_奶龙大笑.mp3`).
  const stem = tokenize(basename(fileName, extname(fileName)));
  const exactFile = matchExactSlotPrefix(stem);
  if (exactFile) return exactFile;

  // 3) Smart fuzzy filename matching (so `kill1.wav` in `cs2_pack/` maps to `streak_1`).
  const byFile = matchText(fileName);
  if (byFile) return byFile;

  // 4) Fallback fuzzy parent folder matching.
  for (let i = dirs.length - 1; i >= 0; i -= 1) {
    const byDir = matchText(dirs[i]);
    if (byDir) return byDir;
  }
  return null;
}

/**
 * Initialize a ready-to-fill local audio directory scaffold containing
 * `tactile/` (15 slots), `meme_cn/` (9 base slots), `meme_global/` (9 base slots),
 * plus a `README.txt` quick-reference guide.
 */
export function initAudioPackDirs(targetDir) {
  if (!targetDir || !String(targetDir).trim()) {
    throw new Error('必须提供 --init-dirs <目标目录>');
  }
  const rootDir = resolve(String(targetDir));
  const partitions = {
    tactile: [...ALL_SLOTS],
    meme_cn: [...BASE_SLOTS],
    meme_global: [...BASE_SLOTS],
  };

  const createdDirs = [];
  mkdirSync(rootDir, { recursive: true });
  for (const [packName, slots] of Object.entries(partitions)) {
    const packDir = join(rootDir, packName);
    mkdirSync(packDir, { recursive: true });
    createdDirs.push(packDir);
    for (const slot of slots) {
      const slotDir = join(packDir, slot);
      mkdirSync(slotDir, { recursive: true });
      createdDirs.push(slotDir);
    }
  }

  const readmeLines = [
    '知星 · 本地真音频投放速查（2025-2026 新世代版）',
    '================================================',
    '',
    '零版权合规提示：请将真实音频仅存放在本机目录，勿提交 Git 或公网分发。',
    '支持格式：.mp3 / .wav / .ogg / .m4a / .webm / .flac',
    '单条限制：每槽最多 12 条，编码后 ≤ 2 MB（原始音频建议 ≤ 1.5 MB，时长 0.3–2.5 s）。',
    '',
    '文件夹投放规则：',
    '  - 精确槽位目录名优先级最高！放进 `error_lag/` 的任何音频都会归入「答错」槽。',
    '  - 也可使用槽位前缀命名，如 `error_lag_奶龙大笑.mp3` 或直接丢根目录按热梗名自动识别。',
    '',
    '各分区槽位说明：',
    ...BASE_SLOTS.map((slot) => `  - ${slot.padEnd(18)} ${SLOT_HINTS_FOR_README[slot]}`),
    '',
    '仅 tactile/（FPS 手感组）额外包含连杀与爆头槽位：',
    ...STREAK_SLOTS.map((slot) => `  - ${slot.padEnd(18)} ${SLOT_HINTS_FOR_README[slot]}`),
    '',
    '收集完毕后，一键打包为 .zxpack.json（在知星项目根目录执行）：',
    `  node scripts/pack_local_audio.mjs --dir "${join(rootDir, 'meme_cn')}" --pack meme_cn --out meme-cn.zxpack.json`,
    `  node scripts/pack_local_audio.mjs --dir "${join(rootDir, 'meme_global')}" --pack meme_global --out meme-global.zxpack.json`,
    `  node scripts/pack_local_audio.mjs --dir "${join(rootDir, 'tactile')}" --pack tactile --style cs2 --out cs2-dink.zxpack.json`,
    '',
    '然后打开知星 → 设置 → 星伴与声学 → 导入 .zxpack.json 即可！',
    '完整搜集词与 FFmpeg 裁音命令请查阅仓库 docs/audio-packs-guide.md。',
    '',
  ];

  const readmePath = join(rootDir, 'README.txt');
  writeFileSync(readmePath, readmeLines.join('\n'), 'utf8');

  return { rootDir, createdDirs, readmePath, partitions };
}

function walkAudioFiles(rootDir, currentDir = rootDir, acc = []) {
  const entries = readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkAudioFiles(rootDir, full, acc);
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (Object.prototype.hasOwnProperty.call(SUPPORTED_EXT_MIME, ext)) {
        acc.push(full);
      }
    }
  }
  return acc;
}

/**
 * Scan a directory of local audio files and build a v2 `.zxpack.json` object.
 */
export function packLocalAudioDirectory({ dir, pack = 'custom', tactileStyle } = {}) {
  if (!dir) throw new Error('必须提供 --dir <本机音频目录>');
  const resolvedDir = resolve(dir);
  const stat = statSync(resolvedDir);
  if (!stat.isDirectory()) throw new Error(`路径不是目录：${resolvedDir}`);
  if (!VALID_PACKS.includes(pack)) {
    throw new Error(`不支持的分区：${pack}（可选：${VALID_PACKS.join(' | ')}）`);
  }
  if (tactileStyle !== undefined && !VALID_TACTILE_STYLES.includes(tactileStyle)) {
    throw new Error(`不支持的手感风格：${tactileStyle}（可选：${VALID_TACTILE_STYLES.join(' | ')}）`);
  }

  const files = walkAudioFiles(resolvedDir);
  const slots = {};
  const skipped = [];
  const unmatched = [];
  let packedCount = 0;

  for (const filePath of files) {
    const rel = relative(resolvedDir, filePath).replace(/\\/g, '/');
    const slot = matchSlotFromPath(rel);
    if (!slot) {
      unmatched.push(rel);
      continue;
    }

    const ext = extname(filePath).toLowerCase();
    const mime = SUPPORTED_EXT_MIME[ext];
    const buf = readFileSync(filePath);
    const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      skipped.push({ file: rel, reason: `体积过大（${(buf.length / 1024).toFixed(0)} KB，编码后超过 2 MB）` });
      continue;
    }

    if (!slots[slot]) slots[slot] = [];
    if (slots[slot].length >= MAX_CLIPS_PER_SLOT) {
      skipped.push({ file: rel, reason: `槽位 ${slot} 已达上限 ${MAX_CLIPS_PER_SLOT} 条` });
      continue;
    }

    packedCount += 1;
    slots[slot].push({
      id: `${slot}_${packedCount}`,
      name: basename(filePath),
      dataUrl,
      sizeBytes: buf.length,
      addedAt: Date.now(),
    });
  }

  const payload = {
    format: 'zhixing-audio-pack',
    version: 2,
    pack,
    ...(pack === 'tactile' && tactileStyle ? { tactileStyle } : {}),
    slots,
  };

  return { payload, packedCount, skipped, unmatched, totalFiles: files.length };
}

function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--init-dirs') {
      out.initDirsFlag = true;
      out.initDirs = argv[++i];
    } else if (arg === '--dir' || arg === '-d') out.dir = argv[++i];
    else if (arg === '--pack' || arg === '-p') out.pack = argv[++i];
    else if (arg === '--style' || arg === '-s') out.tactileStyle = argv[++i];
    else if (arg === '--out' || arg === '-o') out.out = argv[++i];
    else if (arg === '--help' || arg === '-h') out.help = true;
  }
  return out;
}

function printHelp() {
  console.log(`知星本地音效一键打包工具 (v2 .zxpack.json · 2025-2026 热梗识别版)

用法:
  node scripts/pack_local_audio.mjs --init-dirs <目标目录>
  node scripts/pack_local_audio.mjs --dir <目录> --pack <分区> [--style <手感风格>] [--out <输出文件>]

参数:
  --init-dirs  一键创建 tactile / meme_cn / meme_global 全套槽位空目录与 README.txt
  --dir,   -d  包含 mp3/wav/ogg/m4a/webm/flac 的本机目录
  --pack,  -p  目标分区: tactile | meme_cn | meme_global | custom（默认 custom）
  --style, -s  仅 tactile 可选: valorant | cs2 | battlefield | cod
  --out,   -o  输出路径（默认 <pack>.zxpack.json）
  --help,  -h  显示帮助

示例:
  node scripts/pack_local_audio.mjs --init-dirs ./my-audio-packs
  node scripts/pack_local_audio.mjs --dir ./my-audio-packs/meme_cn --pack meme_cn --out meme-cn.zxpack.json
  node scripts/pack_local_audio.mjs --dir ./my-audio-packs/meme_global --pack meme_global --out meme-global.zxpack.json
  node scripts/pack_local_audio.mjs --dir "D:/Audio/CS2KillConfirmOverlay" --pack tactile --style cs2 --out cs2-dink.zxpack.json
`);
}

function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }
  if (args.initDirsFlag) {
    if (!args.initDirs || args.initDirs.startsWith('-')) {
      printHelp();
      throw new Error('必须提供 --init-dirs <目标目录>');
    }
    const { rootDir, readmePath, partitions } = initAudioPackDirs(args.initDirs);
    console.log(`\n✓ 已创建知星本地音效槽位脚手架：${rootDir}`);
    for (const [packName, slots] of Object.entries(partitions)) {
      console.log(`  - ${packName}/  (${slots.length} 个槽位目录)`);
    }
    console.log(`  - 投放速查：${readmePath}`);
    console.log('\n下一步：把搜集到的 mp3/wav 丢进对应槽位目录，然后执行：');
    console.log(`  node scripts/pack_local_audio.mjs --dir "${join(args.initDirs, 'meme_cn')}" --pack meme_cn --out meme-cn.zxpack.json`);
    console.log(`  node scripts/pack_local_audio.mjs --dir "${join(args.initDirs, 'meme_global')}" --pack meme_global --out meme-global.zxpack.json`);
    console.log(`  node scripts/pack_local_audio.mjs --dir "${join(args.initDirs, 'tactile')}" --pack tactile --style cs2 --out cs2-dink.zxpack.json\n`);
    return;
  }
  if (!args.dir) {
    printHelp();
    process.exit(1);
  }
  const pack = args.pack || 'custom';
  const outPath = resolve(args.out || `${pack}.zxpack.json`);
  const { payload, packedCount, skipped, unmatched, totalFiles } = packLocalAudioDirectory({
    dir: args.dir,
    pack,
    tactileStyle: args.tactileStyle,
  });

  writeFileSync(outPath, JSON.stringify(payload), 'utf8');

  console.log(`\n✓ 已生成知星 v2 音效包：${outPath}`);
  console.log(`  分区: ${pack}${payload.tactileStyle ? ` (${payload.tactileStyle})` : ''} · 扫描音频 ${totalFiles} 条 · 成功打包 ${packedCount} 条\n`);

  const slotEntries = Object.entries(payload.slots);
  if (slotEntries.length > 0) {
    console.log('槽位分布:');
    for (const [slot, items] of slotEntries) {
      console.log(`  - ${slot.padEnd(18)} ${items.length} 条  (${items.map((x) => x.name).join(', ')})`);
    }
  } else {
    console.log('⚠ 没有匹配到任何已知槽位。请参考 docs/audio-packs-guide.md 命名子目录或文件。');
  }

  if (unmatched.length > 0) {
    console.log(`\n未匹配（已跳过 ${unmatched.length} 条）:`);
    for (const f of unmatched) console.log(`  ? ${f}`);
  }
  if (skipped.length > 0) {
    console.log(`\n超限或异常（已跳过 ${skipped.length} 条）:`);
    for (const item of skipped) console.log(`  ! ${item.file} — ${item.reason}`);
  }
  console.log('\n导入方式：打开知星「设置 → 星伴与声学 → 导入 .zxpack.json」，选中上述文件即可。\n');
}

const isEntry = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  try {
    main();
  } catch (err) {
    console.error(`打包失败：${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
