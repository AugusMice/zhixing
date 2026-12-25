export function RouteLoading({ label = '正在加载页面…' }: { label?: string }) {
  return (
    <div className="route-loading-view" role="status" aria-live="polite">
      <div className="route-loading-card">
        <div className="route-loading-spinner" aria-hidden="true">
          <span className="route-loading-ring" />
          <span className="route-loading-core" />
        </div>
        <strong className="route-loading-title">{label}</strong>
        <div className="route-loading-skeletons" aria-hidden="true">
          <span className="route-loading-skel route-loading-skel--lg" />
          <span className="route-loading-skel route-loading-skel--md" />
          <span className="route-loading-skel route-loading-skel--sm" />
        </div>
      </div>
    </div>
  );
}
