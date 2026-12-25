import { useEffect, useRef, useState, Suspense, lazy, type TouchEvent as ReactTouchEvent } from 'react';
import { useHashRoute, navigate } from './lib/router';
import { BottomNav } from './components/BottomNav';
import { TopBar } from './components/TopBar';
import { LoadingScreen } from './components/LoadingScreen';
import { RouteLoading } from './components/RouteLoading';
import { Scratchpad } from './components/Scratchpad';
import { DebugInspector } from './components/DebugInspector';
import { OnboardingGuide } from './components/OnboardingGuide';

// 非首页路由按需加载：把视图代码与课文等重数据切出主 chunk
const Home = lazy(() => import('./views/Home').then((m) => ({ default: m.Home })));
const Subjects = lazy(() => import('./views/Subjects').then((m) => ({ default: m.Subjects })));
const SubjectDetail = lazy(() =>
  import('./views/SubjectDetail').then((m) => ({ default: m.SubjectDetail })),
);
const KpDetail = lazy(() => import('./views/KpDetail').then((m) => ({ default: m.KpDetail })));
const StarMapView = lazy(() =>
  import('./views/StarMap').then((m) => ({ default: m.StarMapView })),
);
const SessionView = lazy(() => import('./views/Session').then((m) => ({ default: m.SessionView })));
const WrongBook = lazy(() => import('./views/WrongBook').then((m) => ({ default: m.WrongBook })));
const Stats = lazy(() => import('./views/Stats').then((m) => ({ default: m.Stats })));
const Advisor = lazy(() => import('./views/Advisor').then((m) => ({ default: m.Advisor })));
const Settings = lazy(() => import('./views/Settings').then((m) => ({ default: m.Settings })));
const PaperPreview = lazy(() =>
  import('./views/PaperPreview').then((m) => ({ default: m.PaperPreview })),
);
const PaperExam = lazy(() => import('./views/PaperExam').then((m) => ({ default: m.PaperExam })));
const PaperResult = lazy(() =>
  import('./views/PaperResult').then((m) => ({ default: m.PaperResult })),
);
const PaperImport = lazy(() =>
  import('./views/PaperImport').then((m) => ({ default: m.PaperImport })),
);
const PaperHub = lazy(() => import('./views/PaperHub'));
const QuickDrill = lazy(() =>
  import('./views/QuickDrill').then((m) => ({ default: m.QuickDrill })),
);
const TextList = lazy(() => import('./views/TextList').then((m) => ({ default: m.TextList })));
const TextDetail = lazy(() =>
  import('./views/TextDetail').then((m) => ({ default: m.TextDetail })),
);
const BattleView = lazy(() => import('./game/Battle').then((m) => ({ default: m.BattleView })));
const PortholeDebug = lazy(() =>
  import('./views/PortholeDebug').then((m) => ({ default: m.PortholeDebug })),
);

const TAB_ROUTES = new Set(['/', '/subjects', '/wrong', '/stats', '/settings']);
const FULL_ROUTES = new Set(['/session']);
const TAB_ORDER = ['/', '/subjects', '/wrong', '/stats', '/settings'];

function NotFound() {
  return (
    <div className="view">
      <div className="empty">
        <h3>页面不存在</h3>
        <p>当前路径没有对应内容，请返回首页。</p>
        <button className="btn btn--primary" onClick={() => { window.location.hash = '/'; }}>
          返回首页
        </button>
      </div>
    </div>
  );
}

