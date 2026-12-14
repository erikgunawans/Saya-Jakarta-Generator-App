import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { finishDrinkwareMockup, paintCardMockup, paintDrinkwareMockup, drinkwareLightingReference, type ProductMockup } from '../utils/merchandiseMockup';
import blankDrinkwareUrl from '../assets/images/merchandise/blank-drinkware.png';
import type { AbadSizeSpec } from '../templates';

import { PHOTO_NOTICE_VERSION } from '../utils/photoPrivacy';

type Point = readonly [number, number];

interface ProductSurface {
  imageSize: readonly [number, number];
  crop: string;
  corners: readonly [Point, Point, Point, Point];
}

// Corners follow the printable face clockwise from the top left.
export const MERCHANDISE_SURFACES: Partial<Record<AbadSizeSpec['id'], ProductSurface>> = {
  'merch-idcard': {
    imageSize: [412.5, 300], crop: '88 70 290 230',
    corners: [[128, 156], [231, 108], [338, 241], [237, 292]],
  },
  'merch-totebag': {
    imageSize: [393, 300], crop: '189 0 204 284',
    corners: [[201, 114], [329, 76], [371, 230], [241, 266]],
  },
  'merch-notebook': {
    imageSize: [420, 286.5], crop: '0 12 204 266',
    corners: [[13, 29], [176, 29], [179, 262], [13, 262]],
  },

};

const TEXTURE_SIZE = 640;

