import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { paintCardMockup, paintDrinkwareMockup, type ProductMockup } from '../utils/merchandiseMockup';
import blankDrinkwareUrl from '../assets/images/merchandise/blank-drinkware.png';
import type { AbadSizeSpec } from '../templates';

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
  paint: (frame: HTMLCanvasElement) => void;
}

export function MerchandisePreview({ image, surface, product, name, previewRef }: {
  image: string;
  surface?: ProductSurface;
  product?: ProductMockup;
  name: string;
  previewRef: React.RefObject<MerchandisePreviewHandle | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLCanvasElement>(null);
  const [side, setSide] = useState(false);
  const requestedSide = useRef(false);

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
        paintDrinkwareMockup(canvasRef.current, frameRef.current, photo, drinkware, requestedSide.current);
      }
    }).catch(() => {});
    return () => {
      active = false;
      photoRef.current = null;
    };
  }, [drinkware]);

  function showAngle(next: boolean) {
    requestedSide.current = next;
    setSide(next);
    if (drinkware && photoRef.current && canvasRef.current && frameRef.current) {
      paintDrinkwareMockup(canvasRef.current, frameRef.current, photoRef.current, drinkware, next);
    }
  }

  useImperativeHandle(previewRef, () => ({
    paint(frame) {
      frameRef.current = frame;
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (drinkware) {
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
          <canvas ref={canvasRef} role="img" aria-label={`Desain pada ${name}`}
            width={1000} height={740} className="block h-auto w-full max-w-[min(100%,81vh)] rounded-md" />
          {product !== 'merch-emoney' && (
            <div role="group" aria-label="Sudut pandang produk" className="flex flex-wrap justify-center gap-2">
              <button type="button" className="studio-merch-view" aria-pressed={!side} onClick={() => showAngle(false)}>Sisi grafis</button>
              <button type="button" className="studio-merch-view" aria-pressed={side} onClick={() => showAngle(true)}>Sisi logo</button>
            </div>
          )}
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
