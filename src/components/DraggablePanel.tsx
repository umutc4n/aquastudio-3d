import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripHorizontal, X } from 'lucide-react';

interface DraggablePanelProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  initialPosition: { x: number; y: number };
  widthClass?: string;
  maxHeightClass?: string;
  onClose?: () => void;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  zIndex?: number;
  onFocus?: () => void;
  children: React.ReactNode;
}

const EDGE_MARGIN = 14;

export const DraggablePanel: React.FC<DraggablePanelProps> = ({
  title,
  subtitle,
  icon,
  initialPosition,
  widthClass = 'w-[304px]',
  maxHeightClass = 'max-h-[calc(100vh-112px)]',
  onClose,
  collapsible = true,
  defaultCollapsed = false,
  zIndex = 20,
  onFocus,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(initialPosition);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [dragging, setDragging] = useState(false);

  const dragOffset = useRef({ x: 0, y: 0 });

  const clampPosition = useCallback((x: number, y: number) => {
    const el = panelRef.current;
    const panelW = el ? el.offsetWidth : 304;
    const panelH = el?.offsetHeight ?? 72;
    const maxX = Math.max(EDGE_MARGIN, window.innerWidth - panelW - EDGE_MARGIN);
    const maxY = Math.max(EDGE_MARGIN, window.innerHeight - panelH - EDGE_MARGIN);
    return {
      x: Math.max(EDGE_MARGIN, Math.min(maxX, x)),
      y: Math.max(EDGE_MARGIN, Math.min(maxY, y)),
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => {
        const next = clampPosition(prev.x, prev.y);
        return prev.x === next.x && prev.y === next.y ? prev : next;
      });
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const observer = new ResizeObserver(handleResize);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [clampPosition]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    onFocus?.();
    setDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    const next = clampPosition(
      e.clientX - dragOffset.current.x,
      e.clientY - dragOffset.current.y
    );
    setPosition(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleHandleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 48 : 16;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else if (e.key === 'Home') {
      e.preventDefault();
      setPosition(clampPosition(initialPosition.x, initialPosition.y));
      return;
    } else {
      return;
    }

    e.preventDefault();
    setPosition((prev) => clampPosition(prev.x + dx, prev.y + dy));
  };

  return (
    <section
      ref={panelRef}
      aria-label={title}
      onPointerDown={() => onFocus?.()}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        maxWidth: `calc(100vw - ${EDGE_MARGIN * 2}px)`,
        zIndex,
      }}
      className={`fixed ${widthClass} ${maxHeightClass} flex flex-col rounded-xl border border-white/[0.09] bg-[#121417]/88 backdrop-blur-md shadow-[0_16px_44px_rgba(0,0,0,0.52)] animate-panel-enter transition-colors ${
        dragging ? 'border-white/25' : ''
      }`}
    >
      {/* Drag Handle Header */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${title} panelini taşı (ok tuşları ile hareket ettir, Home ile sıfırla)`}
        title="Sürükleyerek veya ok tuşlarıyla paneli taşı"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={handleHandleKeyDown}
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.07] rounded-t-xl focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
          dragging ? 'cursor-grabbing bg-white/[0.04]' : 'cursor-grab hover:bg-white/[0.025]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
          {icon && <span className="text-zinc-300 shrink-0">{icon}</span>}
          <div className="min-w-0">
            <h2 className="text-[13px] font-medium tracking-tight text-stone-100 truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-zinc-400 truncate leading-tight">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {collapsible && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Paneli genişlet' : 'Paneli daralt'}
              className="p-1 rounded-md text-zinc-400 hover:text-stone-100 hover:bg-white/[0.07] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Paneli kapat"
              className="p-1 rounded-md text-zinc-400 hover:text-stone-100 hover:bg-white/[0.07] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3">{children}</div>
      )}
    </section>
  );
};
