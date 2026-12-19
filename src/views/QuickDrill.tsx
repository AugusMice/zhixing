import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { KnowledgeProgressTree } from '../components/KnowledgeProgressTree';
import { SCORE_BAND_META, masteryToScore, scoreBand } from '../engine/mastery';
import {
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_ORDER,
  computePoolFacets,
  filterPoolItems,
  sampleDrillQueue,
  type PoolItem,
} from '../engine/questionPool';
import { collectDescendantKpIds, type TaxonomyNode } from '../engine/taxonomy';
import { navigate } from '../lib/router';
import { composePaperByTags } from '../papers/composer';
import { registerCustomPaper } from '../papers/index';
import { useApp } from '../state/AppState';
import type { DrillFilterMeta, QuestionSourceFilter, QuestionType } from '../types';
import '../styles-drill.css';

type WorkbenchTab = 'drill' | 'progress';

const CHONGQING_CORE_IDS = ['physics', 'chemistry', 'politics', 'math'] as const;
const CHONGQING_CORE_SET = new Set<string>(CHONGQING_CORE_IDS);
const OBJECTIVE_TYPES: readonly QuestionType[] = ['single', 'multiple', 'judge', 'fill'];
const QUICK_COUNTS = [5, 10, 15, 20, 30] as const;

const SOURCE_OPTIONS: Array<{ key: QuestionSourceFilter; label: string; hint: string }> = [
  { key: 'all', label: '全部题源', hint: '真题 + 题库混合' },
  { key: 'paper', label: '仅真题', hint: '近两年重庆优先' },
  { key: 'bank', label: '仅题库', hint: '基础夯实精练' },
];

const TYPE_COLOR: Record<QuestionType, string> = {
  single: '#6baeff',
  multiple: '#d8b884',
  judge: '#4fd6a4',
  fill: '#ffc46b',
  short: '#ff7d8c',
};

