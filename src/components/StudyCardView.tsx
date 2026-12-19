import type { ReactNode } from 'react';
import { navigate } from '../lib/router';
import type { StudyCard, StudyConfusion, StudyFormula, StudyLink } from '../types';
import { Icon } from './Icon';
import { Markdown } from './Markdown';
import '../styles-studycard.css';

export type StudyCardMode = 'full' | 'compact';

export interface StudyCardViewProps {
  card: StudyCard;
  /** 所属知识点名称，仅用于卡片眉标 */
  kpName?: string;
  /** full：知识点详情 / 理论弹层；compact：刷题前置 / 解析对照折叠态 */
  mode?: StudyCardMode;
  className?: string;
}

const KIND_LABEL: Record<StudyCard['kind'], string> = {
  concept: '概念辨析',
  math_physics: '公式边界',
  chemistry: '化学边界',
};

function BlockTitle({ icon, children }: { icon: 'book' | 'target' | 'compass' | 'flame' | 'sparkles' | 'timer'; children: ReactNode }) {
  return (
    <h4 className="studycard-block-title">
      <Icon name={icon} size={13} />
      <span>{children}</span>
    </h4>
  );
}

function FormulaItem({ item, index }: { item: StudyFormula; index: number }) {
  return (
    <div className="studycard-formula">
      <div className="studycard-formula-head">
        <span className="studycard-formula-no mono">{String(index + 1).padStart(2, '0')}</span>
        <div className="studycard-formula-expr">
          <Markdown source={item.expr} />
        </div>
      </div>
      <div className="studycard-formula-cond">
        <span className="studycard-field-tag">适用 · 生死边界</span>
        <div className="studycard-field-body">
          <Markdown source={item.condition} />
        </div>
      </div>
      {item.pitfall && (
        <div className="studycard-formula-pitfall">
          <span className="studycard-field-tag studycard-field-tag--warn">易错警示</span>
          <div className="studycard-field-body">
            <Markdown source={item.pitfall} />
          </div>
        </div>
      )}
    </div>
  );
}

function ConfusionItem({ item, index }: { item: StudyConfusion; index: number }) {
  return (
    <div className="studycard-confusion">
      <div className="studycard-confusion-pair">
        <div className="studycard-confusion-side studycard-confusion-side--a">
          <span className="studycard-side-tag mono">A</span>
          <div className="studycard-side-text">
            <Markdown source={item.a} />
          </div>
        </div>
        <span className="studycard-vs mono">VS</span>
        <div className="studycard-confusion-side studycard-confusion-side--b">
          <span className="studycard-side-tag studycard-side-tag--b mono">B</span>
          <div className="studycard-side-text">
            <Markdown source={item.b} />
          </div>
        </div>
      </div>
      <div className="studycard-confusion-diff">
        <span className="studycard-field-tag">一句话区别</span>
        <div className="studycard-field-body">
          <Markdown source={item.diff} />
        </div>
      </div>
      <span className="studycard-confusion-no mono">{String(index + 1).padStart(2, '0')}</span>
    </div>
  );
}

function LinkCapsule({ item }: { item: StudyLink }) {
  const inner = (
    <>
      <span className="studycard-link-label">
        <Markdown source={item.label} inline />
      </span>
      <span className="studycard-link-why">
        <Markdown source={item.why} inline />
      </span>
      {item.targetKpId && <Icon name="chevron-right" size={12} />}
    </>
  );
  if (!item.targetKpId) {
    return <div className="studycard-link studycard-link--static">{inner}</div>;
  }
  return (
    <button
      type="button"
      className="studycard-link studycard-link--go"
      onClick={() => navigate(`/kp/${item.targetKpId}`)}
      title="打开这个知识点"
    >
      {inner}
    </button>
  );
}

/**
 * 微讲义卡片：同一份 StudyCard 数据渲染两种模板
 * - 数理化（math_physics / chemistry）：公式边界 → 起手式 → 计算雷区 → 口诀
 * - 概念（concept）：易混辨析 → 陷阱词 → 板块脉络 → 口诀
 * 渲染时按「数据是否存在」决定分块，kind 只影响眉标与默认顺序。
 */
