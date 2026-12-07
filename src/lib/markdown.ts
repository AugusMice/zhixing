import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

const PLACEHOLDER = /@@MATH(\d+)@@/g;

type Katex = typeof import('katex').default;

let katexPromise: Promise<Katex> | null = null;

/** KaTeX 只在出现公式时按需加载（JS + 样式），避免拖累首屏 */
function loadKatex(): Promise<Katex> {
  katexPromise ??= Promise.all([
    import('katex'),
    import('katex/dist/katex.min.css'),
  ]).then(([mod]) => mod.default);
  return katexPromise;
}

function renderTex(katex: Katex, tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return tex;
  }
}

function compose(source: string, katex: Katex | null): string {
  const maths: string[] = [];
  const stash = (tex: string, display: boolean): string => {
    if (!katex) return `$${tex}$`;
    const i = maths.length;
    maths.push(renderTex(katex, tex.trim(), display));
    return `@@MATH${i}@@`;
  };

  let text = source.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => stash(tex, true));
  text = text.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_m, tex: string) => stash(tex, false));

  const html = marked.parse(text, { async: false }) as string;
  return html.replace(PLACEHOLDER, (_m, i: string) => maths[Number(i)] ?? '');
}

/**
 * 先把 $...$ / $$...$$ 抽成占位符，交给 KaTeX 渲染；
 * 再走 Markdown。这样公式里的下划线、星号不会被 Markdown 吃掉。
 *
 * 首次遇到公式时返回不含公式的降级 HTML，KaTeX 加载完成后调用方会重新渲染。
 */
export function renderMarkdown(source: string, katex: Katex | null = null): string {
  if (!source) return '';
  return compose(source, katex);
}

/** 预加载 KaTeX 并在就绪后返回，供 Markdown 组件首帧后补渲染公式 */
export function preloadKatex(): Promise<Katex> {
  return loadKatex();
}

export function hasMath(source: string): boolean {
  return /\$[^$]+\$/.test(source);
}

/** 组件用：同步返回最佳 HTML，同时确保 KaTeX 已加载 */
export function renderMarkdownWithKatex(
  source: string,
  onReady: (katex: Katex) => void,
): string {
  if (!source) return '';
  if (!hasMath(source)) return compose(source, null);
  let katex: Katex | null = null;
  // katexPromise 完成前用降级渲染
  void loadKatex().then((k) => {
    onReady(k);
  });
  return compose(source, katex);
}

export type { Katex };
