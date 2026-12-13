import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

const BackToTopModel = lazy(() => import('./BackToTopModel'));

export function BackToTop({ dark, suspended }: { dark: boolean; suspended: boolean }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [corner, setCorner] = useState<'left' | 'right' | null>(null);

  useEffect(() => {
    const button = buttonRef.current;
    const header = document.getElementById('studio-top');
    const workspace = document.getElementById('generator-workspace');
    if (!button || !header || !workspace || suspended) return;

    let frame = 0;
    const update = () => {
      if (header.getBoundingClientRect().bottom > 0) {
        setCorner(null);
        return;
      }

      const rect = button.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const inset = Math.min(rect.left, viewportWidth - rect.right);
      const isClear = (left: number) => {
        for (const x of [left + 3, left + rect.width / 2, left + rect.width - 3]) {
          for (const y of [rect.top + 3, rect.top + rect.height / 2, rect.bottom - 3]) {
            if (document.elementsFromPoint(x, y).some(element =>
              element !== button && !button.contains(element) && element.closest(
                'button, a[href], input, select, textarea, label, canvas, [contenteditable], .quick-story-actions, .studio-batch-footer',
              ),
            )) return false;
          }
        }
        return true;
      };

      const left = viewportWidth >= 1024;
      const first = left ? inset : viewportWidth - inset - rect.width;
      const second = left ? viewportWidth - inset - rect.width : inset;
      setCorner(isClear(first) ? (left ? 'left' : 'right') : isClear(second) ? (left ? 'right' : 'left') : null);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(workspace);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [suspended]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="studio-back-to-top"
      data-corner={corner ?? 'left'}
      data-visible={Boolean(corner) && !suspended}
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      onClick={() => {
        const header = document.getElementById('studio-top');
        header?.focus({ preventScroll: true });
        header?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }}
    >
      <span className="studio-back-to-top-art" aria-hidden="true">
        <img src={dark ? '/assets/back-to-top-5abad-white.webp' : '/assets/back-to-top-5abad-black.webp'} alt="" />
        {corner && !suspended && (
          <Suspense fallback={null}>
            <BackToTopModel key={dark ? 'white' : 'black'} tone={dark ? 'white' : 'black'} />
          </Suspense>
        )}
      </span>
      <span className="studio-back-to-top-arrow" aria-hidden="true"><ArrowUp size={16} strokeWidth={2} /></span>
    </button>
  );
}