function splitParam(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function estimateMinutes(items: readonly PoolItem[]): number {
  if (items.length === 0) return 0;
  let total = 0;
  for (const item of items) {
    if (item.type === 'short') total += 4;
    else if (item.type === 'fill') total += 1.5;
    else if (item.type === 'multiple') total += 1.2;
    else total += 0.8;
  }
  return Math.max(1, Math.round(total));
}

function mapToComposerTypes(types: readonly QuestionType[]): string[] {
  const out: string[] = [];
  for (const t of types) {
    if (t === 'single') out.push('single');
    else if (t === 'multiple') out.push('multi');
    else if (t === 'fill') out.push('fill');
  }
  return out;
}

export function QuickDrill({ query }: { query?: URLSearchParams }) {
  const {
    content,
    questionPool,
    taxonomyIndex,
    taxonomyTrees,
    kpStats,
    startDrillQueue,
    toast,
  } = useApp();

  const activeSubjects = useMemo(() => {
    const withKps = content.subjects.filter(
      (s) => (content.kpsBySubject.get(s.id)?.length ?? 0) > 0,
    );
    const core = withKps.filter((s) => CHONGQING_CORE_SET.has(s.id));
    core.sort(
      (a, b) =>
        CHONGQING_CORE_IDS.indexOf(a.id as (typeof CHONGQING_CORE_IDS)[number]) -
        CHONGQING_CORE_IDS.indexOf(b.id as (typeof CHONGQING_CORE_IDS)[number]),
    );
    const rest = withKps.filter((s) => !CHONGQING_CORE_SET.has(s.id));
    return [...core, ...rest];
  }, [content.subjects, content.kpsBySubject]);

  const activeSubjectIds = useMemo(() => activeSubjects.map((s) => s.id), [activeSubjects]);
  const coreAvailableIds = useMemo(
    () => CHONGQING_CORE_IDS.filter((id) => activeSubjectIds.includes(id)),
    [activeSubjectIds],
  );

  // 根据 URL 查询参数解析初始状态（App.tsx 已按 `${path}?${query}` 作为 key 重挂）
  const initialConfig = useMemo(() => {
    const tabParam: WorkbenchTab = query?.get('tab') === 'progress' ? 'progress' : 'drill';
    const rawSubjects = splitParam(query?.get('subject') ?? null).filter((id) =>
      activeSubjectIds.includes(id),
    );
    const rawKps = splitParam(query?.get('kp') ?? null).filter((id) => content.kpsById.has(id));
    const rawBooks = splitParam(query?.get('book') ?? null);
    const rawUnits = splitParam(query?.get('unit') ?? null);
    const rawTopics = splitParam(query?.get('topic') ?? null);

    const taxKpMatches = new Set<string>(rawKps);
    const matchTax = (labels: string[], indexMap: Map<string, Set<string>>) => {
      for (const label of labels) {
        const set = indexMap.get(label);
        if (!set) continue;
        for (const kpId of set) {
          if (rawSubjects.length === 0) {
            taxKpMatches.add(kpId);
          } else {
            const kp = content.kpsById.get(kpId);
            if (kp && rawSubjects.includes(kp.subjectId)) taxKpMatches.add(kpId);
          }
        }
      }
    };
    matchTax(rawBooks, taxonomyIndex.kpIdsByBook);
    matchTax(rawUnits, taxonomyIndex.kpIdsByUnit);
    matchTax(rawTopics, taxonomyIndex.kpIdsByTopic);

    const inferredSubjects = new Set<string>(rawSubjects);
    if (inferredSubjects.size === 0 && taxKpMatches.size > 0) {
      for (const kpId of taxKpMatches) {
        const kp = content.kpsById.get(kpId);
        if (kp && activeSubjectIds.includes(kp.subjectId)) inferredSubjects.add(kp.subjectId);
      }
    }

    const initialSubjects =
      inferredSubjects.size > 0
        ? Array.from(inferredSubjects)
        : coreAvailableIds.length > 0
          ? [...coreAvailableIds]
          : [...activeSubjectIds];

    const progressSubjects =
      rawSubjects.length > 0
        ? rawSubjects
        : inferredSubjects.size > 0
          ? Array.from(inferredSubjects)
          : [];

    return {
      tab: tabParam,
      selectedSubjectIds: initialSubjects,
      selectedKpIds: taxKpMatches,
      progressSubjectIds: progressSubjects,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [tab, setTab] = useState<WorkbenchTab>(initialConfig.tab);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>(
    initialConfig.selectedSubjectIds,
  );
  const [source, setSource] = useState<QuestionSourceFilter>('all');
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([...QUESTION_TYPE_ORDER]);
  const [selectedKpIds, setSelectedKpIds] = useState<Set<string>>(
    () => new Set(initialConfig.selectedKpIds),
  );
  const [count, setCount] = useState<number>(10);
  const [weakFirst, setWeakFirst] = useState<boolean>(true);
  const [preferRecentCq, setPreferRecentCq] = useState<boolean>(true);
  const [excludeMastered, setExcludeMastered] = useState<boolean>(false);
  const [onlyAutoGradable, setOnlyAutoGradable] = useState<boolean>(false);
  const [seedSeq, setSeedSeq] = useState<number>(1);
  const [progressSubjectIds, setProgressSubjectIds] = useState<string[]>(
    initialConfig.progressSubjectIds,
  );

  // 可用题数（排除 skeleton 骨架卷）
  const playableBySubject = useMemo(() => {
    const out: Record<string, { total: number; paper: number; bank: number }> = {};
    for (const s of activeSubjects) {
      const stat = questionPool.statsBySubject[s.id];
      if (!stat) {
        out[s.id] = { total: 0, paper: 0, bank: 0 };
      } else {
        const paper = Math.max(0, stat.paper - stat.skeleton);
        const bank = stat.bank;
        out[s.id] = { total: paper + bank, paper, bank };
      }
    }
    return out;
  }, [activeSubjects, questionPool]);

  const effectiveSubjectIds = useMemo(
    () => (selectedSubjectIds.length > 0 ? selectedSubjectIds : activeSubjectIds),
    [selectedSubjectIds, activeSubjectIds],
  );

  const kpIdsArray = useMemo(() => Array.from(selectedKpIds), [selectedKpIds]);

  // 当前用于 Step 3 的目录树（跟随 Step 1 所选科目）
  const drillTrees = useMemo(() => {
    const set = new Set(effectiveSubjectIds);
    return taxonomyTrees.filter((tree) => set.has(tree.subjectId));
  }, [taxonomyTrees, effectiveSubjectIds]);

  // 基础筛选（供各分面实时计数）
  const commonFilter = useMemo(
    () => ({
      subjectIds: effectiveSubjectIds,
      kpIds: kpIdsArray.length > 0 ? kpIdsArray : undefined,
      onlyAutoGradable,
      excludeSkeleton: true,
    }),
    [effectiveSubjectIds, kpIdsArray, onlyAutoGradable],
  );

  // 题源实时计数（不限制 source）
  const sourceFacets = useMemo(
    () =>
      computePoolFacets(
        questionPool,
        {
          ...commonFilter,
          source: 'all',
          types: selectedTypes.length > 0 ? selectedTypes : undefined,
        },
        taxonomyIndex,
      ),
    [questionPool, commonFilter, selectedTypes, taxonomyIndex],
  );

  // 题型实时计数（不限制 types，使每个芯片都显示切入/勾选后的真实数量）
  const typeFacets = useMemo(
    () =>
      computePoolFacets(
        questionPool,
        {
          ...commonFilter,
          source,
        },
        taxonomyIndex,
      ),
    [questionPool, commonFilter, source, taxonomyIndex],
  );

  // 全条件命中池（含跳过已熟练前的原始题量）
  const fullFilter = useMemo(
    () => ({
      ...commonFilter,
      source,
      types: selectedTypes.length > 0 ? selectedTypes : undefined,
    }),
    [commonFilter, source, selectedTypes],
  );

  const rawMatchedItems = useMemo(
    () =>
      selectedTypes.length === 0
        ? []
        : filterPoolItems(questionPool, fullFilter, taxonomyIndex),
    [questionPool, fullFilter, taxonomyIndex, selectedTypes.length],
  );

  const previewSeed = useMemo(
    () =>
      `qd-${seedSeq}-${effectiveSubjectIds.join(',')}-${source}-${selectedTypes.join(',')}-${kpIdsArray.length}`,
    [seedSeq, effectiveSubjectIds, source, selectedTypes, kpIdsArray.length],
  );

  // 实时抽题预览（若题型全空，则安全返回空结果）
  const sampleResult = useMemo(() => {
    if (selectedTypes.length === 0) {
      return {
        queue: [] as string[],
        items: [] as PoolItem[],
        totalMatched: 0,
        paperCount: 0,
        bankCount: 0,
        breakdownByType: { single: 0, multiple: 0, judge: 0, fill: 0, short: 0 },
      };
    }
    return sampleDrillQueue(questionPool, {
      ...fullFilter,
      count,
      taxonomyIndex,
      preferRecent: preferRecentCq,
      preferChongqing: preferRecentCq,
      weakFirst,
      kpStats,
      excludeMastered,
      seed: previewSeed,
    });
  }, [
    questionPool,
    fullFilter,
    count,
    taxonomyIndex,
    preferRecentCq,
    weakFirst,
    kpStats,
    excludeMastered,
    previewSeed,
    selectedTypes.length,
  ]);

  const skippedByMastered = Math.max(0, rawMatchedItems.length - sampleResult.totalMatched);
  const sliderMax = Math.max(1, Math.min(50, sampleResult.totalMatched || 1));
  const clampedCount = Math.min(count, sliderMax);
  const estMinutes = useMemo(() => estimateMinutes(sampleResult.items), [sampleResult.items]);
  const coveredKpCount = useMemo(() => {
    const set = new Set<string>();
    for (const item of sampleResult.items) {
      for (const kpId of item.kpIds) set.add(kpId);
    }
    return set.size;
  }, [sampleResult.items]);

  // 科目切换：联动清理已移除科目下的 KP 勾选
  const toggleSubject = (subjectId: string) => {
    setSelectedSubjectIds((prev) => {
      const next = prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId];
      if (next.length > 0) {
        const allow = new Set(next);
        setSelectedKpIds((cur) => {
          if (cur.size === 0) return cur;
          const pruned = new Set<string>();
          for (const kpId of cur) {
            const kp = content.kpsById.get(kpId);
            if (kp && allow.has(kp.subjectId)) pruned.add(kpId);
          }
          return pruned;
        });
      }
      return next;
    });
  };

  const selectOnlySubject = (subjectId: string) => {
    setSelectedSubjectIds([subjectId]);
    setSelectedKpIds((cur) => {
      if (cur.size === 0) return cur;
      const pruned = new Set<string>();
      for (const kpId of cur) {
        if (content.kpsById.get(kpId)?.subjectId === subjectId) pruned.add(kpId);
      }
      return pruned;
    });
  };

  const toggleType = (type: QuestionType) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  const handleToggleTreeNode = (node: TaxonomyNode) => {
    const ids = collectDescendantKpIds(node);
    if (ids.length === 0) return;
    setSelectedKpIds((prev) => {
      const next = new Set(prev);
      const allIn = ids.every((id) => next.has(id));
      if (allIn) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      return next;
    });
  };

  const buildDrillLabel = (): string => {
    const suffix = source === 'paper' ? '（真题）' : source === 'bank' ? '（题库）' : '';
    if (kpIdsArray.length === 1) {
      const name = content.kpsById.get(kpIdsArray[0])?.name ?? '专项知识点';
      return `${name}${suffix}`;
    }
    if (kpIdsArray.length > 1 && kpIdsArray.length <= 3) {
      const names = kpIdsArray.map((id) => content.kpsById.get(id)?.name ?? id).join('·');
      return `${names}${suffix}`;
    }
    if (selectedSubjectIds.length === 1) {
      const name = content.subjectsById.get(selectedSubjectIds[0])?.name ?? '单科';
      return `${name} · 专项快刷${suffix}`;
    }
    const isCoreFour =
      selectedSubjectIds.length === coreAvailableIds.length &&
      coreAvailableIds.every((id) => selectedSubjectIds.includes(id));
    if (isCoreFour) return `物化政数 · 专项快刷${suffix}`;
    return `综合专项快刷${suffix}`;
  };

  const handleStartDrill = () => {
    if (sampleResult.queue.length === 0) {
      toast('当前筛选条件下没有匹配题目，请放宽题型或范围');
      return;
    }
    const drillMeta: DrillFilterMeta = {
      source,
      types: [...selectedTypes],
      kpIds: kpIdsArray.length > 0 ? kpIdsArray : undefined,
      preferRecent: preferRecentCq,
      preferChongqing: preferRecentCq,
      weakFirst,
      excludeMastered,
    };
    const ok = startDrillQueue(buildDrillLabel(), sampleResult.queue, drillMeta);
    if (!ok) toast('未能启动快刷队列，请重试');
  };

  const handleComposePaper = () => {
    if (source === 'bank') {
      toast('当前选择了「仅题库」，切到「全部题源」或「仅真题」即可生成真题限时套卷');
      return;
    }
    const composerTypes = mapToComposerTypes(selectedTypes);
    if (composerTypes.length === 0) {
      toast('限时套卷仅支持真题单选、多选与填空，请先勾选至少一种客观题型');
      return;
    }
    const targetCount = Math.min(30, Math.max(1, clampedCount));
    const result = composePaperByTags({
      subjectIds: effectiveSubjectIds,
      types: composerTypes,
      kpIds: kpIdsArray.length > 0 ? kpIdsArray : undefined,
      count: targetCount,
      durationMinutes: Math.max(5, Math.min(120, Math.round(targetCount * 2))),
      preferRecentYears: preferRecentCq,
      preferChongqing: preferRecentCq,
      seed: `qd-paper-${Date.now().toString(36)}`,
    });
    if (result.totalCount === 0) {
      toast('当前筛选范围内暂无可组卷的真题客观题，请放宽知识点或题型');
      return;
    }
    registerCustomPaper(result.paper, result.questions);
    toast(`已生成「${result.paper.title}」· ${result.totalCount} 题`);
    navigate(`/paper/${result.paper.id}/take`);
  };

  const handleDrillNode = (node: TaxonomyNode) => {
    const kpIds = collectDescendantKpIds(node);
    const sampled = sampleDrillQueue(questionPool, {
      subjectIds: [node.subjectId],
      kpIds: kpIds.length > 0 ? kpIds : undefined,
      count: Math.min(15, Math.max(5, Math.min(node.questionCount, 12))),
      weakFirst: true,
      kpStats,
      preferRecent: true,
      preferChongqing: true,
      taxonomyIndex,
    });
    if (sampled.queue.length === 0) {
      toast('该节点下暂无可刷题目');
      return;
    }
    const subjectName = content.subjectsById.get(node.subjectId)?.name ?? '';
    const ok = startDrillQueue(
      subjectName && node.level !== 'subject' ? `${subjectName} · ${node.label}` : node.label,
      sampled.queue,
      {
        kpIds: kpIds.length > 0 ? kpIds : undefined,
        weakFirst: true,
        preferRecent: true,
        preferChongqing: true,
      },
    );
    if (!ok) toast('该节点下暂无可刷题目');
  };

  // ── 理论知识进度 Tab 派生统计 ──
  const progressFilterSet = useMemo(
    () => (progressSubjectIds.length > 0 ? new Set(progressSubjectIds) : null),
    [progressSubjectIds],
  );

  const progressTrees = useMemo(
    () =>
      progressFilterSet
        ? taxonomyTrees.filter((t) => progressFilterSet.has(t.subjectId))
        : taxonomyTrees,
    [taxonomyTrees, progressFilterSet],
  );

  const progressStats = useMemo(() => {
    const targetKps = content.kps.filter((kp) =>
      progressFilterSet ? progressFilterSet.has(kp.subjectId) : true,
    );
    let attempted = 0;
    let scoreSum = 0;
    let goodCount = 0;
    let weakCount = 0;
    const kpIdSet = new Set<string>();

    for (const kp of targetKps) {
      kpIdSet.add(kp.id);
      const s = masteryToScore(kpStats.get(kp.id)?.mastery ?? null);
      if (s !== null) {
        attempted += 1;
        scoreSum += s;
        if (s >= 75) goodCount += 1;
        if (s < 55) weakCount += 1;
      }
    }

    const paperIds = new Set<string>();
    for (const item of questionPool.items) {
      if (item.playability === 'skeleton-locked' || item.sourceKind !== 'paper') continue;
      if (progressFilterSet && !progressFilterSet.has(item.subjectId)) continue;
      if (item.kpIds.some((id) => kpIdSet.has(id))) paperIds.add(item.id);
    }

    const avgScore = attempted > 0 ? Math.round(scoreSum / attempted) : null;
    const band = scoreBand(avgScore);
    return {
      totalKps: targetKps.length,
      attempted,
      goodCount,
      weakCount,
      paperCovered: paperIds.size,
      avgScore,
      band,
      bandMeta: SCORE_BAND_META[band],
    };
  }, [content.kps, kpStats, progressFilterSet, questionPool]);

  const isCoreSelected =
    selectedSubjectIds.length === coreAvailableIds.length &&
    coreAvailableIds.every((id) => selectedSubjectIds.includes(id));

  const isProgressCore =
    progressSubjectIds.length === coreAvailableIds.length &&
    coreAvailableIds.every((id) => progressSubjectIds.includes(id));

  const selectedKpPreview = useMemo(() => {
    const list = kpIdsArray.map((id) => ({
      id,
      name: content.kpsById.get(id)?.name ?? id,
    }));
    return { shown: list.slice(0, 8), overflow: Math.max(0, list.length - 8) };
  }, [kpIdsArray, content.kpsById]);

  return (
    <div className="obs-view qd-view">
      {/* 顶部标题 */}
      <header className="qd-header">
        <div className="qd-header-copy">
          <span className="obs-kicker">
            <Icon name="flame" size={13} />
            <span>专项快刷工作台</span>
          </span>
          <h1 className="obs-page-h1">
            {tab === 'drill' ? '专项快刷' : '理论知识进度'}
          </h1>
          <p className="qd-sub">
            {tab === 'drill'
              ? '按科目、题源、题型与教材四级目录自由组队，逐题即时判分并实时计算知识点加减分。'
              : '沿着「教材 → 单元 → 专题 → 知识点」追踪 0–100 掌握分，薄弱处一键发起专项快刷。'}
          </p>
        </div>

        <div className="qd-tabs" role="tablist" aria-label="工作台切换">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'drill'}
            className={`qd-tab ${tab === 'drill' ? 'is-active' : ''}`}
            onClick={() => setTab('drill')}
          >
            <Icon name="flame" size={14} />
            <span>专项快刷</span>
            <span className="qd-tab-count mono">{rawMatchedItems.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'progress'}
            className={`qd-tab ${tab === 'progress' ? 'is-active' : ''}`}
            onClick={() => setTab('progress')}
          >
            <Icon name="chart" size={14} />
            <span>理论知识进度</span>
            <span className="qd-tab-count mono">{content.kps.length}</span>
          </button>
        </div>
      </header>

      {tab === 'drill' ? (
        <div className="qd-layout">
          {/* 左侧四步筛选配置 */}
          <div className="qd-steps">
            {/* Step 1: 科目选择 */}
            <section className="qd-card" aria-label="Step 1 科目选择">
              <div className="qd-card-head">
                <div className="qd-step-title">
                  <span className="qd-step-num mono">STEP 01</span>
                  <h2>选择科目</h2>
                </div>
                <div className="qd-step-actions">
                  {coreAvailableIds.length > 0 && (
                    <button
                      type="button"
                      className={`qd-mini-chip ${isCoreSelected ? 'is-active' : ''}`}
                      onClick={() => setSelectedSubjectIds([...coreAvailableIds])}
                    >
                      物化政+数
                    </button>
                  )}
                  <button
                    type="button"
                    className={`qd-mini-chip ${
                      selectedSubjectIds.length === activeSubjectIds.length ? 'is-active' : ''
                    }`}
                    onClick={() => setSelectedSubjectIds([...activeSubjectIds])}
                  >
                    全科
                  </button>
                </div>
              </div>
              <div className="qd-card-body">
                <div className="qd-subj-grid">
                  {activeSubjects.map((subject) => {
                    const isCore = CHONGQING_CORE_SET.has(subject.id);
                    const isSelected = selectedSubjectIds.includes(subject.id);
                    const stat = playableBySubject[subject.id] ?? { total: 0, paper: 0, bank: 0 };
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        className={`qd-subj-card ${isSelected ? 'is-selected' : ''}`}
                        style={{ ['--qd-subj-color' as string]: subject.color }}
                        aria-pressed={isSelected}
                        onClick={() => toggleSubject(subject.id)}
                        onDoubleClick={() => selectOnlySubject(subject.id)}
                        title="点击多选，双击仅选本科"
                      >
                        <div className="qd-subj-top">
                          <span className="qd-subj-name">
                            <span className="qd-subj-dot" aria-hidden="true" />
                            <span>{subject.name}</span>
                          </span>
                          {isCore && <span className="qd-cq-badge">重庆选科</span>}
                        </div>
                        <div className="qd-subj-stats mono">
                          <span>
                            <strong>{stat.total}</strong> 题
                          </span>
                          <span className="qd-subj-paper">真题 {stat.paper}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="qd-hint-row">
                  支持多科混刷（双击科目卡片可一键切换为单科）；取消全部选择时默认覆盖全部有题科目。
                </p>
              </div>
            </section>

            {/* Step 2: 题源与题型 */}
            <section className="qd-card" aria-label="Step 2 题源与题型">
              <div className="qd-card-head">
                <div className="qd-step-title">
                  <span className="qd-step-num mono">STEP 02</span>
                  <h2>题源与题型分类</h2>
                </div>
                <div className="qd-step-actions">
                  <button
                    type="button"
                    className={`qd-mini-chip ${
                      selectedTypes.length === QUESTION_TYPE_ORDER.length ? 'is-active' : ''
                    }`}
                    onClick={() => setSelectedTypes([...QUESTION_TYPE_ORDER])}
                  >
                    全部题型
                  </button>
                  <button
                    type="button"
                    className={`qd-mini-chip ${
                      selectedTypes.length === OBJECTIVE_TYPES.length &&
                      OBJECTIVE_TYPES.every((t) => selectedTypes.includes(t))
                        ? 'is-active'
                        : ''
                    }`}
                    onClick={() => setSelectedTypes([...OBJECTIVE_TYPES])}
                  >
                    仅客观题
                  </button>
                </div>
              </div>
              <div className="qd-card-body">
                <div className="qd-field">
                  <span className="qd-field-label">题源范围</span>
                  <div className="qd-source-seg" role="radiogroup" aria-label="题源选择">
                    {SOURCE_OPTIONS.map((opt) => {
                      const optCount =
                        opt.key === 'all'
                          ? sourceFacets.total
                          : opt.key === 'paper'
                            ? sourceFacets.bySource.paper
                            : sourceFacets.bySource.bank;
                      const active = source === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`qd-source-btn ${active ? 'is-active' : ''}`}
                          onClick={() => setSource(opt.key)}
                        >
                          <strong>
                            {opt.label} <em className="mono">({optCount})</em>
                          </strong>
                          <span>{opt.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="qd-field">
                  <div className="qd-field-head">
                    <span className="qd-field-label">题型筛选（实时匹配题数）</span>
                    {selectedTypes.length === 0 && (
                      <span className="qd-hint-row" style={{ color: 'var(--kp-down-ink)' }}>
                        请至少勾选一种题型
                      </span>
                    )}
                  </div>
                  <div className="qd-type-row">
                    {QUESTION_TYPE_ORDER.map((type) => {
                      const matched = typeFacets.byType[type] ?? 0;
                      const active = selectedTypes.includes(type);
                      return (
                        <button
                          key={type}
                          type="button"
                          disabled={matched === 0 && !active}
                          aria-pressed={active}
                          className={`qd-type-chip ${active ? 'is-active' : ''} ${
                            matched === 0 ? 'is-empty' : ''
                          }`}
                          onClick={() => toggleType(type)}
                        >
                          <span>{QUESTION_TYPE_LABELS[type]}</span>
                          <span className="qd-type-count mono">{matched}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 3: 四级知识点范围 */}
            <section className="qd-card" aria-label="Step 3 知识点范围">
              <div className="qd-card-head">
                <div className="qd-step-title">
                  <span className="qd-step-num mono">STEP 03</span>
                  <h2>知识点范围（书 → 单元 → 专题 → 知识点）</h2>
                </div>
                <div className="qd-step-actions">
                  {selectedKpIds.size > 0 && (
                    <button
                      type="button"
                      className="qd-mini-chip"
                      onClick={() => setSelectedKpIds(new Set())}
                    >
                      <Icon name="close" size={12} />
                      <span>一键清空 ({selectedKpIds.size})</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="qd-card-body">
                <div className="qd-selected-bar">
                  {selectedKpIds.size === 0 ? (
                    <span className="qd-selected-summary">
                      当前默认覆盖所选科目全部知识点 · 在下方勾选任意教材 / 单元 / 专题 / 知识点即可精准锁定
                    </span>
                  ) : (
                    <>
                      <span className="qd-selected-summary">
                        已锁定 <strong className="mono">{selectedKpIds.size}</strong> 个知识点：
                      </span>
                      {selectedKpPreview.shown.map((kp) => (
                        <button
                          key={kp.id}
                          type="button"
                          className="qd-kp-pill"
                          onClick={() =>
                            setSelectedKpIds((prev) => {
                              const next = new Set(prev);
                              next.delete(kp.id);
                              return next;
                            })
                          }
                          title="点击移除此知识点"
                        >
                          <span>{kp.name}</span>
                          <Icon name="close" size={11} />
                        </button>
                      ))}
                      {selectedKpPreview.overflow > 0 && (
                        <span className="qd-selected-summary mono">
                          +{selectedKpPreview.overflow} 更多
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="qd-tree-scroll">
                  <KnowledgeProgressTree
                    nodes={drillTrees}
                    selectable
                    selectedKpIds={selectedKpIds}
                    onToggleNode={handleToggleTreeNode}
                    defaultExpandedDepth={effectiveSubjectIds.length === 1 ? 2 : 1}
                    onDrillNode={handleDrillNode}
                    emptyText="所选科目下暂无匹配的知识点目录"
                  />
                </div>
              </div>
            </section>

            {/* Step 4: 题量与策略 */}
            <section className="qd-card" aria-label="Step 4 数量与抽题策略">
              <div className="qd-card-head">
                <div className="qd-step-title">
                  <span className="qd-step-num mono">STEP 04</span>
                  <h2>数量与抽题策略</h2>
                </div>
              </div>
              <div className="qd-card-body">
                <div className="qd-count-bar">
                  <div className="qd-count-pills">
                    {QUICK_COUNTS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`qd-mini-chip mono ${count === n ? 'is-active' : ''}`}
                        onClick={() => setCount(n)}
                      >
                        {n} 题
                      </button>
                    ))}
                  </div>
                  <div className="qd-slider-row">
                    <input
                      type="range"
                      className="qd-slider"
                      min={1}
                      max={sliderMax}
                      value={clampedCount}
                      aria-label="精准设置题量"
                      onChange={(e) => setCount(Number(e.target.value))}
                    />
                    <span className="qd-slider-val mono">{clampedCount} 题</span>
                  </div>
                </div>

                <div className="qd-strategy-grid">
                  <label className={`qd-toggle-card ${weakFirst ? 'is-on' : ''}`}>
                    <span className="qd-toggle-copy">
                      <strong>薄弱知识点优先</strong>
                      <small>优先抽取低掌握分知识点关联题目，精准提分</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={weakFirst}
                      onChange={(e) => setWeakFirst(e.target.checked)}
                    />
                  </label>

                  <label className={`qd-toggle-card ${preferRecentCq ? 'is-on' : ''}`}>
                    <span className="qd-toggle-copy">
                      <strong>近两年重庆 / 全国 II 真题优先</strong>
                      <small>优先调度 2025–2026 年重庆与全国 II 卷母题</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={preferRecentCq}
                      onChange={(e) => setPreferRecentCq(e.target.checked)}
                    />
                  </label>

                  <label className={`qd-toggle-card ${excludeMastered ? 'is-on' : ''}`}>
                    <span className="qd-toggle-copy">
                      <strong>跳过已熟练 (≥85 分)</strong>
                      <small>自动跳过全部关联知识点已 ≥85 分的题目</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={excludeMastered}
                      onChange={(e) => setExcludeMastered(e.target.checked)}
                    />
                  </label>

                  <label className={`qd-toggle-card ${onlyAutoGradable ? 'is-on' : ''}`}>
                    <span className="qd-toggle-copy">
                      <strong>仅自动判分题</strong>
                      <small>排除需人工自评的大题，全程自动计算得分</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={onlyAutoGradable}
                      onChange={(e) => setOnlyAutoGradable(e.target.checked)}
                    />
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* 右侧吸顶实时战报预览与启动卡 */}
          <aside className="qd-preview-wrap" aria-label="实时组队预览">
            <div className="qd-preview">
              <div className="qd-preview-head">
                <div>
                  <span className="qd-preview-eyebrow mono">DRILL TELEMETRY</span>
                  <h2 className="qd-preview-title">实时战报预览</h2>
                </div>
                <button
                  type="button"
                  className="qd-mini-chip"
                  onClick={() => setSeedSeq((n) => n + 1)}
                  title="重新随机抽取一批题目预览"
                >
                  <Icon name="refresh" size={12} />
                  <span>换一批</span>
                </button>
              </div>

              <div className="qd-preview-metrics">
                <div className="qd-pmetric">
                  <span>命中总题池</span>
                  <strong className="mono">
                    {sampleResult.totalMatched}
                    <small>题</small>
                  </strong>
                </div>
                <div className="qd-pmetric is-accent">
                  <span>本次将抽取</span>
                  <strong className="mono">
                    {sampleResult.queue.length}
                    <small>题</small>
                  </strong>
                </div>
                <div className="qd-pmetric">
                  <span>预计耗时</span>
                  <strong className="mono">
                    {estMinutes}
                    <small>min</small>
                  </strong>
                </div>
                <div className="qd-pmetric">
                  <span>覆盖知识点</span>
                  <strong className="mono">
                    {coveredKpCount}
                    <small>个</small>
                  </strong>
                </div>
              </div>

              {/* 题源占比 */}
              <div className="qd-dist-block">
                <div className="qd-dist-head">
                  <span>题源占比</span>
                  <span className="mono">
                    真题 {sampleResult.paperCount} / 题库 {sampleResult.bankCount}
                  </span>
                </div>
                <div className="qd-ratio-bar" role="img" aria-label="题源占比条">
                  {sampleResult.queue.length > 0 && (
                    <>
                      <span
                        className="qd-ratio-seg is-paper"
                        style={{
                          width: `${(sampleResult.paperCount / sampleResult.queue.length) * 100}%`,
                        }}
                      />
                      <span
                        className="qd-ratio-seg is-bank"
                        style={{
                          width: `${(sampleResult.bankCount / sampleResult.queue.length) * 100}%`,
                        }}
                      />
                    </>
                  )}
                </div>
                <div className="qd-dist-legend">
                  <span className="qd-legend-item">
                    <span className="qd-legend-dot" style={{ background: 'var(--obs-brass)' }} />
                    真题 {sampleResult.paperCount} 题
                  </span>
                  <span className="qd-legend-item">
                    <span
                      className="qd-legend-dot"
                      style={{ background: 'var(--kp-band-fair, #6baeff)' }}
                    />
                    题库 {sampleResult.bankCount} 题
                  </span>
                </div>
              </div>

              {/* 题型分布 */}
              <div className="qd-dist-block">
                <div className="qd-dist-head">
                  <span>题型分布</span>
                  <span className="mono">{sampleResult.queue.length} 题</span>
                </div>
                <div className="qd-ratio-bar" role="img" aria-label="题型分布条">
                  {sampleResult.queue.length > 0 &&
                    QUESTION_TYPE_ORDER.map((t) => {
                      const n = sampleResult.breakdownByType[t] ?? 0;
                      if (n === 0) return null;
                      return (
                        <span
                          key={t}
                          className={`qd-ratio-seg is-${t}`}
                          style={{ width: `${(n / sampleResult.queue.length) * 100}%` }}
                          title={`${QUESTION_TYPE_LABELS[t]} ${n} 题`}
                        />
                      );
                    })}
                </div>
                <div className="qd-dist-legend">
                  {QUESTION_TYPE_ORDER.map((t) => {
                    const n = sampleResult.breakdownByType[t] ?? 0;
                    if (n === 0) return null;
                    return (
                      <span key={t} className="qd-legend-item">
                        <span className="qd-legend-dot" style={{ background: TYPE_COLOR[t] }} />
                        {QUESTION_TYPE_LABELS[t]} {n}
                      </span>
                    );
                  })}
                  {sampleResult.queue.length === 0 && <span>暂无题型分布</span>}
                </div>
              </div>

              {excludeMastered && skippedByMastered > 0 && (
                <p className="qd-skip-note">
                  已为你自动跳过 <strong className="mono">{skippedByMastered}</strong> 道已熟练 (≥85分) 的题目。
                </p>
              )}

              {sampleResult.queue.length === 0 && (
                <p className="qd-warn-note">
                  当前筛选条件下暂无可用题目。请放宽题型、清空知识点勾选或关闭「跳过已熟练」。
                </p>
              )}

              <div className="qd-launch-stack">
                <button
                  type="button"
                  className="qd-btn-primary"
                  disabled={sampleResult.queue.length === 0}
                  onClick={handleStartDrill}
                >
                  <span className="qd-btn-main">
                    <Icon name="play" size={15} filled />
                    <span>开始专项快刷</span>
                  </span>
                  <span className="qd-btn-sub">逐题即时判分 + 进度加减分</span>
                </button>

                <button
                  type="button"
                  className="qd-btn-secondary"
                  onClick={handleComposePaper}
                >
                  <span className="qd-btn-main">
                    <Icon name="timer" size={14} />
                    <span>生成限时套卷模考</span>
                  </span>
                  <span className="qd-btn-sub">基于当前筛选的真题客观题自动组卷</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* ── 理论知识进度 Tab ─────────────────────────────────────────────── */
        <div className="qd-progress-pane">
          <section className="qd-progress-overview" aria-label="理论知识总进度">
            <div className="qd-ov-hero">
              <span className="qd-ov-label">
                {progressSubjectIds.length === 0
                  ? '全科理论掌握均分 (0–100)'
                  : `${progressSubjectIds
                      .map((id) => content.subjectsById.get(id)?.name ?? id)
                      .join(' · ')} 掌握均分 (0–100)`}
              </span>
              <div className="qd-ov-score-line">
                <strong className="mono">
                  {progressStats.avgScore === null ? '—' : progressStats.avgScore}
                </strong>
                <span className={`qd-ov-band band-${progressStats.band}`}>
                  {progressStats.bandMeta.label}
                </span>
              </div>
              <div className="qd-ov-bar" aria-hidden="true">
                <span
                  style={{
                    width: `${progressStats.avgScore ?? 0}%`,
                    background: progressStats.bandMeta.colorVar,
                  }}
                />
              </div>
            </div>

            <div className="qd-ov-tile">
              <span className="qd-ov-label">已点亮知识点</span>
              <strong className="mono">
                {progressStats.attempted}
                <small>/{progressStats.totalKps}</small>
              </strong>
              <span className="qd-ov-sub mono">
                覆盖率{' '}
                {progressStats.totalKps > 0
                  ? Math.round((progressStats.attempted / progressStats.totalKps) * 100)
                  : 0}
                %
              </span>
            </div>

            <div className="qd-ov-tile is-good">
              <span className="qd-ov-label">已熟练 (≥75)</span>
              <strong className="mono">{progressStats.goodCount}</strong>
              <span className="qd-ov-sub">稳固保持中</span>
            </div>

            <div className="qd-ov-tile is-weak">
              <span className="qd-ov-label">薄弱待突破 (&lt;55)</span>
              <strong className="mono">{progressStats.weakCount}</strong>
              <span className="qd-ov-sub">建议优先快刷</span>
            </div>

            <div className="qd-ov-tile is-paper">
              <span className="qd-ov-label">真题覆盖</span>
              <strong className="mono">
                {progressStats.paperCovered}
                <small>题</small>
              </strong>
              <span className="qd-ov-sub">含重庆 / 全国真题</span>
            </div>
          </section>

          <div className="qd-subj-filter-bar" role="group" aria-label="进度科目筛选">
            <button
              type="button"
              className={`qd-mini-chip ${progressSubjectIds.length === 0 ? 'is-active' : ''}`}
              onClick={() => setProgressSubjectIds([])}
            >
              全部科目
            </button>
            {coreAvailableIds.length > 0 && (
              <button
                type="button"
                className={`qd-mini-chip ${isProgressCore ? 'is-active' : ''}`}
                onClick={() => setProgressSubjectIds([...coreAvailableIds])}
              >
                重庆核心四科
              </button>
            )}
            {activeSubjects.map((s) => {
              const active =
                progressSubjectIds.length === 1 && progressSubjectIds[0] === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`qd-mini-chip ${active ? 'is-active' : ''}`}
                  onClick={() => setProgressSubjectIds([s.id])}
                >
                  {s.name}
                </button>
              );
            })}
          </div>

          <KnowledgeProgressTree
            nodes={progressTrees}
            defaultExpandedDepth={progressSubjectIds.length === 1 ? 2 : 1}
            onDrillNode={handleDrillNode}
            emptyText="该科目筛选下暂无知识点目录"
          />
        </div>
      )}
    </div>
  );
}
