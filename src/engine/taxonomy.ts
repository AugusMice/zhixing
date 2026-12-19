import type { KnowledgePoint, KpStat, Subject } from '../types';
import type { QuestionPool } from './questionPool';

export type TaxonomyLevel = 'subject' | 'book' | 'unit' | 'topic' | 'group' | 'kp';

export interface TaxonomyNode {
  id: string;
  level: TaxonomyLevel;
  label: string;
  subjectId: string;
  kpIds: string[];
  questionCount: number;
  paperQuestionCount: number;
  /** 0~1 加权掌握度，未接触为 null */
  mastery: number | null;
  /** 0~100 整数掌握分，未接触为 null */
  score: number | null;
  attemptedKpCount: number;
  masteredKpCount: number;
  weakKpCount: number;
  totalKpCount: number;
  children: TaxonomyNode[];
  kpId?: string;
}

export interface KpTaxonomyEntry {
  kpId: string;
  subjectId: string;
  book?: string;
  unit?: string;
  topic?: string;
  group?: string;
  order: number;
}

export interface TaxonomyIndex {
  byKpId: Map<string, KpTaxonomyEntry>;
  kpIdsByBook: Map<string, Set<string>>;
  kpIdsByUnit: Map<string, Set<string>>;
  kpIdsByTopic: Map<string, Set<string>>;
  kpIdsByGroup: Map<string, Set<string>>;
  kpIdsBySubject: Map<string, Set<string>>;
}

const DEFAULT_BOOK_LABEL = '未分册';
const DEFAULT_UNIT_LABEL = '未分组';
const DEFAULT_TOPIC_LABEL = '通用专题';
const DEFAULT_GROUP_LABEL = '综合模块';

const MASTERED_THRESHOLD = 0.75;
const WEAK_THRESHOLD = 0.55;

function cleanLabel(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function addToIndex(map: Map<string, Set<string>>, key: string, kpId: string): void {
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(kpId);
}

/**
 * 预建立知识点多级目录索引，供 `questionPool.ts` 按册/单元/专题/模块 O(1) 反查 KP 集合。
 * 自动兼容尚无 `book/unit/topic` 字段的科目。
 */
export function buildTaxonomyIndex(kps: readonly KnowledgePoint[]): TaxonomyIndex {
  const byKpId = new Map<string, KpTaxonomyEntry>();
  const kpIdsByBook = new Map<string, Set<string>>();
  const kpIdsByUnit = new Map<string, Set<string>>();
  const kpIdsByTopic = new Map<string, Set<string>>();
  const kpIdsByGroup = new Map<string, Set<string>>();
  const kpIdsBySubject = new Map<string, Set<string>>();

  for (const kp of kps) {
    const book = cleanLabel(kp.book);
    const unit = cleanLabel(kp.unit);
    const topic = cleanLabel(kp.topic);
    const group = cleanLabel(kp.group);
    const order =
      typeof kp.order === 'number' && Number.isFinite(kp.order) ? kp.order : Number.POSITIVE_INFINITY;

    byKpId.set(kp.id, {
      kpId: kp.id,
      subjectId: kp.subjectId,
      book,
      unit,
      topic,
      group,
      order,
    });

    addToIndex(kpIdsBySubject, kp.subjectId, kp.id);
    if (book) addToIndex(kpIdsByBook, book, kp.id);
    if (unit) addToIndex(kpIdsByUnit, unit, kp.id);
    if (topic) addToIndex(kpIdsByTopic, topic, kp.id);
    if (group) addToIndex(kpIdsByGroup, group, kp.id);
  }

  return {
    byKpId,
    kpIdsByBook,
    kpIdsByUnit,
    kpIdsByTopic,
    kpIdsByGroup,
    kpIdsBySubject,
  };
}

interface PoolKpLookup {
  allByKp: Map<string, Set<string>>;
  paperByKp: Map<string, Set<string>>;
}

function buildPoolKpLookup(pool: QuestionPool): PoolKpLookup {
  const allByKp = new Map<string, Set<string>>();
  const paperByKp = new Map<string, Set<string>>();

  for (const item of pool.items) {
    // 51test 整页图骨架卷无法用于专项快刷，不计入可刷题量
    if (item.playability === 'skeleton-locked') continue;
    for (const kpId of item.kpIds) {
      addToIndex(allByKp, kpId, item.id);
      if (item.sourceKind === 'paper') {
        addToIndex(paperByKp, kpId, item.id);
      }
    }
  }

  return { allByKp, paperByKp };
}

function computeDagDepths(kps: readonly KnowledgePoint[]): Map<string, number> {
  const byId = new Map(kps.map((kp) => [kp.id, kp]));
  const memo = new Map<string, number>();
  const visiting = new Set<string>();

  const depthOf = (id: string): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0; // 防御环依赖
    visiting.add(id);
    const kp = byId.get(id);
    let depth = 0;
    if (kp?.parents?.length) {
      for (const parentId of kp.parents) {
        if (!byId.has(parentId)) continue;
        depth = Math.max(depth, depthOf(parentId) + 1);
      }
    }
    visiting.delete(id);
    memo.set(id, depth);
    return depth;
  };

  for (const kp of kps) depthOf(kp.id);
  return memo;
}

