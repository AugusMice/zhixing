import { useEffect, useMemo, useRef, useState } from 'react';
import { SCORE_BAND_META, scoreBand } from '../engine/mastery';
import { navigate } from '../lib/router';
import { Icon } from './Icon';
import '../styles-progress.css';

export type TaxonomyLevel = 'subject' | 'book' | 'unit' | 'topic' | 'group' | 'kp';

export interface TaxonomyNode {
  id: string;
  level: TaxonomyLevel;
  label: string;
  subjectId: string;
  kpIds: string[];
  questionCount: number;
  paperQuestionCount: number;
  mastery: number | null;
  score: number | null;
  attemptedKpCount: number;
  masteredKpCount: number;
  weakKpCount: number;
  totalKpCount: number;
  children: TaxonomyNode[];
  kpId?: string;
}

export type KnowledgeTreeFilter = 'all' | 'weak' | 'untouched' | 'good';

export interface KnowledgeProgressTreeProps {
  nodes: readonly TaxonomyNode[];
  filter?: KnowledgeTreeFilter;
  defaultFilter?: KnowledgeTreeFilter;
  onFilterChange?: (filter: KnowledgeTreeFilter) => void;
  searchPlaceholder?: string;
  defaultExpandedDepth?: number;
  hideToolbar?: boolean;
  onDrillNode?: (node: TaxonomyNode) => void;
  onOpenKp?: (kpId: string, node: TaxonomyNode) => void;
  selectable?: boolean;
  selectedKpIds?: ReadonlySet<string>;
  onToggleNode?: (node: TaxonomyNode) => void;
  emptyText?: string;
  className?: string;
}

const LEVEL_LABEL: Record<TaxonomyLevel, string> = {
  subject: '科目',
  book: '教材',
  unit: '单元',
  topic: '专题',
  group: '板块',
  kp: '知识点',
};

const FILTER_OPTIONS: Array<{ key: KnowledgeTreeFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'weak', label: '薄弱优先 (<55)' },
  { key: 'untouched', label: '未接触' },
  { key: 'good', label: '已熟练 (≥75)' },
];

function nodeMatchesFilterSelf(node: TaxonomyNode, filter: KnowledgeTreeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'weak') {
    return (node.score !== null && node.score < 55) || node.weakKpCount > 0;
  }
  if (filter === 'untouched') {
    return node.score === null || node.attemptedKpCount < node.totalKpCount;
  }
  // good
  return (node.score !== null && node.score >= 75) || node.masteredKpCount > 0;
}

function filterAndSortTree(
  nodes: readonly TaxonomyNode[],
  filter: KnowledgeTreeFilter,
  query: string,
): { items: TaxonomyNode[]; autoExpandIds: Set<string> } {
  const q = query.trim().toLowerCase();
  const autoExpandIds = new Set<string>();

  const walk = (list: readonly TaxonomyNode[], ancestorMatched: boolean): TaxonomyNode[] => {
    const out: TaxonomyNode[] = [];

    for (const node of list) {
      const labelHit = q.length === 0 || node.label.toLowerCase().includes(q);
      const childAncestorHit = ancestorMatched || (q.length > 0 && labelHit);
      const filteredChildren = walk(node.children, childAncestorHit);

      const matchesQuery = q.length === 0 || labelHit || ancestorMatched || filteredChildren.length > 0;
      const matchesFilter =
        filter === 'all' ||
        nodeMatchesFilterSelf(node, filter) ||
        filteredChildren.length > 0;

      if (!matchesQuery || !matchesFilter) continue;

      if (q.length > 0 && filteredChildren.length > 0) {
        autoExpandIds.add(node.id);
      }

      // If parent matched search directly and has no narrowed children in 'all' mode, preserve full subtree
      const nextChildren =
        node.children.length > 0 && q.length > 0 && labelHit && filter === 'all'
          ? node.children
          : filteredChildren;

      if (node.children.length > 0 && filter === 'weak' && nextChildren.length > 0) {
        autoExpandIds.add(node.id);
      }

      out.push(
        nextChildren === node.children
          ? node
          : { ...node, children: nextChildren },
      );
    }

    if (filter === 'weak') {
      out.sort((a, b) => {
        const wa = a.weakKpCount;
        const wb = b.weakKpCount;
        if (wa !== wb) return wb - wa;
        const sa = a.score ?? 101;
        const sb = b.score ?? 101;
        if (sa !== sb) return sa - sb;
        return a.label.localeCompare(b.label, 'zh-CN');
      });
    }

    return out;
  };

  return { items: walk(nodes, false), autoExpandIds };
}

function collectExpandableIds(nodes: readonly TaxonomyNode[], maxDepth?: number): Set<string> {
  const out = new Set<string>();
  const walk = (list: readonly TaxonomyNode[], depth: number) => {
    for (const n of list) {
      if (n.children.length > 0) {
        if (maxDepth === undefined || depth < maxDepth) {
          out.add(n.id);
          walk(n.children, depth + 1);
        }
      }
    }
  };
  walk(nodes, 0);
  return out;
}