export function StudyCardView({ card, kpName, mode = 'full', className = '' }: StudyCardViewProps) {
  const formulas = card.formulas ?? [];
  const steps = card.steps ?? [];
  const calcTraps = card.calcTraps ?? [];
  const confusions = card.confusions ?? [];
  const traps = card.traps ?? [];
  const links = card.links ?? [];
  const isFormulaKind = card.kind === 'math_physics' || card.kind === 'chemistry';

  const formulaBlocks = (
    <>
      {formulas.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="book">核心公式与生死边界</BlockTitle>
          <div className="studycard-formulas">
            {formulas.map((f, i) => (
              <FormulaItem key={`${i}-${f.expr.slice(0, 24)}`} item={f} index={i} />
            ))}
          </div>
        </section>
      )}
      {steps.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="target">题型起手式</BlockTitle>
          <ol className="studycard-steps">
            {steps.map((s, i) => (
              <li key={`${i}-${s.slice(0, 24)}`} className="studycard-step">
                <span className="studycard-step-no mono">{String(i + 1).padStart(2, '0')}</span>
                <div className="studycard-step-text">
                  <Markdown source={s} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      {calcTraps.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="flame">计算易爆点预警</BlockTitle>
          <ul className="studycard-traps studycard-traps--calc">
            {calcTraps.map((t, i) => (
              <li key={`${i}-${t.slice(0, 24)}`} className="studycard-trap-item">
                <span className="studycard-trap-bullet" aria-hidden="true" />
                <div className="studycard-trap-text">
                  <Markdown source={t} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );

  const conceptBlocks = (
    <>
      {confusions.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="book">高考易混辨析</BlockTitle>
          <div className="studycard-confusions">
            {confusions.map((c, i) => (
              <ConfusionItem key={`${i}-${c.a.slice(0, 16)}`} item={c} index={i} />
            ))}
          </div>
        </section>
      )}
      {traps.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="flame">高频陷阱词 · 秒杀词</BlockTitle>
          <div className="studycard-traps studycard-traps--chips">
            {traps.map((t, i) => (
              <span key={`${i}-${t.slice(0, 24)}`} className="studycard-chip">
                <Markdown source={t} inline />
              </span>
            ))}
          </div>
        </section>
      )}
      {links.length > 0 && (
        <section className="studycard-block">
          <BlockTitle icon="compass">板块联系脉络</BlockTitle>
          <div className="studycard-links">
            {links.map((l, i) => (
              <LinkCapsule key={`${i}-${l.label}`} item={l} />
            ))}
          </div>
        </section>
      )}
    </>
  );

  return (
    <div
      className={`studycard studycard--${mode} studycard--${card.kind} ${className}`.trim()}
      data-kind={card.kind}
      data-mode={mode}
    >
      <div className="studycard-top">
        <span className="studycard-badge">
          <span className="studycard-badge-dot" aria-hidden="true" />
          微讲义 · {KIND_LABEL[card.kind]}
        </span>
        {kpName && <span className="studycard-kp">{kpName}</span>}
      </div>

      {card.essence.length > 0 && (
        <div className="studycard-essence">
          <span className="studycard-essence-tag">
            <Icon name="sparkles" size={12} />
            一句话本质
          </span>
          <div className="studycard-essence-text">
            <Markdown source={card.essence} />
          </div>
        </div>
      )}

      <div className="studycard-body">
        {isFormulaKind ? (
          <>
            {formulaBlocks}
            {conceptBlocks}
          </>
        ) : (
          <>
            {conceptBlocks}
            {formulaBlocks}
          </>
        )}
      </div>

      {card.microTip && (
        <div className="studycard-microtip">
          <span className="studycard-microtip-tag">
            <Icon name="timer" size={12} />
            5 秒口诀
          </span>
          <div className="studycard-microtip-text">
            <Markdown source={card.microTip} />
          </div>
        </div>
      )}
    </div>
  );
}
