# 场景过渡动画建议

> 目标：在观测站场景切换时，给用户平滑、无割裂感的视觉体验。
> 当前状态：`ObservatoryViewport` 已支持 WebGL2 失败时的静态背景降级；`Home.tsx` 有加载遮罩。

---

## 基础原则

- **动画时长 400~600ms**：太快显得仓促，太长影响效率。观测站场景切换建议 500ms。
- **优先使用 CSS transition**：硬件加速，比 JS 动画更省电，配合 `prefers-reduced-motion` 可禁用。
- **保持 z-index 层级**：新场景在上，旧场景在下，通过透明度或位移过渡。

---

## 方案 A：渐入渐出（Fade In/Out）

**一句话**：当前场景淡出 → 新场景淡入，最稳妥的方案。

### 实现要点

```css
/* 旧场景：淡出 */
.obs-scene {
  opacity: 1;
  transition: opacity 0.5s ease;
}
.obs-scene.fade-out {
  opacity: 0;
  pointer-events: none;
}

/* 新场景：初始不可见，淡入 */
.obs-scene.fade-in {
  opacity: 0;
}
.obs-scene.fade-in.active {
  opacity: 1;
}
```

```tsx
// Home.tsx 场景切换伪代码
const [currentScene, setCurrentScene] = useState<'home' | 'planet' | 'star' | 'knowledge'>('home');

const switchScene = useCallback((newScene: string) => {
  // 1. 触发当前场景淡出
  setFadingScene(currentScene);

  // 2. 等 500ms 后切换数据，新场景从 opacity=0 开始淡入
  setTimeout(() => {
    setCurrentScene(newScene);
    setFadingScene(null);
  }, 500);
}, [currentScene]);
```

### 优点
- 实现成本最低：只需两组 CSS 类。
- 无视觉闪烁：透明度过渡对浏览器优化友好。

### 缺点
- 两次透明度变化可能略显单调；适合短时间切换（3~5 秒内）。

---

## 方案 B：场景混合（Scene Blend）

**一句话**：新旧场景同时可见，通过遮罩或视差制造纵深感。

### 实现要点

#### 选项 B1：视差滚动（Parallax）
新场景在背景层，旧场景在前景层，按比例移动：

```css
.obs-scene-background {
  transform: translateX(0);
  transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.obs-scene-foreground {
  transform: translateX(0);
  transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* 向右切换：前景右移，背景左移 */
.scene-right .obs-scene-foreground { transform: translateX(20%); }
.scene-right .obs-scene-background { transform: translateX(-15%); }
```

#### 选项 B2：遮罩擦除（Mask Wipe）
新场景先被遮罩覆盖，遮罩动画移开露出新内容：

```css
.obs-blend-overlay {
  position: absolute;
  inset: 0;
  background: var(--obs-dark-blue);
  transition: transform 0.5s ease;
  transform: scaleX(1);
  transform-origin: left;
}
.obs-blend-overlay.wipe {
  transform: scaleX(0);
}
```

### 优点
- 视觉层次丰富，有「穿越」感，契合观测站的太空主题。
- 可与 WebGL 场景结合（背景星图缓慢移动）。

### 缺点
- 需要额外 DOM 容器和 JS 控制类名切换。
- 若场景内容复杂，可能显得拥挤。

---

## 方案 C：UI 动画（UI-Driven Transition）

**一句话**：不动场景本身，用悬浮 UI 元素过渡（如旋转的星环、展开的菜单）。

### 实现要点

#### 选项 C1：旋转星环遮挡
在场景切换时，中央出现旋转的星环遮罩，结束后隐藏：

```css
.obs-transition-ring {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.obs-transition-ring.active {
  opacity: 1;
}
.obs-transition-ring::before {
  content: '';
  width: 300px;
  height: 300px;
  border-radius: 50%;
  border: 2px solid rgba(216, 184, 132, 0.4);
  box-shadow: 0 0 24px rgba(216, 184, 132, 0.1);
  animation: obs-spin 2s linear infinite;
}
@keyframes obs-spin {
  from { transform: rotate(0deg) scale(0.8); opacity: 0.8; }
  50% { transform: rotate(180deg) scale(1.1); opacity: 1; }
  to { transform: rotate(360deg) scale(0.8); opacity: 0.8; }
}
```

#### 选项 C2：折叠面板展开
点击切换按钮时，当前面板收缩成图标，新面板从图标位置展开：

```tsx
// 使用 react-spring 或 framer-motion 的 3D flip
<spring.div
  style={{
    rotateY: sceneSwitching ? 90 : 0,
    opacity: sceneSwitching ? 0.5 : 1,
  }}
>
  {currentSceneContent}
</spring.div>
```

### 优点
- 场景内容零抖动，适合 WebGL 实时渲染。
- 动画元素独立，可定制主题色（当前用 `--obs-brass` 金色）。

### 缺点
- 需额外状态管理（`sceneSwitching`）。
- 若动画与 WebGL 内容重叠，需谨慎处理 z-index。

---

## 推荐组合：A + C

**理由**：
1. 基础淡入淡出保证功能可靠（A）。
2. 用旋转星环或菜单展开作为「强化反馈」（C），提升观测站专属感。
3. 配合 `prefers-reduced-motion`，为敏感用户提供降级体验。

### 伪代码参考

```tsx
const [scene, setScene] = useState('home');
const [isSwitching, setIsSwitching] = useState(false);

const switchScene = useCallback((newScene: string) => {
  if (scene === newScene) return;

  setIsSwitching(true);

  // 先淡出当前场景（CSS）
  document.body.classList.add('scene-fading');

  setTimeout(() => {
    setScene(newScene);

    // 新场景初始透明度 0
    setTimeout(() => {
      document.body.classList.remove('scene-fading');
      document.body.classList.add(`scene-${newScene}`);
      setIsSwitching(false);
    }, 50);
  }, 450);
}, [scene]);
```

```css
/* body 上加状态类 */
body.scene-fading .obs-scene { opacity: 0; transition: opacity 0.45s ease; }
body.scene-home .obs-scene { opacity: 1; }
body.scene-planet .obs-scene { opacity: 1; }

/* 过渡遮罩（可选） */
body.scene-fading .obs-transition-ring.active { opacity: 1; }
```

---

## 已实现部分的边界

- `Home.tsx` 加载遮罩（`.obs-loading-overlay`）已支持淡出动画。
- `ObservatoryViewport.tsx` WebGL2 失败时有 3 秒超时降级。
- 未实现：场景间切换动画、UI 动画遮罩、视差效果。

---

## 下一步行动项

1. **选一个方案**：推荐先试「方案 A：渐入渐出」，2 小时内可落地。
2. **加 media query**：在 CSS 里加 `@media (prefers-reduced-motion: reduce)`，禁用所有动画。
3. **加测试路径**：在观测站按 `R` 键快速切换场景，验证动画流畅度。