function TriCheckbox({
  kpIds,
  selectedKpIds,
  label,
  onToggle,
}: {
  kpIds: readonly string[];
  selectedKpIds: ReadonlySet<string>;
  label: string;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const selectedCount = kpIds.reduce((n, id) => n + (selectedKpIds.has(id) ? 1 : 0), 0);
  const allSelected = kpIds.length > 0 && selectedCount === kpIds.length;
  const partial = selectedCount > 0 && selectedCount < kpIds.length;

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial;
  }, [partial]);

  return (
    <input
      ref={ref}
      type="checkbox"
      className="kpt-check"
      checked={allSelected}
      disabled={kpIds.length === 0}
      aria-label={`选择${label}`}
      onClick={(e) => e.stopPropagation()}
      onChange={onToggle}
    />
  );
}

function SegmentedScoreBar({ score, compact = false }: { score: number | null; compact?: boolean }) {
  const band = scoreBand(score);
  const meta = SCORE_BAND_META[band];
  const width = score == null ? 0 : Math.max(2, Math.min(100, score));

  return (
    <div
      className={`kpt-meter ${compact ? 'is-compact' : ''} band-${band}`}
      style={{ ['--kpt-band-color' as string]: meta.colorVar }}
      aria-hidden="true"
    >
      <span className="kpt-meter-tick" style={{ left: '35%' }} />
      <span className="kpt-meter-tick" style={{ left: '55%' }} />
      <span className="kpt-meter-tick" style={{ left: '75%' }} />
      <span className="kpt-meter-tick" style={{ left: '90%' }} />
      <span className="kpt-meter-fill" style={{ width: `${width}%` }} />
    </div>
  );
}

