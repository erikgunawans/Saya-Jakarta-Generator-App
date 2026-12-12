import React from 'react';
import {
  ABAD_HAND_PATH,
  AbadBgKey,
  AbadHandColorKey,
  AbadSizeSpec,
  CoBrandingLockupId,
  CoBrandingSystemId,
  ColourScheme,
  LayoutTemplate,
  PALETTE,
  QUOTE_MARKS,
  RESONANCE_HAND,
  getAbadHeadlineHexOnBg,
  getContrastHex,
  getResonanceStyle,
  resolveSchemeColors,
  resolveStrictAbadAccentHex,
  resolveStrictAbadBackgroundHex,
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

interface DeliverableFormatThumbnailProps {
  sizeSpec: AbadSizeSpec;
  background: AbadBgKey;
  handColor: AbadHandColorKey;
  coBrandingSystem: CoBrandingSystemId;
  coBrandingLockup: CoBrandingLockupId;
  hasPartnerLogo?: boolean;
}

/**
 * Miniature SVG ratio & co-branding lockup thumbnail for Chapter 4 & 5 deliverables
 * (Social Media, OOH Horizontal/Vertical Banners, A4/A3 Posters, Event ID Card, and Merchandise).
 */
export const DeliverableFormatThumbnail: React.FC<DeliverableFormatThumbnailProps> = ({
  sizeSpec,
  background,
  handColor,
  coBrandingSystem,
  coBrandingLockup,
  hasPartnerLogo = false,
}) => {
  const bgHex = resolveStrictAbadBackgroundHex(background);
  const accentHex = resolveStrictAbadAccentHex(handColor);
  const fgHex = getAbadHeadlineHexOnBg(background);

  const { width: W, height: H, margin } = sizeSpec;
  const primaryW =
    coBrandingSystem === 'sistem-02'
      ? sizeSpec.logoSpec.sistem02Width
      : sizeSpec.logoSpec.sistem01Width;
  const primaryH = Math.min(
    sizeSpec.logoSpec.maxLogoHeight ?? primaryW * 0.58,
    primaryW * 0.58,
  );
  const clearSpaceX = Math.max(12, primaryW * (19 / 180));
  const crestW = primaryH * 0.78;
  const crestH = primaryH * 0.88;
  const partnerW = Math.min(sizeSpec.logoSpec.partnerWidth, primaryW * 0.85);
  const partnerH = primaryH * 0.76;

  // Hand miniature centered inside handBox
  const hb = sizeSpec.handBox;
  const handScale = Math.min(hb.w / ABAD_HAND_PATH.viewBoxW, hb.h / ABAD_HAND_PATH.viewBoxH);
  const handX = hb.x + (hb.w - ABAD_HAND_PATH.viewBoxW * handScale) / 2;
  const handY = hb.y + (hb.h - ABAD_HAND_PATH.viewBoxH * handScale) / 2;

  const barH = Math.max(24, Math.round(Math.min(W, H) * 0.042));

  // Header lockup coordinates (Jaya Raya ALWAYS strictly to the LEFT of 5 Abad Jakarta)
  let crestX = margin;
  let abadX = margin;
  let partnerX: number | null = null;

  if (coBrandingSystem === 'sistem-02') {
    if (coBrandingLockup === 'center') {
      const groupW =
        crestW + clearSpaceX + primaryW + (hasPartnerLogo ? clearSpaceX + partnerW : 0);
      crestX = Math.max(margin, (W - groupW) / 2);
      abadX = crestX + crestW + clearSpaceX;
      if (hasPartnerLogo) {
        partnerX = abadX + primaryW + clearSpaceX;
      }
    } else {
      crestX = margin;
      abadX = crestX + crestW + clearSpaceX;
      if (hasPartnerLogo) {
        partnerX = Math.max(abadX + primaryW + clearSpaceX, W - margin - partnerW);
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-9 w-auto max-w-14 shrink-0 rounded-xs border border-neutral-300/80 shadow-2xs dark:border-neutral-700"
      aria-hidden="true"
    >
      <rect x={0} y={0} width={W} height={H} fill={bgHex} />

      {/* Simplified 5-finger Hand graphic */}
      <g transform={`translate(${handX} ${handY}) scale(${handScale})`}>
        <path d={ABAD_HAND_PATH.d} fill={accentHex} />
      </g>

      {/* Event ID Card 35×60 mm photo slot indicator when applicable */}
      {sizeSpec.photoSlotBox && (
        <rect
          x={sizeSpec.photoSlotBox.x}
          y={sizeSpec.photoSlotBox.y}
          width={sizeSpec.photoSlotBox.w}
          height={sizeSpec.photoSlotBox.h}
          fill={bgHex}
          fillOpacity={0.35}
          stroke={accentHex}
          strokeWidth={Math.max(16, W * 0.02)}
        />
      )}

      {/* Header Logo Lockup: Sistem 01 vs Sistem 02 */}
      {coBrandingSystem === 'sistem-02' && (
        <rect
          x={crestX}
          y={margin + (primaryH - crestH) / 2}
          width={crestW}
          height={crestH}
          rx={Math.max(8, crestW * 0.2)}
          fill="#F8CC00"
        />
      )}
      <rect
        x={abadX}
        y={margin}
        width={primaryW}
        height={primaryH}
        rx={Math.max(8, primaryH * 0.16)}
        fill={fgHex}
        fillOpacity={0.9}
      />
      {coBrandingSystem === 'sistem-02' && partnerX !== null && (
        <rect
          x={partnerX}
          y={margin + (primaryH - partnerH) / 2}
          width={partnerW}
          height={partnerH}
          rx={Math.max(8, partnerH * 0.18)}
          fill="#139BFA"
          fillOpacity={0.9}
        />
      )}

      {/* Headline skeleton */}
      <rect
        x={margin}
        y={H - margin - barH * 1.1}
        width={Math.min(W - margin * 2, sizeSpec.headline.w * 0.76)}
        height={barH}
        rx={barH * 0.22}
        fill={fgHex}
        fillOpacity={0.85}
      />
    </svg>
  );
};

