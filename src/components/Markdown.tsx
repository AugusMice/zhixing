import { memo, useEffect, useMemo, useState } from 'react';
import { renderMarkdown, preloadKatex, type Katex } from '../lib/markdown';

export const Markdown = memo(function Markdown({
  text,
  source,
  inline = false,
  className = '',
}: {
  text?: string;
  source?: string;
  inline?: boolean;
  className?: string;
}) {
  const raw = text ?? source ?? '';
  // KaTeX 按需加载：就绪前先用降级渲染，就绪后补渲染公式
  const [katex, setKatex] = useState<Katex | null>(null);
  useEffect(() => {
    if (!raw.includes('$')) return;
    let alive = true;
    void preloadKatex().then((k) => {
      if (alive) setKatex(k);
    });
    return () => {
      alive = false;
    };
  }, [raw]);

  const html = useMemo(() => renderMarkdown(raw, katex), [raw, katex]);
  const cls = `md ${inline ? 'md--inline' : ''} ${className}`.trim();
  if (inline) {
    return <span className={cls} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <div className={cls} dangerouslySetInnerHTML={{ __html: html }} />;
});
