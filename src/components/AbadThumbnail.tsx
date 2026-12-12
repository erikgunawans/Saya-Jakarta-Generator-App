import React from 'react';
import {
  ABAD_CROP_SHAPES,
  ABAD_HAND_PATH,
  AbadBgKey,
  AbadCropShapeId,
  AbadHandColorKey,
  AbadSizeSpec,
  AbadTemplateId,
  PALETTE,
  getAbadHeadlineHexOnBand,
  getAbadHeadlineHexOnBg,
  getAbadLogoVariantOnShape,
  getAbadResonanceHex,
} from '../templates';

interface AbadThumbnailProps {
  templateId: AbadTemplateId;
  sizeSpec: AbadSizeSpec;
  background: AbadBgKey;
  handColor: AbadHandColorKey;
  resonanceEnabled: boolean;
  cropShape: AbadCropShapeId;
}

export const AbadThumbnail: React.FC<AbadThumbnailProps> = ({
  templateId,
  sizeSpec,
  background,
  handColor,
  resonanceEnabled,
  cropShape,
}) => {
  const bgHex = PALETTE[background];
  const handHex = PALETTE[handColor];
  const handScaleX = sizeSpec.handBox.w / ABAD_HAND_PATH.viewBoxW;
  const handScaleY = sizeSpec.handBox.h / ABAD_HAND_PATH.viewBoxH;

  const shapeDef = ABAD_CROP_SHAPES.shapes[cropShape];
  const shapeScale = sizeSpec.width / ABAD_CROP_SHAPES.viewBoxW;
  const shapeShiftY =
    shapeDef.anchor === 'top' ? 0 : sizeSpec.height - ABAD_CROP_SHAPES.viewBoxH * shapeScale;

  const textHex =
    templateId === 'H3'
      ? cropShape === 'bottomBand'
        ? getAbadHeadlineHexOnBand(handColor)
        : PALETTE.white
      : getAbadHeadlineHexOnBg(background);

  const logoHex =
    templateId === 'H3'
      ? cropShape === 'topBand'
        ? getAbadLogoVariantOnShape(handColor) === 'black'
          ? PALETTE.ink
          : PALETTE.white
        : PALETTE.white
      : background === 'white'
        ? PALETTE.ink
        : PALETTE.white;

  const resHex = getAbadResonanceHex(handColor, background);
  const clipId = `abad-thumb-${templateId}-${sizeSpec.id}`;

  return (
    <svg
      viewBox={`0 0 ${sizeSpec.width} ${sizeSpec.height}`}
      className="h-auto max-h-14 w-auto max-w-full rounded border border-neutral-200 shadow-2xs dark:border-neutral-700"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path
            d={ABAD_HAND_PATH.d}
            transform={`translate(${sizeSpec.handBox.x} ${sizeSpec.handBox.y}) scale(${handScaleX} ${handScaleY})`}
          />
        </clipPath>
      </defs>

      {/* Canvas base */}
      <rect
        x={0}
        y={0}
        width={sizeSpec.width}
        height={sizeSpec.height}
        fill={templateId === 'H3' ? '#475569' : bgHex}
      />

      {templateId === 'H3' ? (
        <>
          {/* Simulated full-bleed photo backdrop */}
          <circle
            cx={sizeSpec.width * 0.55}
            cy={sizeSpec.height * 0.42}
            r={sizeSpec.width * 0.32}
            fill="#64748b"
          />
          <g transform={`translate(0 ${shapeShiftY}) scale(${shapeScale})`} fill={handHex}>
            <path d={shapeDef.d} />
          </g>
        </>
      ) : (
        <>
          {resonanceEnabled && (
            <g
              transform={`translate(${sizeSpec.handBox.x} ${sizeSpec.handBox.y}) scale(${handScaleX} ${handScaleY})`}
              fill="none"
              stroke={resHex}
              strokeLinejoin="round"
              strokeOpacity={0.7}
            >
              <path d={ABAD_HAND_PATH.d} strokeWidth={150} opacity={0.35} />
            </g>
          )}

          {/* Hand silhouette */}
          <g
            transform={`translate(${sizeSpec.handBox.x} ${sizeSpec.handBox.y}) scale(${handScaleX} ${handScaleY})`}
          >
            <path d={ABAD_HAND_PATH.d} fill={templateId === 'H2' ? '#64748b' : handHex} />
          </g>

          {templateId === 'H1' && (
            /* Cut-out person silhouette popping out in front of hand */
            <g fill={background === 'white' ? '#334155' : '#cbd5e1'}>
              <circle
                cx={sizeSpec.handBox.x + sizeSpec.handBox.w * 0.5}
                cy={sizeSpec.handBox.y + sizeSpec.handBox.h * 0.24}
                r={sizeSpec.handBox.w * 0.16}
              />
              <rect
                x={sizeSpec.handBox.x + sizeSpec.handBox.w * 0.26}
                y={sizeSpec.handBox.y + sizeSpec.handBox.h * 0.42}
                width={sizeSpec.handBox.w * 0.48}
                height={sizeSpec.handBox.h * 0.5}
                rx={sizeSpec.handBox.w * 0.16}
                clipPath={`url(#${clipId})`}
              />
            </g>
          )}

          {templateId === 'H2' && (
            /* Photo inside hand indicator */
            <g clipPath={`url(#${clipId})`}>
              <rect
                x={sizeSpec.handBox.x}
                y={sizeSpec.handBox.y}
                width={sizeSpec.handBox.w}
                height={sizeSpec.handBox.h}
                fill={handHex}
                fillOpacity={0.35}
              />
              <circle
                cx={sizeSpec.handBox.x + sizeSpec.handBox.w * 0.5}
                cy={sizeSpec.handBox.y + sizeSpec.handBox.h * 0.48}
                r={sizeSpec.handBox.w * 0.28}
                fill="#e2e8f0"
                fillOpacity={0.85}
              />
            </g>
          )}
        </>
      )}

      {/* Top-left 5 Abad logo indicator */}
      <rect
        x={sizeSpec.logo.x}
        y={sizeSpec.logo.y}
        width={sizeSpec.logo.height * 1.78}
        height={sizeSpec.logo.height}
        rx={20}
        fill={logoHex}
        fillOpacity={0.9}
      />

      {/* Bottom-left headline bars */}
      <rect
        x={sizeSpec.headline.x}
        y={sizeSpec.headline.y}
        width={sizeSpec.headline.w * 0.78}
        height={48}
        rx={10}
        fill={textHex}
        fillOpacity={0.92}
      />
      <rect
        x={sizeSpec.headline.x}
        y={sizeSpec.headline.y + 66}
        width={sizeSpec.headline.w * 0.92}
        height={48}
        rx={10}
        fill={textHex}
        fillOpacity={0.8}
      />
    </svg>
  );
};
