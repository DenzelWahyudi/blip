import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DesignReference, ScreenItem } from '../types/library';
import { assetUrl, makeScreenKey } from '../lib/libraryApi';

interface ScreenLightboxProps {
  reference: DesignReference;
  screens: ScreenItem[];
  currentIndex: number;
  savedScreenKeys: string[];
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onToggleSaveScreen: (referenceId: string, screenId: string) => void;
}

const DRAG_THRESHOLD_PX = 4;

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  scrollLeft: number;
  scrollTop: number;
  moved: boolean;
}

export function ScreenLightbox({
  reference,
  screens,
  currentIndex,
  savedScreenKeys,
  onClose,
  onChangeIndex,
  onToggleSaveScreen,
}: ScreenLightboxProps) {
  const [zoomed, setZoomed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);

  const screen = screens[currentIndex];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < screens.length - 1;

  const resetZoom = useCallback(() => {
    setZoomed(false);
    setIsDragging(false);
    dragRef.current = null;
    suppressClickRef.current = false;
    stageRef.current?.scrollTo(0, 0);
  }, []);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      resetZoom();
      onChangeIndex(nextIndex);
    },
    [onChangeIndex, resetZoom],
  );

  const toggleZoom = () => {
    if (zoomed) {
      resetZoom();
    } else {
      setZoomed(true);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    suppressClickRef.current = false;
    if (!zoomed || e.button !== 0 || e.pointerType === 'touch') return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: e.currentTarget.scrollLeft,
      scrollTop: e.currentTarget.scrollTop,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
    }

    e.currentTarget.scrollLeft = drag.scrollLeft - dx;
    e.currentTarget.scrollTop = drag.scrollTop - dy;
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (drag.moved) {
      suppressClickRef.current = true;
    }
    dragRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleStageClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.stopPropagation();
    e.preventDefault();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        goToIndex(currentIndex - 1);
      } else if (e.key === 'ArrowRight' && hasNext) {
        goToIndex(currentIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, goToIndex, hasNext, hasPrev, onClose]);

  if (!screen) return null;

  const imgSrc = assetUrl(screen.imageUrl);
  const isSaved = savedScreenKeys.includes(makeScreenKey(reference.id, screen.id));

  const handleCopyImage = async () => {
    try {
      const response = await fetch(imgSrc);
      const blob = await response.blob();
      if (blob.type === 'image/png' && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } else {
        await navigator.clipboard.writeText(new URL(imgSrc, window.location.origin).toString());
      }
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(new URL(imgSrc, window.location.origin).toString());
        setCopyStatus('copied');
        setTimeout(() => setCopyStatus('idle'), 1800);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-sm animate-fade-in lg:flex-row"
      onClick={onClose}
    >
      {/* Main Image Stage */}
      <div
        className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Stage Bar */}
        <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex items-center justify-between">
          <span className="pointer-events-auto rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-neutral-200 backdrop-blur-xs">
            {currentIndex + 1} / {screens.length}
          </span>
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleZoom}
              className="flex h-9 items-center gap-1.5 rounded-full bg-black/70 px-3 text-xs font-medium text-white backdrop-blur-xs hover:bg-neutral-800"
            >
              {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
              {zoomed ? 'Fit' : 'Zoom'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-xs hover:bg-neutral-800 lg:hidden"
              aria-label="Close lightbox"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Prev / Next Controls */}
        {hasPrev && (
          <button
            type="button"
            onClick={() => goToIndex(currentIndex - 1)}
            className="absolute top-1/2 left-4 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-xs hover:bg-neutral-800"
            aria-label="Previous screen"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {hasNext && (
          <button
            type="button"
            onClick={() => goToIndex(currentIndex + 1)}
            className="absolute top-1/2 right-4 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-xs hover:bg-neutral-800"
            aria-label="Next screen"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
          onClickCapture={handleStageClickCapture}
          className={`flex h-full w-full overflow-auto p-4 sm:p-8 ${
            zoomed ? `${isDragging ? 'cursor-grabbing' : 'cursor-grab'} select-none` : ''
          }`}
        >
          <img
            src={imgSrc}
            alt={screen.title}
            draggable={false}
            onClick={toggleZoom}
            className={`m-auto shrink-0 rounded-xl shadow-2xl ${
              zoomed
                ? 'max-h-none max-w-none'
                : 'max-h-[82vh] max-w-full cursor-zoom-in object-contain'
            }`}
          />
        </div>
      </div>

      {/* Metadata Sidebar */}
      <aside
        className="flex w-full shrink-0 flex-col border-t border-neutral-800 bg-[#141416] text-neutral-100 lg:h-full lg:w-[344px] lg:border-t-0 lg:border-l"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {reference.iconUrl && (
              <img
                src={assetUrl(reference.iconUrl)}
                alt={reference.name}
                className="h-9 w-9 shrink-0 rounded-xl bg-white object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{reference.name}</p>
              <p className="truncate text-xs text-neutral-400">{screen.platform}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="hidden h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-800 hover:text-white lg:flex"
            aria-label="Close inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {screen.highlighted && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  Highlight
                </span>
              )}
              {screen.viewport && (
                <span className="rounded-full bg-neutral-800 px-2.5 py-0.5 text-[11px] text-neutral-300">
                  {screen.viewport}
                </span>
              )}
            </div>
            <h3 className="mt-2 text-lg font-semibold text-white">{screen.title}</h3>
            {screen.notes && (
              <p className="mt-2 text-xs leading-relaxed text-neutral-400">{screen.notes}</p>
            )}
          </div>

          {screen.sourceUrl && (
            <div>
              <p className="mb-1 text-xs font-medium text-neutral-500">Captured URL</p>
              <a
                href={screen.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 break-all text-xs font-medium text-blue-400 hover:underline"
              >
                {screen.sourceUrl}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </div>
          )}

          {screen.screenTypes.length > 0 && (
            <TagGroup label="Screen Types" tags={screen.screenTypes} />
          )}

          {screen.uiElements.length > 0 && (
            <TagGroup label="UI Elements" tags={screen.uiElements} />
          )}

          {screen.flow && <TagGroup label="Flow" tags={[screen.flow]} />}
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-neutral-800 p-4">
          <button
            type="button"
            onClick={() => onToggleSaveScreen(reference.id, screen.id)}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors ${
              isSaved
                ? 'bg-white text-neutral-950'
                : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={handleCopyImage}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-800 py-2.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>

          <a
            href={imgSrc}
            download={`${reference.slug}-${screen.id}`}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-800 py-2.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            <Download className="h-3.5 w-3.5" />
            Save file
          </a>
        </div>
      </aside>
    </div>
  );
}

function TagGroup({ label, tags }: { label: string; tags: string[] }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-neutral-500">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs font-medium text-neutral-200"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
