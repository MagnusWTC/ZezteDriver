import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronsDown, ChevronUp, Clock, Eye, Lock, Search, Star, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { CAPSEMS } from '../data/capsems';
import { getCapsemThumbnailUrl } from '../three/capsemTextures';
import type { CapsemCategory, CapsemItem } from '../types/driver';
import { isFreeTrialCapsem } from '../utils/bilibiliToy';
import { haptics } from '../utils/haptics';
import { clientToStagePoint } from '../utils/orientation';

interface CapsemDrawerProps {
  isCompact: boolean;
  forcedLandscape?: boolean;
  lowEndMode?: boolean;
  hintsEnabled?: boolean;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  activeCapsemId: string | null;
  favorites: string[];
  recentIds: string[];
  followLocked?: boolean;
  onToggleFavorite: (id: string) => void;
  onSelectCapsem: (capsem: CapsemItem) => void;
  onSwipeInsertCapsem: (capsem: CapsemItem, releaseX: number, releaseY: number) => void;
  onDragCapsemStateChange?: (drag: { capsem: CapsemItem; ready: boolean } | null) => void;
  onInspectCapsem: (capsem: CapsemItem) => void;
}

const CATEGORIES: { id: 'all' | CapsemCategory; label: string }[] = [
  { id: 'all', label: `全部 (${CAPSEMS.length})` },
  { id: 'physicam', label: '物理' },
  { id: 'technolom', label: '科技' },
  { id: 'esprim', label: '精神' },
  { id: 'paradigm', label: '范式' },
  { id: 'upgrade', label: '强化·最终' },
  { id: 'rival', label: '暗黑·敌役' },
  { id: 'legend', label: '传说骑士' },
];

