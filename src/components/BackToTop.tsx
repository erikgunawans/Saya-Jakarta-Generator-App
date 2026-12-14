import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowUp } from 'lucide-react';

const BackToTopModel = lazy(() => import('./BackToTopModel'));

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}

export function BackToTop({ dark, suspended }: { dark: boolean; suspended: boolean }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [modelRequested, setModelRequested] = useState(false);
  const [animationFinished, setAnimationFinished] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion);
  const finishAnimation = useCallback(() => setAnimationFinished(true), []);

  useEffect(() => {
    if (reducedMotion && modelRequested) finishAnimation();
  }, [finishAnimation, modelRequested, reducedMotion]);

  useEffect(() => {
    const button = buttonRef.current;
    const header = document.getElementById('studio-top');
    const workspace = document.getElementById('generator-workspace');
    if (!button || !header || !workspace || suspended) return;

    let frame = 0;
    const update = () => {
      if (header.getBoundingClientRect().bottom > 0) {
        setVisible(false);
        return;
      }

      const rect = button.getBoundingClientRect();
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

      const clear = isClear(rect.left);
      setVisible(clear);
      if (clear && !reducedMotion) setModelRequested(true);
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
  }, [reducedMotion, suspended]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="studio-back-to-top"
      data-visible={visible && !suspended}
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      onClick={() => {
        const header = document.getElementById('studio-top');
        header?.focus({ preventScroll: true });
        header?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' });
      }}
    >
      <span className="studio-back-to-top-art" aria-hidden="true">
        <img src={dark ? '/assets/back-to-top-5abad-white.webp' : '/assets/back-to-top-5abad-black.webp'} alt="" />
        {modelRequested && !animationFinished && !reducedMotion && (
          <Suspense fallback={null}>
            <BackToTopModel key={dark ? 'white' : 'black'} tone={dark ? 'white' : 'black'} onFinish={finishAnimation} />
          </Suspense>
        )}
      </span>
      <span className="studio-back-to-top-arrow" aria-hidden="true"><ArrowUp size={16} strokeWidth={2} /></span>
    </button>
  );
}
