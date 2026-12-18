import { useEffect, useRef, useState } from 'react';
import type { ElbowFrame, ElbowPoint } from '../utils/elbowFrame';

interface Props {
  frame: ElbowFrame;
  photo: HTMLImageElement | null;
  onChange: (frame: ElbowFrame) => void;
}

export function LowerCircleOption({ frame, photo, onChange }: Props) {
  const [slot, setSlot] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const point = frame.points[slot];
  useEffect(() => {
    const el = canvas.current;
    if (!el || !photo || !frame.enabled) return;
    const scale = Math.min(1, 640 / Math.max(photo.naturalWidth, photo.naturalHeight));
    el.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    el.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    el.getContext('2d')?.drawImage(photo, 0, 0, el.width, el.height);
  }, [photo, frame.enabled]);

  function update(next: ElbowPoint | null) {
    onChange({ ...frame, points: frame.points.map((item, index) => index === slot ? next : item) });
  }

  return (
    <div className="space-y-3 rounded-lg border border-brand-line px-3 py-2 text-sm text-brand-ink">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" checked={frame.enabled} disabled={!photo}
          onChange={event => onChange({ ...frame, enabled: event.target.checked })}
          className="h-4 w-4 shrink-0 accent-brand-ink" />
        Tonjolkan siku
      </label>
      {frame.enabled && photo && <>
        <p>Pilih siku, lalu ketuk posisinya pada foto. Lihat hasilnya di pratinjau poster.</p>
        <div className="flex gap-2">
          {frame.points.map((_, index) => <button key={index} type="button" aria-pressed={slot === index}
            onClick={() => setSlot(index)} className="min-h-11 rounded-lg border border-brand-line px-3 aria-pressed:bg-brand-ink aria-pressed:text-brand-surface">
            Siku {index + 1}
          </button>)}
        </div>
        <div className="flex justify-center rounded-lg bg-brand-line/40">
          <button type="button" aria-label={`Tandai siku ${slot + 1} pada foto`}
            className="relative max-w-full cursor-crosshair p-0"
            onClick={event => {
              const box = event.currentTarget.getBoundingClientRect();
              const x = event.detail ? (event.clientX - box.left) / box.width : point?.x ?? 0.5;
              const y = event.detail ? (event.clientY - box.top) / box.height : point?.y ?? 0.65;
              update({ x, y, size: point?.size ?? 24 });
            }}
            onKeyDown={event => {
              const deltas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
              const delta = deltas[event.key];
              if (!delta) return;
              event.preventDefault();
              update({ x: Math.max(0, Math.min(1, (point?.x ?? 0.5) + delta[0] * .02)),
                y: Math.max(0, Math.min(1, (point?.y ?? 0.65) + delta[1] * .02)), size: point?.size ?? 24 });
            }}>
            <canvas ref={canvas} className="block h-auto max-h-60 w-auto max-w-full" />
            {frame.points.map((p, i) => p && <span key={i} aria-hidden="true" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              className="pointer-events-none absolute grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black text-xs text-white">{i + 1}</span>)}
          </button>
        </div>
        {point && <div>
          <label className="grid gap-1">Luas area siku {slot + 1}
            <input type="range" min="8" max="45" value={point.size} className="h-11 w-full accent-brand-ink"
              onChange={event => update({ ...point, size: Number(event.target.value) })} />
          </label>
          <button type="button" onClick={() => update(null)} className="min-h-11 underline">Hapus titik siku {slot + 1}</button>
        </div>}
      </>}
    </div>
  );
}