function orderValueOf(kp: KnowledgePoint): number {
  return typeof kp.order === 'number' && Number.isFinite(kp.order)
    ? kp.order
    : Number.POSITIVE_INFINITY;
}

function minOrderOf(kps: readonly KnowledgePoint[]): number {
  let min = Number.POSITIVE_INFINITY;
  for (const kp of kps) {
    const value = orderValueOf(kp);
    if (value < min) min = value;
  }
  return min;
}

function sortKpsForDisplay(
  kps: readonly KnowledgePoint[],
  dagDepths: Map<string, number>,
  firstIndexByKp: Map<string, number>,
): KnowledgePoint[] {
  return [...kps].sort((a, b) => {
    const orderDiff = orderValueOf(a) - orderValueOf(b);
    if (orderDiff !== 0) return orderDiff;
    const depthDiff = (dagDepths.get(a.id) ?? 0) - (dagDepths.get(b.id) ?? 0);
    if (depthDiff !== 0) return depthDiff;
    return (firstIndexByKp.get(a.id) ?? 0) - (firstIndexByKp.get(b.id) ?? 0);
  });
}

function groupInEncounterOrder(
  kps: readonly KnowledgePoint[],
  keyFn: (kp: KnowledgePoint) => string,
): Array<{ label: string; items: KnowledgePoint[]; firstIndex: number; minOrder: number }> {
  const map = new Map<string, { label: string; items: KnowledgePoint[]; firstIndex: number }>();
  kps.forEach((kp, idx) => {
    const label = keyFn(kp);
    const existing = map.get(label);
    if (existing) {
      existing.items.push(kp);
    } else {
      map.set(label, { label, items: [kp], firstIndex: idx });
    }
  });
  return [...map.values()]
    .map((bucket) => ({
      ...bucket,
      minOrder: minOrderOf(bucket.items),
    }))
    .sort((a, b) => {
      if (a.minOrder !== b.minOrder) return a.minOrder - b.minOrder;
      return a.firstIndex - b.firstIndex;
    });
}

function countUniqueQuestions(kpIds: readonly string[], map: Map<string, Set<string>>): number {
  if (kpIds.length === 0) return 0;
  if (kpIds.length === 1) return map.get(kpIds[0])?.size ?? 0;
  const seen = new Set<string>();
  for (const kpId of kpIds) {
    const set = map.get(kpId);
    if (!set) continue;
    for (const qid of set) seen.add(qid);
  }
  return seen.size;
}

