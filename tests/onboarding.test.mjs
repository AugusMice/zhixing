import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ONBOARDING_EXAM_PRESETS,
  ONBOARDING_MILESTONES,
  ONBOARDING_PACE_OPTIONS,
  ONBOARDING_PAGE_GUIDES,
  ONBOARDING_SHORTCUTS,
  ONBOARDING_VERSION,
  createInitialOnboarding,
  deriveCompletedMilestones,
  getOnboardingProgress,
  isExistingStudent,
  markMilestoneCompleted,
  markPageDismissed,
  normalizeOnboarding,
  resolveOnboardingPageKey,
  shouldAutoShowWelcome,
  shouldShowPageHint,
} from '../src/lib/onboarding.ts';
import { DEFAULT_SETTINGS, defaultData } from '../src/engine/store.ts';
import { normalizeSnapshot } from '../src/engine/sync.ts';

const ROOT = process.cwd();

test('onboarding auto-triggers for brand-new students and stays quiet for existing students', () => {
  const fresh = defaultData(1_700_000_000_000);
  assert.equal(isExistingStudent(fresh), false);
  assert.equal(shouldAutoShowWelcome(fresh), true);
  assert.equal(shouldShowPageHint(fresh, '/drill'), true);
  assert.equal(shouldShowPageHint(fresh, '/session'), true);
  assert.equal(shouldShowPageHint(fresh, '/'), false);
  assert.equal(shouldShowPageHint(fresh, '/paper/cq-2026-chem/take'), false);

  const veteran = {
    ...fresh,
    attempts: [
      {
        id: 'a1',
        qid: 'q1',
        ts: 1_700_000_000_000,
        correct: true,
        grade: 4,
        elapsedMs: 12_000,
        mode: 'daily',
        sessionId: 's1',
      },
    ],
  };
  assert.equal(isExistingStudent(veteran), true);
  assert.equal(shouldAutoShowWelcome(veteran), false);
  assert.equal(shouldShowPageHint(veteran, '/drill'), false);

  // Explicit reset re-enables onboarding even for an existing student
  const resetVeteran = {
    ...veteran,
    settings: {
      ...veteran.settings,
      onboarding: createInitialOnboarding(),
    },
  };
  assert.equal(shouldAutoShowWelcome(resetVeteran), true);
  assert.equal(shouldShowPageHint(resetVeteran, '/drill'), true);
});

test('contextual page hints stop showing once dismissed and light up associated milestones', () => {
  const base = defaultData(1_700_000_000_000);
  assert.equal(shouldShowPageHint(base, '/wrong'), true);

  const afterWrong = {
    ...base,
    settings: {
      ...base.settings,
      onboarding: markPageDismissed(base.settings.onboarding, 'wrong'),
    },
  };
  assert.equal(shouldShowPageHint(afterWrong, '/wrong'), false);
  assert.equal(shouldShowPageHint(afterWrong, '/star'), true);

  const done = deriveCompletedMilestones(afterWrong);
  assert.equal(done.has('wrongbook'), true);
  assert.equal(done.has('starmap'), false);

  // Idempotent second call
  const second = markPageDismissed(afterWrong.settings.onboarding, 'wrong');
  assert.deepEqual(second.dismissedPages, ['wrong']);
  assert.deepEqual(second.completedMilestones, ['wrongbook']);
});

test('persistent checklist automatically tracks real study progress across pages', () => {
  const fresh = defaultData(1_700_000_000_000);
  const p0 = getOnboardingProgress(fresh);
  assert.equal(p0.completed, 0);
  assert.equal(p0.total, ONBOARDING_MILESTONES.length);
  assert.equal(p0.allDone, false);

  // Real behaviors unlock milestones automatically
  const progressed = {
    ...fresh,
    attempts: [
      {
        id: 'a1',
        qid: 'q1',
        ts: 1_700_000_000_000,
        correct: true,
        grade: 4,
        elapsedMs: 8000,
        mode: 'drill',
        sessionId: 's1',
      },
    ],
    settings: {
      ...fresh.settings,
      examTargetDate: '2027-06-07',
      onboarding: {
        version: ONBOARDING_VERSION,
        welcomeDone: true,
        completedMilestones: ['wrongbook', 'starmap'],
        dismissedPages: ['texts'],
      },
    },
  };

  const pAll = getOnboardingProgress(progressed);
  assert.equal(pAll.completed, 5);
  assert.equal(pAll.remaining, 0);
  assert.equal(pAll.percent, 100);
  assert.equal(pAll.allDone, true);
  for (const m of ONBOARDING_MILESTONES) {
    assert.equal(pAll.completedSet.has(m.id), true, `milestone ${m.id} should be completed`);
  }
});