export function KnowledgeProgressTree({
  nodes,
  filter: controlledFilter,
  defaultFilter = 'all',
  onFilterChange,
  searchPlaceholder = '搜索教材、单元、专题或知识点…',
  defaultExpandedDepth = 1,
  hideToolbar = false,
  onDrillNode,
  onOpenKp,
  selectable = false,
  selectedKpIds,
  onToggleNode,
  emptyText = '没有匹配的理论知识点节点',
  className = '',
}: KnowledgeProgressTreeProps) {
  const [innerFilter, setInnerFilter] = useState<KnowledgeTreeFilter>(defaultFilter);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    collectExpandableIds(nodes, defaultExpandedDepth),
  );

  const activeFilter = controlledFilter ?? innerFilter;

  const setFilter = (next: KnowledgeTreeFilter) => {
    if (controlledFilter === undefined) setInnerFilter(next);
    onFilterChange?.(next);
  };

  // Sync newly added root ids when nodes prop changes dramatically (e.g. switching subject)
  const rootSignature = useMemo(
    () => nodes.map((n) => n.id).join('|'),
    [nodes],
  );
  useEffect(() => {
    setExpanded((prev) => {
      if (prev.size > 0) {
        const allIds = collectExpandableIds(nodes);
        let kept = 0;
        for (const id of prev) if (allIds.has(id)) kept += 1;
        if (kept > 0) return prev;
      }
      return collectExpandableIds(nodes, defaultExpandedDepth);
    });
  }, [rootSignature, defaultExpandedDepth, nodes]);

  const { items: visibleNodes, autoExpandIds } = useMemo(
    () => filterAndSortTree(nodes, activeFilter, query),
    [nodes, activeFilter, query],
  );

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpanded(collectExpandableIds(visibleNodes));
  };

  const collapseAll = () => {
    setExpanded(new Set());
  };

  const openKp = (kpId: string, node: TaxonomyNode) => {
    if (onOpenKp) {
      onOpenKp(kpId, node);
      return;
    }
    navigate(`/kp/${encodeURIComponent(kpId)}`);
  };

  const renderNode = (node: TaxonomyNode, depth: number) => {
    const isLeaf = node.level === 'kp' || node.children.length === 0;
    const isOpen = !isLeaf && (expanded.has(node.id) || autoExpandIds.has(node.id));
    const band = scoreBand(node.score);
    const meta = SCORE_BAND_META[band];
    const targetKpId = node.kpId ?? (node.level === 'kp' ? node.kpIds[0] : undefined);

    if (isLeaf && node.level === 'kp') {
      return (
        <li key={node.id} className="kpt-item is-leaf">
          <div
            className={`kpt-row kpt-row--kp band-${band}`}
            style={{
              ['--kpt-depth' as string]: depth,
              ['--kpt-band-color' as string]: meta.colorVar,
            }}
          >
            <div className="kpt-row-left">
              {selectable && selectedKpIds && onToggleNode && (
                <TriCheckbox
                  kpIds={node.kpIds}
                  selectedKpIds={selectedKpIds}
                  label={node.label}
                  onToggle={() => onToggleNode(node)}
                />
              )}
              <span className="kpt-leaf-dot" aria-hidden="true" />
              {targetKpId ? (
                <button
                  type="button"
                  className="kpt-leaf-link"
                  onClick={() => openKp(targetKpId, node)}
                  title={`查看「${node.label}」微讲义`}
                >
                  {node.label}
                </button>
              ) : (
                <span className="kpt-leaf-name">{node.label}</span>
              )}
              <span className="kpt-meta-group">
                <span className="kpt-chip mono">{node.questionCount} 题</span>
                {node.paperQuestionCount > 0 && (
                  <span className="kpt-chip kpt-chip--paper mono">
                    真题 {node.paperQuestionCount}
                  </span>
                )}
              </span>
            </div>

            <div className="kpt-row-right">
              <div className="kpt-score-box">
                <SegmentedScoreBar score={node.score} compact />
                <span className="kpt-score-num mono">
                  {node.score === null ? '—' : node.score}
                </span>
                <span className={`kpt-band-badge band-${band}`}>{meta.label}</span>
              </div>
              <div className="kpt-actions">
                {targetKpId && (
                  <button
                    type="button"
                    className="kpt-btn-ghost"
                    onClick={() => openKp(targetKpId, node)}
                    title="打开微讲义"
                  >
                    讲义
                  </button>
                )}
                {onDrillNode && node.questionCount > 0 && (
                  <button
                    type="button"
                    className="kpt-btn-drill"
                    onClick={() => onDrillNode(node)}
                  >
                    快刷
                  </button>
                )}
              </div>
            </div>
          </div>
        </li>
      );
    }

    return (
      <li key={node.id} className={`kpt-item level-${node.level} ${isOpen ? 'is-open' : ''}`}>
        <div
          className={`kpt-row kpt-row--branch kpt-row--${node.level} band-${band}`}
          style={{
            ['--kpt-depth' as string]: depth,
            ['--kpt-band-color' as string]: meta.colorVar,
          }}
          onClick={() => {
            if (node.children.length > 0) toggleExpand(node.id);
          }}
        >
          <div className="kpt-row-left">
            {node.children.length > 0 ? (
              <button
                type="button"
                className="kpt-caret"
                aria-expanded={isOpen}
                aria-label={`${isOpen ? '收起' : '展开'}${node.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(node.id);
                }}
              >
                <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={15} />
              </button>
            ) : (
              <span className="kpt-caret-spacer" />
            )}
            {selectable && selectedKpIds && onToggleNode && (
              <TriCheckbox
                kpIds={node.kpIds}
                selectedKpIds={selectedKpIds}
                label={node.label}
                onToggle={() => onToggleNode(node)}
              />
            )}
            <span className={`kpt-level-badge level-${node.level}`}>
              {LEVEL_LABEL[node.level]}
            </span>
            <span className="kpt-branch-title">{node.label}</span>
            <span className="kpt-meta-group">
              <span className="kpt-chip mono">
                已测 {node.attemptedKpCount}/{node.totalKpCount}
              </span>
              <span className="kpt-chip mono">{node.questionCount} 题</span>
              {node.paperQuestionCount > 0 && (
                <span className="kpt-chip kpt-chip--paper mono">
                  真题 {node.paperQuestionCount}
                </span>
              )}
              {node.weakKpCount > 0 && (
                <span className="kpt-chip kpt-chip--weak mono">弱 {node.weakKpCount}</span>
              )}
            </span>
          </div>

          <div className="kpt-row-right">
            <div className="kpt-score-box">
              <SegmentedScoreBar score={node.score} />
              <span className="kpt-score-num mono">
                {node.score === null ? '—' : node.score}
              </span>
              <span className={`kpt-band-badge band-${band}`}>{meta.label}</span>
            </div>
            {onDrillNode && node.questionCount > 0 && (
              <button
                type="button"
                className="kpt-btn-drill"
                onClick={(e) => {
                  e.stopPropagation();
                  onDrillNode(node);
                }}
              >
                <Icon name="play" size={11} filled />
                <span>专项快刷</span>
              </button>
            )}
          </div>
        </div>

        {isOpen && node.children.length > 0 && (
          <ul className="kpt-children" role="group">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className={`kpt-root ${className}`}>
      {!hideToolbar && (
        <div className="kpt-toolbar">
          <div className="kpt-filters" role="tablist" aria-label="进度筛选">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={activeFilter === opt.key}
                className={`kpt-filter-chip ${activeFilter === opt.key ? 'is-active' : ''}`}
                onClick={() => setFilter(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="kpt-tools-right">
            <label className="kpt-search">
              <Icon name="search" size={14} className="kpt-search-icon" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
              {query && (
                <button
                  type="button"
                  className="kpt-search-clear"
                  aria-label="清空搜索"
                  onClick={() => setQuery('')}
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </label>
            <div className="kpt-fold-btns">
              <button type="button" className="kpt-fold-btn" onClick={expandAll}>
                展开全部
              </button>
              <button type="button" className="kpt-fold-btn" onClick={collapseAll}>
                收起全部
              </button>
            </div>
          </div>
        </div>
      )}

      {visibleNodes.length === 0 ? (
        <div className="kpt-empty">
          <Icon name="compass" size={20} />
          <span>{emptyText}</span>
        </div>
      ) : (
        <ul className="kpt-tree" role="tree" aria-label="理论知识进度树">
          {visibleNodes.map((n) => renderNode(n, 0))}
        </ul>
      )}
    </div>
  );
}