function summarizeNode(
  id: string,
  level: TaxonomyLevel,
  label: string,
  subjectId: string,
  kpIds: string[],
  children: TaxonomyNode[],
  kpStats: Map<string, KpStat>,
  poolLookup: PoolKpLookup | null,
  leafKpId?: string,
): TaxonomyNode {
  const uniqueKpIds = [...new Set(kpIds)];
  let masterySum = 0;
  let attemptedKpCount = 0;
  let masteredKpCount = 0;
  let weakKpCount = 0;
  let fallbackQuestionCount = 0;

  for (const kpId of uniqueKpIds) {
    const stat = kpStats.get(kpId);
    if (stat) {
      fallbackQuestionCount += stat.questionCount ?? 0;
      if (stat.mastery != null) {
        masterySum += stat.mastery;
        attemptedKpCount += 1;
        if (stat.mastery >= MASTERED_THRESHOLD) masteredKpCount += 1;
        if (stat.mastery < WEAK_THRESHOLD) weakKpCount += 1;
      }
    }
  }

  const mastery = attemptedKpCount > 0 ? masterySum / attemptedKpCount : null;
  const score = mastery != null ? Math.round(mastery * 100) : null;
  const questionCount = poolLookup
    ? countUniqueQuestions(uniqueKpIds, poolLookup.allByKp)
    : fallbackQuestionCount;
  const paperQuestionCount = poolLookup
    ? countUniqueQuestions(uniqueKpIds, poolLookup.paperByKp)
    : 0;

  const node: TaxonomyNode = {
    id,
    level,
    label,
    subjectId,
    kpIds: uniqueKpIds,
    questionCount,
    paperQuestionCount,
    mastery,
    score,
    attemptedKpCount,
    masteredKpCount,
    weakKpCount,
    totalKpCount: uniqueKpIds.length,
    children,
  };
  if (leafKpId !== undefined) node.kpId = leafKpId;
  return node;
}

/** 收集节点下所有后代知识点 ID（去重），兼容外部构造的节点 */
export function collectDescendantKpIds(node: TaxonomyNode): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (kpId: string) => {
    if (!seen.has(kpId)) {
      seen.add(kpId);
      out.push(kpId);
    }
  };

  if (node.level === 'kp' && node.kpId) {
    push(node.kpId);
    return out;
  }

  if (node.children.length > 0) {
    const stack: TaxonomyNode[] = [...node.children];
    while (stack.length > 0) {
      const current = stack.shift()!;
      if (current.level === 'kp' && current.kpId) {
        push(current.kpId);
      } else if (current.children.length > 0) {
        stack.unshift(...current.children);
      } else {
        for (const kpId of current.kpIds) push(kpId);
      }
    }
    return out;
  }

  for (const kpId of node.kpIds) push(kpId);
  return out;
}

/**
 * 构建单个科目的知识目录树：
 * - 若该科存在带 `book` 字段的知识点，构建 4 级树：`book → unit → topic → kp`
 *   （同一单元内若部分 KP 缺 `topic` 则归入「通用专题」；若整单元均无 `topic` 则直挂 `unit` 下）；
 * - 若该科尚无 `book` 字段（如语/英/地），自动优雅回退为 `group → kp`（按 `order` 与 DAG 拓扑深度排序）。
 */
