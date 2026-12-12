import React from 'react';
import {
  ColourScheme,
  LayoutTemplate,
  PALETTE,
  QUOTE_MARKS,
  RESONANCE_HAND,
  getContrastHex,
  getResonanceStyle,
  resolveSchemeColors,
} from '../templates';

interface LayoutThumbnailProps {
  layout: LayoutTemplate;
  scheme: ColourScheme;
}

export const LayoutThumbnail: React.FC<LayoutThumbnailProps> = ({ layout, scheme }) => {
  const colors = resolveSchemeColors(layout, scheme);
  const textHex = getContrastHex(colors.quotePanelBg);
  const resonanceStyle = getResonanceStyle(colors.quotePanelBg);

  const abadCenterX = layout.abad.x + layout.abad.w / 2;
  const abadInPhotoPanel =
    !layout.isSingleBackground &&
    abadCenterX >= layout.photoPanel.x &&
    abadCenterX <= layout.photoPanel.x + layout.photoPanel.w;
  const abadHex = getContrastHex(abadInPhotoPanel ? colors.photoPanelBg : colors.quotePanelBg);

  const crestCenterX = layout.crest.x + layout.crest.w / 2;
  const crestInPhotoPanel =
    !layout.isSingleBackground &&
    crestCenterX >= layout.photoPanel.x &&
    crestCenterX <= layout.photoPanel.x + layout.photoPanel.w;
  const crestHex = getContrastHex(crestInPhotoPanel ? colors.photoPanelBg : colors.quotePanelBg);

  const resScale = layout.resonance.width / RESONANCE_HAND.viewBoxW;
  const resX = layout.resonance.cx - (RESONANCE_HAND.viewBoxW * resScale) / 2;
  const resY = layout.resonance.cy - (RESONANCE_HAND.viewBoxH * resScale) / 2;

  const oqScale = Math.min(
    layout.openQuote.w / QUOTE_MARKS.viewBoxW,
    layout.openQuote.h / QUOTE_MARKS.viewBoxH,
  );
  const cqScale = Math.min(
    layout.closeQuote.w / QUOTE_MARKS.viewBoxW,
    layout.closeQuote.h / QUOTE_MARKS.viewBoxH,
  );

  const clipId = `thumb-qp-${layout.id}`;

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="h-auto max-h-14 w-auto max-w-full rounded border border-neutral-200 shadow-2xs dark:border-neutral-700"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={layout.quotePanel.x}
            y={layout.quotePanel.y}
            width={layout.quotePanel.w}
            height={layout.quotePanel.h}
          />
        </clipPath>
      </defs>

      {layout.isSingleBackground ? (
        <rect
          x={0}
          y={0}
          width={layout.width}
          height={layout.height}
          fill={PALETTE[colors.quotePanelBg]}
        />
      ) : (
        <>
          <rect
            x={layout.photoPanel.x}
            y={layout.photoPanel.y}
            width={layout.photoPanel.w}
            height={layout.photoPanel.h}
            fill={PALETTE[colors.photoPanelBg]}
          />
          <rect
            x={layout.quotePanel.x}
            y={layout.quotePanel.y}
            width={layout.quotePanel.w}
            height={layout.quotePanel.h}
            fill={PALETTE[colors.quotePanelBg]}
          />
        </>
      )}

      {/* Resonansi concentric hand preview */}
      <g
        clipPath={`url(#${clipId})`}
        opacity={Math.min(0.5, resonanceStyle.opacity * 1.5)}
        stroke={resonanceStyle.color}
        fill="none"
      >
        <g transform={`translate(${resX} ${resY}) scale(${resScale})`}>
          {RESONANCE_HAND.paths.map((d, idx) => (
            <path key={idx} d={d} strokeWidth={10 / resScale} />
          ))}
        </g>
      </g>

      <circle
        cx={layout.circle.cx}
        cy={layout.circle.cy}
        r={layout.circle.r}
        fill={PALETTE[colors.circleColor]}
      />

      {/* Top-left crest-dki indicator */}
      <rect
        x={layout.crest.x}
        y={layout.crest.y}
        width={layout.crest.w}
        height={layout.crest.h}
        rx={14}
        fill={crestHex}
        fillOpacity={0.85}
      />

      {/* Top-right 5 Abad logo indicator */}
      <rect
        x={layout.abad.x}
        y={layout.abad.y}
        width={layout.abad.w}
        height={layout.abad.h * 0.85}
        rx={12}
        fill={abadHex}
        fillOpacity={0.85}
      />

      {/* Official Open & Close Quote Marks */}
      <g
        transform={`translate(${layout.openQuote.x} ${layout.openQuote.y}) scale(${oqScale})`}
        fill={PALETTE[colors.quoteMarksColor]}
      >
        <path d={QUOTE_MARKS.openPath} />
      </g>
      <g
        transform={`translate(${layout.closeQuote.x} ${layout.closeQuote.y}) scale(${cqScale})`}
        fill={PALETTE[colors.quoteMarksColor]}
      >
        <path d={QUOTE_MARKS.closePath} />
      </g>

      {/* Caption skeleton bars */}
      <rect
        x={layout.caption.x}
        y={layout.caption.y + 24}
        width={layout.caption.w * 0.85}
        height={44}
        rx={10}
        fill={textHex}
        fillOpacity={0.9}
      />
      <rect
        x={layout.caption.x}
        y={layout.caption.y + 96}
        width={layout.caption.w * 0.65}
        height={44}
        rx={10}
        fill={textHex}
        fillOpacity={0.75}
      />

      {/* Dash + Saya••• Jakarta indicator */}
      <rect
        x={layout.dash.x}
        y={layout.dash.y}
        width={layout.dash.w}
        height={layout.dash.h * 2.2}
        fill={textHex}
      />
      <rect
        x={layout.sjLogo.x}
        y={layout.sjLogo.y}
        width={layout.sjLogo.w * 0.9}
        height={layout.sjLogo.h * 0.85}
        rx={8}
        fill={textHex}
        fillOpacity={0.85}
      />
    </svg>
  );
};