// Project a square texture onto the four corners of the photographed surface.
function surfaceTransform([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: ProductSurface['corners']) {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  return `matrix3d(${[
    (x1 - x0 + g * x1) / TEXTURE_SIZE, (y1 - y0 + g * y1) / TEXTURE_SIZE, 0, g / TEXTURE_SIZE,
    (x3 - x0 + h * x3) / TEXTURE_SIZE, (y3 - y0 + h * y3) / TEXTURE_SIZE, 0, h / TEXTURE_SIZE,
    0, 0, 1, 0, x0, y0, 0, 1,
  ].join(',')})`;
}

export const PRODUCT_MOCKUPS: Partial<Record<AbadSizeSpec['id'], ProductMockup>> = {
  'merch-mug': 'merch-mug',
  'merch-tumbler': 'merch-tumbler',
  'merch-emoney': 'merch-emoney',
};

export interface MerchandisePreviewHandle {
  invalidate: () => void;
  paint: (frame: HTMLCanvasElement) => void;
}

export function MerchandisePreview({ image, surface, product, name, previewRef, mockupEnabled, photoCleared }: {
  image: string;
  surface?: ProductSurface;
  product?: ProductMockup;
  name: string;
  mockupEnabled: boolean;
  photoCleared: boolean;
  previewRef: React.RefObject<MerchandisePreviewHandle | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLCanvasElement>(null);
  const [side, setSide] = useState(false);
  const requestedSide = useRef(false);

  const [canPaint, setCanPaint] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const revision = useRef(0);

  function clearComparison() {
    revision.current++;
    setResult('');
    setError('');
  }

  const productName = product === 'merch-tumbler' ? 'tumbler' : 'mug';

  async function generateMockup() {
    const frame = frameRef.current;
    const photo = photoRef.current;
    if (!drinkware || !frame || !photo || !mockupEnabled || !photoCleared || inFlight.current || result) return;
    const logoSide = requestedSide.current;
    const consent = `Kirim foto ${productName} kosong ke Google Nano Banana 2 melalui fal.ai untuk pencahayaan sisi ${logoSide ? 'logo' : 'grafis'}? Foto Anda, grafis, dan logo tetap di perangkat. Penyedia dapat memproses foto produk di luar Indonesia. Informasi retensi tersedia di Kebijakan Privasi.`;
    if (!window.confirm(consent)) return;
    const version = revision.current;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const references = drinkwareLightingReference(photo, drinkware, logoSide);
      const response = await fetch(`/api/${productName}-mockup`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...references, side: logoSide ? 'logo' : 'graphic', photoConsent: PHOTO_NOTICE_VERSION }),
      });
      const data = await response.json();
      if (!response.ok || !data.imageDataUrl) throw new Error(data.error || 'Mockup AI belum tersedia.');
      if (version !== revision.current) return;
      const image = await finishDrinkwareMockup(photo, frame, drinkware, logoSide, data.imageDataUrl);
      if (version === revision.current) setResult(image);
    } catch (cause) {
      if (version === revision.current) setError(cause instanceof Error ? cause.message : 'Mockup AI belum tersedia.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const photoRef = useRef<HTMLImageElement>(null);
  const drinkware = product === 'merch-mug' || product === 'merch-tumbler' ? product : undefined;

  useEffect(() => {
    if (!drinkware) return;
    const photo = new Image();
    let active = true;
    photo.src = blankDrinkwareUrl;
    void photo.decode().then(() => {
      if (!active) return;
      photoRef.current = photo;
      if (canvasRef.current && frameRef.current) {
        setCanPaint(true);
        paintDrinkwareMockup(canvasRef.current, frameRef.current, photo, drinkware, requestedSide.current);
      }
    }).catch(() => {});
    return () => {
      active = false;
      photoRef.current = null;
    };
  }, [drinkware]);

  function showAngle(next: boolean) {
    if (next === requestedSide.current) return;
    clearComparison();
    requestedSide.current = next;
    setSide(next);
    if (drinkware && photoRef.current && canvasRef.current && frameRef.current) {
      paintDrinkwareMockup(canvasRef.current, frameRef.current, photoRef.current, drinkware, next);
    }
  }

  useImperativeHandle(previewRef, () => ({
    invalidate() {
      clearComparison();
      frameRef.current = null;
      setCanPaint(false);
    },
    paint(frame) {
      frameRef.current = frame;
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (drinkware) {
        setCanPaint(Boolean(photoRef.current));
        if (photoRef.current) paintDrinkwareMockup(canvas, frame, photoRef.current, drinkware, side);
      } else if (product === 'merch-emoney') {
        paintCardMockup(canvas, frame);
      } else {
        const context = canvas.getContext('2d');
        context?.clearRect(0, 0, canvas.width, canvas.height);
        context?.drawImage(frame, 0, 0, canvas.width, canvas.height);
      }
    },
  }));

  const [, , cropWidth, cropHeight] = surface?.crop.split(' ').map(Number) ?? [];
  return (
    <figure className="studio-canvas grid justify-items-center gap-2 rounded-lg p-2 sm:p-4">
      {product && (
        <>
          <div className={result ? 'grid w-full gap-4 md:grid-cols-2' : 'grid w-full justify-items-center'}>
            <div className="grid min-w-0 justify-items-center gap-1">
              {result && <span>Pratinjau langsung</span>}
              <canvas ref={canvasRef} role="img" aria-label={`Desain pada ${name}`}
            width={1000} height={740} className={`block h-auto w-full rounded-md ${result ? '' : 'max-w-[min(100%,81vh)]'}`} />
            </div>
            {result && <div className="grid min-w-0 content-start justify-items-center gap-1">
              <span>{side ? 'Pencahayaan AI · Logo sesuai desain cetak' : 'Pencahayaan AI · Grafis sesuai desain cetak'}</span>
              <img src={result} alt={`Simulasi AI ${productName} pada sisi ${side ? 'logo' : 'grafis'}`} className="h-auto w-full rounded-md" />
            </div>}
          </div>
          {product !== 'merch-emoney' && (
            <div role="group" aria-label="Sudut pandang produk" className="flex flex-wrap justify-center gap-2">
              <button type="button" className="studio-merch-view" aria-pressed={!side} onClick={() => showAngle(false)}>Sisi grafis</button>
              <button type="button" className="studio-merch-view" aria-pressed={side} onClick={() => showAngle(true)}>Sisi logo</button>
            </div>
          )}
          {drinkware && <div className="grid justify-items-center gap-1 text-center">
            <button type="button" className="studio-merch-view"
              disabled={!canPaint || !mockupEnabled || !photoCleared || busy || Boolean(result)}
              onClick={generateMockup}>Buat mockup realistis</button>
            <p role="status" className="text-xs text-brand-quiet">{error || (busy ? 'Membuat simulasi AI…'
              : !mockupEnabled ? 'Simulasi AI belum aktif. Pratinjau langsung tersedia di perangkat.'
              : !photoCleared ? 'Konfirmasi hak penggunaan foto terlebih dahulu.'
              : result ? 'Gunakan desain cetak asli untuk produksi.' : 'Nano Banana 2 melalui fal.ai · satu gambar per permintaan.')}</p>
          </div>}
        </>
      )}
      {surface && <svg role="img" aria-label={`Desain pada ${name}`} viewBox={surface.crop}
        width={cropWidth} height={cropHeight}
        style={{ maxWidth: `min(100%, ${60 * cropWidth / cropHeight}vh)` }}
        className="block h-auto w-full rounded-md">
        <image href={image} width={surface.imageSize[0]} height={surface.imageSize[1]} />
        <foreignObject width={TEXTURE_SIZE} height={TEXTURE_SIZE}
          style={{ transform: surfaceTransform(surface.corners), transformOrigin: '0 0', transformBox: 'fill-box' }}>
          <div className="studio-merch-texture">
            <canvas ref={canvasRef} width={TEXTURE_SIZE} height={TEXTURE_SIZE} />
          </div>
        </foreignObject>
      </svg>}
      <figcaption className="text-xs text-brand-quiet">Simulasi tampilan cetak pada produk</figcaption>
    </figure>
  );
}