export function buildSubjectTaxonomyTree(
  subject: Subject,
  kps: readonly KnowledgePoint[],
  kpStats: Map<string, KpStat>,
  pool?: QuestionPool,
): TaxonomyNode {
  const subjectKps = kps.filter((kp) => kp.subjectId === subject.id);
  const firstIndexByKp = new Map<string, number>();
  subjectKps.forEach((kp, idx) => firstIndexByKp.set(kp.id, idx));

  const dagDepths = computeDagDepths(subjectKps);
  const poolLookup = pool ? buildPoolKpLookup(pool) : null;
  const hasBookHierarchy = subjectKps.some((kp) => Boolean(cleanLabel(kp.book)));

  const buildKpNode = (kp: KnowledgePoint): TaxonomyNode =>
    summarizeNode(
      `tax:kp:${kp.id}`,
      'kp',
      kp.name,
      subject.id,
      [kp.id],
      [],
      kpStats,
      poolLookup,
      kp.id,
    );

  let topChildren: TaxonomyNode[];

  if (hasBookHierarchy) {
    const bookGroups = groupInEncounterOrder(
      subjectKps,
      (kp) => cleanLabel(kp.book) ?? DEFAULT_BOOK_LABEL,
    );
    topChildren = bookGroups.map((bookGroup) => {
      const unitGroups = groupInEncounterOrder(
        bookGroup.items,
        (kp) => cleanLabel(kp.unit) ?? cleanLabel(kp.group) ?? DEFAULT_UNIT_LABEL,
      );
      const unitNodes = unitGroups.map((unitGroup) => {
        const unitHasAnyTopic = unitGroup.items.some((kp) => Boolean(cleanLabel(kp.topic)));
        let unitChildren: TaxonomyNode[];

        if (unitHasAnyTopic) {
          const topicGroups = groupInEncounterOrder(
            unitGroup.items,
            (kp) => cleanLabel(kp.topic) ?? DEFAULT_TOPIC_LABEL,
          );
          unitChildren = topicGroups.map((topicGroup) => {
            const orderedKps = sortKpsForDisplay(topicGroup.items, dagDepths, firstIndexByKp);
            const kpNodes = orderedKps.map(buildKpNode);
            return summarizeNode(
              `tax:topic:${subject.id}:${bookGroup.label}:${unitGroup.label}:${topicGroup.label}`,
              'topic',
              topicGroup.label,
              subject.id,
              orderedKps.map((kp) => kp.id),
              kpNodes,
              kpStats,
              poolLookup,
            );
          });
        } else {
          const orderedKps = sortKpsForDisplay(unitGroup.items, dagDepths, firstIndexByKp);
          unitChildren = orderedKps.map(buildKpNode);
        }

        const unitKpIds = unitChildren.flatMap((child) => child.kpIds);
        return summarizeNode(
          `tax:unit:${subject.id}:${bookGroup.label}:${unitGroup.label}`,
          'unit',
          unitGroup.label,
          subject.id,
          unitKpIds,
          unitChildren,
          kpStats,
          poolLookup,
        );
      });

      const bookKpIds = unitNodes.flatMap((child) => child.kpIds);
      return summarizeNode(
        `tax:book:${subject.id}:${bookGroup.label}`,
        'book',
        bookGroup.label,
        subject.id,
        bookKpIds,
        unitNodes,
        kpStats,
        poolLookup,
      );
    });
  } else {
    const groups = groupInEncounterOrder(
      subjectKps,
      (kp) => cleanLabel(kp.group) ?? DEFAULT_GROUP_LABEL,
    );
    topChildren = groups.map((group) => {
      const orderedKps = sortKpsForDisplay(group.items, dagDepths, firstIndexByKp);
      const kpNodes = orderedKps.map(buildKpNode);
      return summarizeNode(
        `tax:group:${subject.id}:${group.label}`,
        'group',
        group.label,
        subject.id,
        orderedKps.map((kp) => kp.id),
        kpNodes,
        kpStats,
        poolLookup,
      );
    });
  }

  const allSubjectKpIds = topChildren.flatMap((child) => child.kpIds);
  return summarizeNode(
    `tax:subject:${subject.id}`,
    'subject',
    subject.name,
    subject.id,
    allSubjectKpIds,
    topChildren,
    kpStats,
    poolLookup,
  );
}

/** 批量构建全科知识目录树，按科目 `order` 排序 */
export function buildAllTaxonomyTrees(
  subjects: readonly Subject[],
  kps: readonly KnowledgePoint[],
  kpStats: Map<string, KpStat>,
  pool?: QuestionPool,
): TaxonomyNode[] {
  const ordered = [...subjects].sort(
    (a, b) => (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY),
  );
  return ordered.map((subject) => buildSubjectTaxonomyTree(subject, kps, kpStats, pool));
}