test('normalizeOnboarding filters invalid values and sync snapshot preserves onboarding state', () => {
  const normalized = normalizeOnboarding({
    version: 1,
    welcomeDone: true,
    completedMilestones: ['profile', 'profile', 'bogus'],
    dismissedPages: ['drill', 'unknown-page', 'drill'],
  });
  assert.deepEqual(normalized.completedMilestones, ['profile']);
  assert.deepEqual(normalized.dismissedPages, ['drill']);

  const afterMark = markMilestoneCompleted(normalized, 'practice');
  assert.deepEqual(afterMark.completedMilestones, ['profile', 'practice']);

  const snap = normalizeSnapshot(
    {
      schemaVersion: 1,
      appData: {
        ...defaultData(1_700_000_000_000),
        settings: {
          ...DEFAULT_SETTINGS,
          onboarding: afterMark,
        },
      },
    },
    DEFAULT_SETTINGS,
  );
  assert.deepEqual(snap.appData.settings.onboarding, afterMark);
});

test('route mapping and page guide definitions are complete and safe', () => {
  assert.equal(resolveOnboardingPageKey('/'), 'home');
  assert.equal(resolveOnboardingPageKey('/drill'), 'drill');
  assert.equal(resolveOnboardingPageKey('/session'), 'session');
  assert.equal(resolveOnboardingPageKey('/wrong'), 'wrong');
  assert.equal(resolveOnboardingPageKey('/star'), 'star');
  assert.equal(resolveOnboardingPageKey('/papers'), 'papers');
  assert.equal(resolveOnboardingPageKey('/texts'), 'texts');
  assert.equal(resolveOnboardingPageKey('/battle'), 'battle');
  assert.equal(resolveOnboardingPageKey('/advisor'), 'advisor');
  assert.equal(resolveOnboardingPageKey('/paper/cq-2026-chem/take'), null);
  assert.equal(resolveOnboardingPageKey('/settings'), null);

  assert.ok(ONBOARDING_EXAM_PRESETS.length >= 3);
  assert.ok(ONBOARDING_PACE_OPTIONS.length >= 3);
  assert.ok(ONBOARDING_SHORTCUTS.length >= 4);

  for (const m of ONBOARDING_MILESTONES) {
    const guide = ONBOARDING_PAGE_GUIDES[m.pageKey];
    assert.ok(guide, `milestone ${m.id} points to missing pageGuide ${m.pageKey}`);
    assert.equal(guide.route, m.route, `milestone ${m.id} route must match guide route`);
    assert.ok(guide.steps.length >= 1, `pageGuide ${m.pageKey} should have at least 1 step`);
  }
});

test('OnboardingGuide is wired cleanly into App, TopBar, main.tsx, and Settings', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  const topBarSrc = fs.readFileSync(path.join(ROOT, 'src/components/TopBar.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/views/Settings.tsx'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.tsx'), 'utf8');

  assert.match(appSrc, /import \{ OnboardingGuide \} from '\.\/components\/OnboardingGuide'/);
  assert.match(appSrc, /<OnboardingGuide path=\{path\} ready=\{loadingComplete\} \/>/);
  assert.match(topBarSrc, /dispatchOnboardingOpen\(\{ type: 'hub' \}\)/);
  assert.match(settingsSrc, /id:\s*'onboardingGuide'/);
  assert.match(settingsSrc, /data-setting-id="onboardingGuide"/);
  assert.match(mainSrc, /import '\.\/styles-onboarding\.css'/);
});
