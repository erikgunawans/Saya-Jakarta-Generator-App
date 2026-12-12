import React from 'react';
import {
  ABAD_HAND_PATH,
  AbadBgKey,
  AbadHandColorKey,
  AbadLogoLang,
  AbadSizeSpec,
  CoBrandingLockupId,
  CoBrandingSystemId,
  ColourScheme,
  LayoutTemplate,
  LOGO_ASSETS,
  PALETTE,
  QUOTE_MARKS,
  RESONANCE_HAND,
  RESONANCE_RING_PATHS,
  getAbadLogoSrc,
  getAbadLogoVariantOnBackground,
  getSayaJakartaLogoSrc,
  getAbadHeadlineHexOnBg,
  getContrastHex,
  getResonanceStyle,
  resolveSchemeColors,
  resolveStrictAbadAccentHex,
  resolveStrictAbadBackgroundHex,
} from '../templates';
import { computeAbadLogoPlacement, type MeasuredLogo } from '../utils/renderer';
import { AbadThumbnailHeader, ThumbnailLogo, useMeasuredLogo } from './AbadThumbnail';

interface LayoutThumbnailProps {
  layout: LayoutTemplate;
  logoLang?: AbadLogoLang;
  scheme: ColourScheme;
}

export const LayoutThumbnail: React.FC<LayoutThumbnailProps> = ({ layout, scheme, logoLang = 'id' }) => {
  const colors = resolveSchemeColors(layout, scheme);
  const textHex = getContrastHex(colors.quotePanelBg);
  const resonanceStyle = getResonanceStyle(colors.quotePanelBg);

  const abadCenterX = layout.abad.x + layout.abad.w / 2;
  const abadInPhotoPanel =
    !layout.isSingleBackground &&
    abadCenterX >= layout.photoPanel.x &&
    abadCenterX <= layout.photoPanel.x + layout.photoPanel.w;
  const abadBg = abadInPhotoPanel ? colors.photoPanelBg : colors.quotePanelBg;
  const abadLogo = useMeasuredLogo(getAbadLogoSrc(abadBg, logoLang));
  const abad = abadLogo && computeAbadLogoPlacement(abadLogo, {
    x: layout.width - layout.margin,
    y: layout.margin,
    targetWidth: layout.abad.w,
    targetHeight: layout.abad.h,
    alignX: 'right',
    lang: logoLang,
    canvasWidth: layout.width,
    canvasHeight: layout.height,
  });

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
      className="h-auto max-h-14 w-auto max-w-full rounded border border-current"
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
        opacity={resonanceStyle.opacity}
        stroke={resonanceStyle.color}
        fill="none"
      >
        <g transform={`translate(${resX} ${resY}) scale(${resScale})`}>
          {RESONANCE_RING_PATHS.map((d, idx) => (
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

      <image
        href={LOGO_ASSETS.crest}
        x={layout.crest.x}
        y={layout.crest.y}
        width={layout.crest.w}
        height={layout.crest.h}
        preserveAspectRatio="xMinYMin meet"
      />
      {abadLogo && abad && <ThumbnailLogo logo={abadLogo} box={abad.logoBox} />}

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
      />
      <rect
        x={layout.caption.x}
        y={layout.caption.y + 96}
        width={layout.caption.w * 0.65}
        height={44}
        rx={10}
        fill={textHex}
      />

      {/* Dash + Saya••• Jakarta indicator */}
      <rect
        x={layout.dash.x}
        y={layout.dash.y}
        width={layout.dash.w}
        height={layout.dash.h * 2.2}
        fill={textHex}
      />
      <image
        href={getSayaJakartaLogoSrc(colors.quotePanelBg)}
        x={layout.sjLogo.x}
        y={layout.sjLogo.y}
        width={layout.sjLogo.w}
        height={layout.sjLogo.h}
        preserveAspectRatio="xMinYMid meet"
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
  logoLang?: AbadLogoLang;
  institutionLogo?: MeasuredLogo | null;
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
  logoLang = 'id',
  institutionLogo,
}) => {
  const bgHex = resolveStrictAbadBackgroundHex(background);
  const accentHex = resolveStrictAbadAccentHex(handColor);
  const fgHex = getAbadHeadlineHexOnBg(background);

  const { width: W, height: H, margin } = sizeSpec;
  // Hand miniature centered inside handBox
  const hb = sizeSpec.handBox;
  const handScale = Math.min(hb.w / ABAD_HAND_PATH.viewBoxW, hb.h / ABAD_HAND_PATH.viewBoxH);
  const handX = hb.x + (hb.w - ABAD_HAND_PATH.viewBoxW * handScale) / 2;
  const handY = hb.y + (hb.h - ABAD_HAND_PATH.viewBoxH * handScale) / 2;

  const barH = Math.max(24, Math.round(Math.min(W, H) * 0.042));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-9 w-auto max-w-14 shrink-0 rounded-xs border border-current"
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
          stroke={accentHex}
          strokeWidth={Math.max(16, W * 0.02)}
        />
      )}

      <AbadThumbnailHeader
        sizeSpec={sizeSpec}
        logoLang={logoLang}
        variant={getAbadLogoVariantOnBackground(background)}
        coBrandingSystem={coBrandingSystem}
        coBrandingLockup={coBrandingLockup}
        institutionLogo={institutionLogo}
      />

      {/* Headline skeleton */}
      <rect
        x={margin}
        y={H - margin - barH * 1.1}
        width={Math.min(W - margin * 2, sizeSpec.headline.w * 0.76)}
        height={barH}
        rx={barH * 0.22}
        fill={fgHex}
      />
    </svg>
  );
};