export function App() {
  const { path, query, segments } = useHashRoute();
  const touchRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const [loadingComplete, setLoadingComplete] = useState(false);
  const [routeSwitching, setRouteSwitching] = useState(false);
  const prevPathRef = useRef(path);
  const isHome = path === '/';
  // 首次进入后常驻挂载，避免来回切换时反复销毁 / 重建 WebGL 舷窗
  const [homeMounted, setHomeMounted] = useState(isHome);
  if (isHome && !homeMounted) setHomeMounted(true);

  // Listen for canvas ready event to start fade out
  useEffect(() => {
    const handleCanvasReady = () => {
      setLoadingComplete(true);
    };
    window.addEventListener('obs:canvas-ready', handleCanvasReady);
    return () => {
      window.removeEventListener('obs:canvas-ready', handleCanvasReady);
    };
  }, []);

  // 兜底：WebGL 初始化失败、深链进入非首页等情况下 5s 后强制收起加载遮罩。
  // 首页只在初始路由上挂载（离开后不再重建），所以深链直达其他页时不等待舷窗。
  useEffect(() => {
    if (!homeMounted) setLoadingComplete(true);
    const t = window.setTimeout(() => setLoadingComplete(true), 5000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 一旦切离首页，之后就不再需要舷窗加载遮罩
  useEffect(() => {
    if (!isHome) setLoadingComplete(true);
  }, [isHome]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (prevPathRef.current === path) return;
    prevPathRef.current = path;
    setRouteSwitching(true);
    const t = window.setTimeout(() => setRouteSwitching(false), 320);
    return () => window.clearTimeout(t);
  }, [path]);

  // 鼠标侧键（3=后退，4=前进）与 Alt+←/→
  useEffect(() => {
    let last = 0;
    const go = (dir: -1 | 1) => {
      const now = Date.now();
      if (now - last < 280) return;
      last = now;
      if (dir < 0) window.history.back();
      else window.history.forward();
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      go(e.button === 3 ? -1 : 1);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      }
    };
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const tabIndex = TAB_ORDER.indexOf(path);
  const swipeTo = (delta: number) => {
    if (tabIndex < 0) return;
    const next = TAB_ORDER[tabIndex + delta];
    if (next) navigate(next);
  };

  const onTouchStart = (e: ReactTouchEvent) => {
    if (!TAB_ROUTES.has(path)) return;
    const target = e.target as HTMLElement;
    if (
      target.closest(
        '[data-no-swipe], .subject-scroller, .kmap, .chips, .seg, .sheet, .drawer, input, textarea, select',
      )
    ) {
      touchRef.current.active = false;
      return;
    }
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY, active: true };
  };

  const onTouchEnd = (e: ReactTouchEvent) => {
    if (!touchRef.current.active) return;
    touchRef.current.active = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchRef.current.x;
    const dy = t.clientY - touchRef.current.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    swipeTo(dx < 0 ? 1 : -1);
  };

  let page = <NotFound />;
  if (path === '/subjects') page = <Subjects />;
  else if (path === '/star')
    page = (
      <StarMapView
        initialSubjectId={query.get('subject') ?? undefined}
        focusId={query.get('focus') ?? undefined}
      />
    );
  else if (path === '/wrong') page = <WrongBook />;
  else if (path === '/stats') page = <Stats />;
  else if (path === '/advisor') page = <Advisor />;
  else if (path === '/settings') page = <Settings query={query} />;
  else if (path === '/session') page = <SessionView />;
  else if (path === '/drill') page = <QuickDrill query={query} />;
  else if (path === '/papers') page = <PaperHub />;
  else if (path === '/paper-import') page = <PaperImport />;
  else if (path === '/battle') page = <BattleView />;
  else if (path === '/texts') page = <TextList />;
  else if (path === '/porthole-debug') page = <PortholeDebug />;
  else if (segments[0] === 'text' && segments[1])
    page = <TextDetail textId={segments[1]} />;
  else if (segments[0] === 'paper' && segments[1]) {
    const mode = segments[2];
    page =
      mode === 'take' ? (
        <PaperExam paperId={segments[1]} />
      ) : mode === 'result' ? (
        <PaperResult paperId={segments[1]} />
      ) : (
        <PaperPreview paperId={segments[1]} />
      );
  }
  else if (segments[0] === 'subject' && segments[1])
    page = <SubjectDetail subjectId={segments[1]} />;
  else if (segments[0] === 'kp' && segments[1]) page = <KpDetail kpId={segments[1]} />;

  const showNav = TAB_ROUTES.has(path);
  const full = FULL_ROUTES.has(path);
  // 统一全站顶栏：首页、勘探、设置等所有主壳层视图共享同一顶栏，始终存在并保持一致；
  // 仅专注刷题（/session）保持全屏无干扰，首页进入「全屏模式」时由 body.obs-ui-hidden 临时隐藏顶栏。
  const showTopBar = !full;
  // 考试页（/paper/:id/take）底部有固定操作栏（上一题 / 答题卡 / 下一题·交卷），
  // 草稿板启动按钮与悬浮窗需抬到操作栏上方，避免遮挡「下一题/交卷」。
  const examRoute = segments[0] === 'paper' && segments[2] === 'take';

  return (
    <div
      className={`app ${full ? 'app--full' : 'app--shell'} ${showNav ? 'app--tabbed' : ''} ${examRoute ? 'app--exam' : ''}`}
      data-route={path}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="app-stage">
        <LoadingScreen visible={!loadingComplete} />
        {showTopBar && <TopBar path={path} />}
        {routeSwitching && (
          <div
            className={`route-progress-bar${showTopBar ? ' route-progress-bar--below-topbar' : ''}`}
            role="progressbar"
            aria-label="页面切换中"
          />
        )}
        {/* 观测大厅常驻挂载：切走时只隐藏并暂停渲染，返回时无需重建 WebGL / 重编着色器 */}
        {homeMounted && (
          <div
            className={`route-shell route-shell--home ${isHome ? 'is-active' : 'is-ghost'}`}
            aria-hidden={!isHome}
          >
            <Suspense fallback={<RouteLoading label="正在加载首页…" />}>
              <Home active={isHome} />
            </Suspense>
          </div>
        )}
        {path !== '/' && (
          <div
            className="route-shell route-shell--sub"
            key={path === '/settings' ? '/settings' : `${path}?${query.toString()}`}
          >
            <Suspense fallback={<RouteLoading label="正在加载页面…" />}>{page}</Suspense>
          </div>
        )}
      </div>
      {showNav && <BottomNav active={path} />}
      {/* 全站悬浮实时调试与溯源仪：由设置开关控制，Alt+I 展开/收起 */}
      <DebugInspector path={path} segments={segments} hasTopBar={showTopBar} />
      {/* 全站标配悬浮草稿板：悬浮 / 停靠 / 透明叠层三形态，Alt+D 开合 */}
      {!isHome && <Scratchpad hasTopBar={showTopBar} />}
      {/* 持久跨页新手教程与备考启航清单 */}
      <OnboardingGuide path={path} ready={loadingComplete} />
    </div>
  );
}