export const CapsemDrawer: React.FC<CapsemDrawerProps> = ({
  isCompact,
  forcedLandscape = false,
  lowEndMode = false,
  hintsEnabled = true,
  isOpen,
  onToggleOpen,
  activeCapsemId,
  favorites,
  recentIds,
  followLocked = false,
  onToggleFavorite,
  onSelectCapsem,
  onSwipeInsertCapsem,
  onDragCapsemStateChange,
  onInspectCapsem,
}) => {
  const [category, setCategory] = useState<'all' | CapsemCategory>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyRecent, setOnlyRecent] = useState(false);
  const [query, setQuery] = useState('');
  const [lowEndThumbs, setLowEndThumbs] = useState<Record<string, string>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const filterRowRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const inertiaRafRef = useRef(0);

  // Global touch swipe-up insertion state (works on phones, tablets, touch laptops!)
  const [dragGhost, setDragGhost] = useState<{
    capsem: CapsemItem;
    x: number;
    y: number;
    ready: boolean;
  } | null>(null);

  const [dragCloseOffsetY, setDragCloseOffsetY] = useState(0);

  const touchStateRef = useRef<{
    active: boolean;
    scrollTarget: HTMLDivElement | null;
    capsem: CapsemItem | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    lockedAxis: 'none' | 'x' | 'up' | 'down';
    currentX: number;
    currentY: number;
    scrolled: boolean;
  }>({
    active: false,
    scrollTarget: null,
    capsem: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    lockedAxis: 'none',
    currentX: 0,
    currentY: 0,
    scrolled: false,
  });

  useEffect(() => {
    const cancelInertia = () => {
      if (inertiaRafRef.current) {
        window.cancelAnimationFrame(inertiaRafRef.current);
        inertiaRafRef.current = 0;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = touchStateRef.current;
      if (!st.active || e.touches.length === 0) return;
      const t = e.touches[0];
      const pt = clientToStagePoint(t.clientX, t.clientY, forcedLandscape);
      const dx = pt.x - st.startX;
      const dy = pt.y - st.startY;

      if (st.lockedAxis === 'none') {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 10) {
          if (Math.abs(dx) >= Math.abs(dy)) {
            st.lockedAxis = 'x';
            st.lastX = pt.x;
            st.lastTime = performance.now();
            st.velocityX = 0;
          } else if (st.capsem && dy < -10) {
            st.lockedAxis = 'up';
          } else if (st.capsem && isCompact && isOpen && dy > 12) {
            st.lockedAxis = 'down';
          } else {
            st.active = false;
            st.capsem = null;
            st.scrollTarget = null;
            return;
          }
        } else {
          return;
        }
      }

      if (st.lockedAxis === 'x') {
        // In CSS 90° forced-landscape mode, native horizontal scroll & touch-action: pan-x break
        // on mobile WebViews because physical finger motion is along the Y axis. Drive scrollLeft directly.
        if (forcedLandscape && st.scrollTarget) {
          e.preventDefault();
          const now = performance.now();
          const stepDx = pt.x - st.lastX;
          const dt = Math.max(now - st.lastTime, 1);
          st.scrollTarget.scrollLeft -= stepDx;
          st.velocityX = stepDx / dt;
          st.lastX = pt.x;
          st.lastTime = now;
          if (Math.abs(dx) > 8) {
            st.scrolled = true;
          }
        }
        return;
      }

      if (st.lockedAxis === 'up' && st.capsem) {
        e.preventDefault();
        st.currentX = pt.x;
        st.currentY = pt.y;
        const lift = st.startY - pt.y;
        const ready = lift > 68;
        setDragGhost({
          capsem: st.capsem,
          x: pt.x,
          y: pt.y,
          ready,
        });
        onDragCapsemStateChange?.({ capsem: st.capsem, ready });
      } else if (st.lockedAxis === 'down' && st.capsem) {
        e.preventDefault();
        st.currentY = pt.y;
        const pullDown = Math.max(0, pt.y - st.startY);
        setDragCloseOffsetY(Math.min(pullDown, 160));
      }
    };

    const onTouchEnd = () => {
      const st = touchStateRef.current;
      if (!st.active) return;

      if (st.lockedAxis === 'x' && forcedLandscape && st.scrollTarget) {
        if (st.scrolled) {
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 90);
        }
        const targetEl = st.scrollTarget;
        let vel = st.velocityX * 16; // px per ~60fps frame
        if (Math.abs(vel) > 0.6) {
          cancelInertia();
          const stepInertia = () => {
            targetEl.scrollLeft -= vel;
            vel *= 0.92;
            if (Math.abs(vel) > 0.4) {
              inertiaRafRef.current = window.requestAnimationFrame(stepInertia);
            } else {
              inertiaRafRef.current = 0;
            }
          };
          inertiaRafRef.current = window.requestAnimationFrame(stepInertia);
        }
      } else if (st.capsem && st.lockedAxis === 'up') {
        const lift = st.startY - st.currentY;
        if (lift > 68) {
          onSwipeInsertCapsem(st.capsem, st.currentX, st.currentY);
        }
      } else if (st.capsem && st.lockedAxis === 'down') {
        const pullDown = st.currentY - st.startY;
        if (pullDown > 42) {
          haptics.tap();
          onToggleOpen(false);
        }
      }
      st.active = false;
      st.scrollTarget = null;
      st.capsem = null;
      st.lockedAxis = 'none';
      st.scrolled = false;
      setDragGhost(null);
      setDragCloseOffsetY(0);
      onDragCapsemStateChange?.(null);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    return () => {
      cancelInertia();
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [forcedLandscape, isCompact, isOpen, onDragCapsemStateChange, onSwipeInsertCapsem, onToggleOpen]);

  const filteredCapsems = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^(增压|推射器|推进器|booster)\s*(胶囊)?$/, 'booster');
    return CAPSEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (onlyFavorites && !favorites.includes(item.id)) return false;
      if (onlyRecent && !recentIds.includes(item.id)) return false;
      if (q) {
        const hay = `${item.code} ${item.nameJa} ${item.nameZh} ${item.nameEn} ${item.formNameJa} ${item.formNameZh} ${item.formNameEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [category, onlyFavorites, onlyRecent, query, favorites, recentIds]);

  // Low-end mobile devices only: generate Capsem PNG thumbnails in small rAF batches when the drawer opens
  // to avoid a single-frame spike of ~30 offscreen canvases + PNG encodes knocking out WebGL in Bilibili WebView.
  useEffect(() => {
    if (!lowEndMode || !isOpen) return;
    const missing = filteredCapsems.filter((item) => !lowEndThumbs[item.id]);
    if (missing.length === 0) return;

    let cancelled = false;
    let cursor = 0;
    let rafId = 0;

    const step = () => {
      if (cancelled) return;
      const batch: Record<string, string> = {};
      const end = Math.min(cursor + 3, missing.length);
      for (let i = cursor; i < end; i++) {
        const item = missing[i];
        batch[item.id] = getCapsemThumbnailUrl(item);
      }
      cursor = end;
      setLowEndThumbs((prev) => ({ ...prev, ...batch }));
      if (cursor < missing.length) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [lowEndMode, isOpen, filteredCapsems, lowEndThumbs]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Event Filter Guard: never swallow taps on buttons/inputs inside the drawer header!
    if ((e.target as HTMLElement).closest('button:not(.drawer-swipe-down-hint), input, a, [role="button"]')) return;
    const startPt = clientToStagePoint(e.clientX, e.clientY, forcedLandscape);
    let closedByDrag = false;

    const onMove = (me: PointerEvent) => {
      const curPt = clientToStagePoint(me.clientX, me.clientY, forcedLandscape);
      const dy = curPt.y - startPt.y;
      if (isOpen && dy > 0) {
        if (isCompact) setDragCloseOffsetY(Math.min(dy, 160));
        if (dy > 38) {
          closedByDrag = true;
          cleanup();
          haptics.tap();
          onToggleOpen(false);
        }
      } else if (!isOpen && dy < -30) {
        cleanup();
        haptics.tap();
        onToggleOpen(true);
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (!closedByDrag) setDragCloseOffsetY(0);
      else setDragCloseOffsetY(0);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  return (
    <>
      <section
        className={`capsem-drawer ${isCompact ? 'compact' : 'desktop'} ${isOpen ? 'open' : 'collapsed'} ${
          dragCloseOffsetY > 0 ? 'dragging' : ''
        }`}
        style={
          isCompact && isOpen && dragCloseOffsetY > 0
            ? { transform: `translateY(${dragCloseOffsetY}px)` }
            : undefined
        }
        aria-label="Capsem 胶囊抽屉"
        aria-hidden={isCompact && !isOpen}
      >
        <div className="drawer-header" onPointerDown={handleHeaderPointerDown}>
          {isCompact && (
            <button
              type="button"
              className="drawer-swipe-down-hint"
              onClick={() => {
                haptics.tap();
                onToggleOpen(false);
              }}
              aria-label="下滑隐藏胶囊库"
            >
              <span className="drawer-grabber" aria-hidden="true" />
              {hintsEnabled && (
                <span className="swipe-down-hint-row">
                  <ChevronsDown size={13} className="swipe-down-chev" />
                  <span>下滑隐藏胶囊库</span>
                </span>
              )}
            </button>
          )}

          <div className="drawer-top-row">
            <div className="drawer-title-group">
              <span className="drawer-title">CAPSEM TRAY // 胶囊库</span>
              {hintsEnabled && (
                <span className="drawer-sub-hint">
                  {isCompact ? '下滑隐藏 · 点击装填 · 上滑胶囊抛入腰带' : '点击装填 · 触摸向上滑动抛入驱动器'}
                </span>
              )}
            </div>

            <div className="drawer-search-wrap">
              <Search size={14} className="search-icon" />
              <input
                ref={searchInputRef}
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => {
                  // 5-Point Hardening: reset any iOS visual viewport scroll offset
                  window.scrollTo(0, 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="搜索胶囊 / 形态..."
                aria-label="搜索胶囊"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  aria-label="清空搜索"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="drawer-collapse-btn"
              onClick={() => onToggleOpen(!isOpen)}
              aria-label={isOpen ? '收起胶囊库' : '展开胶囊库'}
            >
              {isOpen ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
            </button>
          </div>

          {isOpen && (
            <div
              ref={filterRowRef}
              className="drawer-filter-row"
              onTouchStart={(e) => {
                if (!forcedLandscape || e.touches.length !== 1) return;
                if (inertiaRafRef.current) {
                  window.cancelAnimationFrame(inertiaRafRef.current);
                  inertiaRafRef.current = 0;
                }
                const t = e.touches[0];
                const pt = clientToStagePoint(t.clientX, t.clientY, forcedLandscape);
                touchStateRef.current = {
                  active: true,
                  scrollTarget: filterRowRef.current,
                  capsem: null,
                  startX: pt.x,
                  startY: pt.y,
                  lastX: pt.x,
                  lastTime: performance.now(),
                  velocityX: 0,
                  lockedAxis: 'none',
                  currentX: pt.x,
                  currentY: pt.y,
                  scrolled: false,
                };
              }}
              onClickCapture={(e) => {
                if (suppressClickRef.current) {
                  e.stopPropagation();
                  e.preventDefault();
                }
              }}
            >
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-pill ${
                    category === cat.id && !(cat.id === 'all' && (onlyFavorites || onlyRecent))
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => {
                    setCategory(cat.id);
                    // Clicking "全部" automatically clears Favorites/Recent filter flags
                    if (cat.id === 'all') {
                      setOnlyFavorites(false);
                      setOnlyRecent(false);
                    }
                  }}
                >
                  {cat.label}
                </button>
              ))}

              <button
                type="button"
                className={`filter-pill ${onlyFavorites ? 'active' : ''}`}
                onClick={() => {
                  setOnlyFavorites((v) => !v);
                  setOnlyRecent(false);
                }}
              >
                <Star size={12} />
                <span>收藏 ({favorites.length})</span>
              </button>

              <button
                type="button"
                className={`filter-pill ${onlyRecent ? 'active' : ''}`}
                onClick={() => {
                  setOnlyRecent((v) => !v);
                  setOnlyFavorites(false);
                }}
              >
                <Clock size={12} />
                <span>最近</span>
              </button>
            </div>
          )}
        </div>

        {isOpen && (
          <div
            ref={carouselRef}
            className="capsem-carousel"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            onTouchStart={(e) => {
              if (!forcedLandscape || e.touches.length !== 1 || touchStateRef.current.active) return;
              if (inertiaRafRef.current) {
                window.cancelAnimationFrame(inertiaRafRef.current);
                inertiaRafRef.current = 0;
              }
              const t = e.touches[0];
              const pt = clientToStagePoint(t.clientX, t.clientY, forcedLandscape);
              touchStateRef.current = {
                active: true,
                scrollTarget: carouselRef.current,
                capsem: null,
                startX: pt.x,
                startY: pt.y,
                lastX: pt.x,
                lastTime: performance.now(),
                velocityX: 0,
                lockedAxis: 'none',
                currentX: pt.x,
                currentY: pt.y,
                scrolled: false,
              };
            }}
          >
            {filteredCapsems.length === 0 ? (
              <div className="capsem-empty">未找到匹配的胶囊，点击「全部」可重置筛选。</div>
            ) : (
              filteredCapsems.map((capsem) => {
                const isActive = capsem.id === activeCapsemId;
                const isFav = favorites.includes(capsem.id);
                const isDualmare = capsem.modelType === 'dualmare';
                const isExdream = capsem.modelType === 'exdream';
                const isKnight = capsem.modelType === 'knight_invoker';
                const isLord = capsem.modelType === 'lord_invoker';
                const isDawn = capsem.modelType === 'breakam_dawn';
                const isLocked = followLocked && !isFreeTrialCapsem(capsem.id);
                const thumbUrl = lowEndMode ? lowEndThumbs[capsem.id] : getCapsemThumbnailUrl(capsem);

                return (
                  <div
                    key={capsem.id}
                    className={`capsem-card ${isActive ? 'active' : ''} ${isDualmare || isExdream ? 'dualmare-card' : ''} ${isLocked ? 'locked' : ''}`}
                    style={{ ['--card-accent' as string]: capsem.ledColor }}
                    onMouseEnter={() => soundEngine.prefetchCapsem(capsem)}
                    onTouchStart={(e) => {
                      soundEngine.prefetchCapsem(capsem);
                      if (e.touches.length !== 1) return;
                      if (inertiaRafRef.current) {
                        window.cancelAnimationFrame(inertiaRafRef.current);
                        inertiaRafRef.current = 0;
                      }
                      const t = e.touches[0];
                      const pt = clientToStagePoint(t.clientX, t.clientY, forcedLandscape);
                      touchStateRef.current = {
                        active: true,
                        scrollTarget: carouselRef.current,
                        capsem,
                        startX: pt.x,
                        startY: pt.y,
                        lastX: pt.x,
                        lastTime: performance.now(),
                        velocityX: 0,
                        lockedAxis: 'none',
                        currentX: pt.x,
                        currentY: pt.y,
                        scrolled: false,
                      };
                    }}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      onSelectCapsem(capsem);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || (isActive && e.key === ' ')) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        e.preventDefault();
                        onSelectCapsem(capsem);
                      }
                    }}
                  >
                    <div className="capsem-card-top">
                      <span className="capsem-code">
                        {capsem.code}
                        {isDualmare && <span className="capsem-unit-tag">翼装</span>}
                        {isExdream && <span className="capsem-unit-tag">配件</span>}
                        {isKnight && <span className="capsem-unit-tag">扣具</span>}
                        {isLord && <span className="capsem-unit-tag">领主</span>}
                        {isDawn && <span className="capsem-unit-tag">双剑</span>}
                        {isLocked && (
                          <span className="capsem-lock-tag">
                            <Lock size={9} /> 关注
                          </span>
                        )}
                      </span>
                      <div className="capsem-card-tools">
                        <button
                          type="button"
                          className={`mini-icon-btn ${isFav ? 'fav' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(capsem.id);
                          }}
                          aria-label="收藏胶囊"
                        >
                          <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectCapsem(capsem);
                          }}
                          aria-label="检视胶囊详情"
                        >
                          <Eye size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="capsem-thumb-wrap">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt={capsem.nameZh} className="capsem-thumb" draggable={false} />
                      ) : (
                        <span
                          className="capsem-thumb-placeholder"
                          style={{
                            background: `radial-gradient(circle at 35% 30%, #ffffff99, ${capsem.ledColor} 58%, #0b101c 100%)`,
                          }}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="capsem-info">
                      <div className="capsem-name-zh">{capsem.nameZh}</div>
                      <div className="capsem-name-ja">{capsem.formNameZh}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Floating Tilted Swipe-Up Ghost */}
      {dragGhost && (
        <div
          className={`swipe-ghost ${dragGhost.ready ? 'ready' : ''}`}
          style={{
            left: `${dragGhost.x}px`,
            top: `${dragGhost.y}px`,
            ['--ghost-color' as string]: dragGhost.capsem.ledColor,
          }}
        >
          <img src={getCapsemThumbnailUrl(dragGhost.capsem)} alt="" />
          <span>{dragGhost.ready ? '↑ 松手装填胶囊' : '继续上滑装填'}</span>
        </div>
      )}
    </>
  );
};
