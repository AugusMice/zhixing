import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const battle = read('src/game/Battle.tsx');
const expedition = read('src/game/expedition/ExpeditionView.tsx');

test('/battle 默认进入远星勘探，经典舰炮对决保留为可切换旧版', () => {
  // 路由入口默认模式
  assert.match(battle, /useState<BattleMode>\('expedition'\)/);
  // 默认渲染远星勘探并接入切回经典的开关
  assert.match(battle, /<ExpeditionView\s+onSwitchLegacy=/);
  // 经典模式仍完整保留，并可切回勘探
  assert.match(battle, /function ClassicBattleView\(/);
  assert.match(battle, /<ClassicBattleView\s+onSwitchExpedition=/);
});

test('经典模式三处（整备 / 战斗 HUD / 结算）都能切回远星勘探', () => {
  const switches = battle.match(/onClick=\{onSwitchExpedition\}/g) ?? [];
  assert.ok(
    switches.length >= 3,
    `经典模式应提供 >=3 个切回远星勘探的入口，实际 ${switches.length}`,
  );
});

test('远星勘探内部两处提供切回经典演练的入口', () => {
  const switches = expedition.match(/onClick=\{onSwitchLegacy\}/g) ?? [];
  assert.ok(
    switches.length >= 2,
    `整备舱与航次 HUD 都应能切回经典演练，实际 ${switches.length}`,
  );
});

test('勘探答题通过 applyAnswer 真实回流学习主库', () => {
  assert.match(expedition, /applyAnswer\(/);
  assert.match(expedition, /mode:\s*'expedition'/);
  assert.match(expedition, /sessionId:\s*activeRun\.runId/);
});

test('勘探内答题 / 抽卡 / 突破前沿 / 大招均触发声学反馈', () => {
  assert.match(expedition, /import \{ playAudioCue, type AudioCue \}/);
  assert.match(expedition, /playExpeditionEvent\('question_open'\)/);
  assert.match(expedition, /playExpeditionEvent\('card_play'\)/);
  assert.match(expedition, /playExpeditionEvent\('card_draw'\)/);
  assert.match(expedition, /playExpeditionEvent\('cause_tagged'\)/);
  assert.match(expedition, /cuesForResolution\(/);
});
