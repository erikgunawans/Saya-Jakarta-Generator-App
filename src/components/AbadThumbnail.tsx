import React, { useEffect, useId, useState } from 'react';
import {
  ABAD_HAND_PATH,
  AbadBgKey,
  AbadCropShapeId,
  AbadHandColorKey,
  AbadHandPlacementId,
  AbadHandPresetId,
  AbadHandScaleId,
  AbadLogoLang,
  AbadLogoVariant,
  AbadSizeSpec,
  AbadTemplateId,
  CoBrandingLockupId,
  CoBrandingSystemId,
  PALETTE,
  LOGO_ASSETS,
  PRESET_PHOTOS,
  RESONANCE_RING_PATHS,
  RectBox,
  getAbadFamilyLogoSrc,
  getAbadLogoVariantOnBackground,
  computeAbadHandTransform,
  getAbadHeadlineHexOnBg,
  getAbadResonanceHex,
  resolveAbadGraphicGuardrails,
  resolveStrictAbadAccentHex,
  resolveStrictAbadBackgroundHex,
} from '../templates';
import { computeAbadHeaderPlacement, loadMeasuredLogo, logoClearAreas, MeasuredLogo } from '../utils/renderer';

interface AbadThumbnailProps {
  templateId: AbadTemplateId;
  sizeSpec: AbadSizeSpec;
  background: AbadBgKey;
  handColor: AbadHandColorKey;
  resonanceEnabled: boolean;
  handPreset?: AbadHandPresetId;
  cropShape?: AbadCropShapeId;
  handScale?: AbadHandScaleId;
  handPlacement?: AbadHandPlacementId;
  flipHorizontal?: boolean;
  coBrandingSystem?: CoBrandingSystemId;
  coBrandingLockup?: CoBrandingLockupId;
  logoLang?: AbadLogoLang;
  institutionLogo?: MeasuredLogo | null;
}

export function useMeasuredLogo(src?: string) {
  const [loaded, setLoaded] = useState<{ src: string; logo: MeasuredLogo } | null>(null);
  useEffect(() => {
    let current = true;
    if (src) {
      loadMeasuredLogo(src).then((logo) => {
        if (current) setLoaded({ src, logo });
      }, () => {
        if (current) setLoaded(null);
      });
    }
    return () => {
      current = false;
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.logo : null;
}

export function ThumbnailLogo({ logo, box }: { logo: MeasuredLogo; box: RectBox }) {
  const scale = box.w / logo.cropW;
  return (
    <image
      href={logo.img.src}
      x={box.x - logo.cropX * scale}
      y={box.y - logo.cropY * scale}
      width={logo.fullW * scale}
      height={logo.fullH * scale}
    />
  );
}

interface ThumbnailHeaderProps {
  sizeSpec: AbadSizeSpec;
  logoLang?: AbadLogoLang;
  variant?: AbadLogoVariant;
  coBrandingSystem?: CoBrandingSystemId;
  coBrandingLockup?: CoBrandingLockupId;
  institutionLogo?: MeasuredLogo | null;
  backdropId?: string;
}

export function AbadThumbnailHeader({
  sizeSpec, logoLang = 'id', variant = 'color', coBrandingSystem = 'sistem-01',
  coBrandingLockup = 'left', institutionLogo = null, backdropId,
}: ThumbnailHeaderProps) {
  const logo = useMeasuredLogo(getAbadFamilyLogoSrc(variant, logoLang));
  const withCrest = coBrandingSystem === 'sistem-02';
  const crest = useMeasuredLogo(withCrest ? LOGO_ASSETS.crest : undefined);
  if (!logo || (withCrest && !crest)) return null;
  const placement = computeAbadHeaderPlacement(
    logo, crest, institutionLogo, sizeSpec, logoLang, coBrandingSystem, coBrandingLockup,
  );
  return <>
    {logoClearAreas(placement).map(({ x, y, w, h }) => backdropId ? (
      <svg key={x} x={x} y={y} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`}>
        <use href={`#${backdropId}`} />
      </svg>
    ) : <rect key={x} x={x} y={y} width={w} height={h} fill={variant === 'white' ? PALETTE.ink : PALETTE.white} />)}
    {crest && placement.crestBox && <ThumbnailLogo logo={crest} box={placement.crestBox} />}
    <ThumbnailLogo logo={logo} box={placement.logoBox} />
    {institutionLogo && placement.partnerBox && <ThumbnailLogo logo={institutionLogo} box={placement.partnerBox} />}
  </>;
}

const RESONANCE_INNER_CX = 460 + 873 / 2;
const RESONANCE_INNER_CY = 487 + 1058 / 2;

export const AbadThumbnail: React.FC<AbadThumbnailProps> = ({
  templateId,
  sizeSpec,
  background,
  handColor,
  resonanceEnabled,
  handPreset,
  cropShape,
  handScale,
  handPlacement = 'center',
  flipHorizontal = false,
  coBrandingSystem = 'sistem-01',
  coBrandingLockup = 'left',
  logoLang = 'id',
  institutionLogo = null,
}) => {
  const uid = useId().replace(/:/g, '');
  const canvasClipId = `abad-canvas-${uid}`;
  const backdropId = `abad-bg-${uid}`;
  const handClipId = `abad-hand-${uid}`;

  const bgHex = resolveStrictAbadBackgroundHex(background);
  const handHex = resolveStrictAbadAccentHex(handColor);
  const resHex = getAbadResonanceHex(handColor, background);

  const guardrails = resolveAbadGraphicGuardrails({
    templateId,
    sizeSpec,
    handPreset: handPreset ?? cropShape ?? 'full',
    handScale,
    handPlacement,
    flipHorizontal,
    resonanceRequested: resonanceEnabled,
  });
  const handTransform = computeAbadHandTransform({ sizeSpec, guardrails });

  const localCx = ABAD_HAND_PATH.viewBoxW / 2;
  const localCy = ABAD_HAND_PATH.viewBoxH / 2;
  const sx = handTransform.flipHorizontal ? -handTransform.scaleX : handTransform.scaleX;
  const sy = handTransform.scaleY;
  const svgHandTransform = `translate(${handTransform.centerX} ${handTransform.centerY}) rotate(${handTransform.canvasRotationDeg}) scale(${sx} ${sy}) translate(${-localCx} ${-localCy})`;

  const resScaleMag = handTransform.drawW / 873;
  const resSx = handTransform.flipHorizontal ? -resScaleMag : resScaleMag;
  const resSy = handTransform.drawH / 1058;
  const svgResonanceTransform = `translate(${handTransform.centerX} ${handTransform.centerY}) scale(${resSx} ${resSy}) translate(${-RESONANCE_INNER_CX} ${-RESONANCE_INNER_CY})`;
  const thumbRingStrokeInResSpace = Math.max(8, 12 / Math.max(0.15, resScaleMag));

  const textHex = templateId === 'H3' ? PALETTE.white : getAbadHeadlineHexOnBg(background);
  const box = handTransform.unrotatedBox;
  const photoSrc = PRESET_PHOTOS[3].src;

  const barH = Math.max(36, Math.round(sizeSpec.headline.maxSize * 0.68));

  return (
    <svg
      viewBox={`0 0 ${sizeSpec.width} ${sizeSpec.height}`}
      className="h-auto max-h-14 w-auto max-w-full rounded border border-[#0C121D] dark:border-white"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={canvasClipId}>
          <rect x={0} y={0} width={sizeSpec.width} height={sizeSpec.height} />
        </clipPath>
        <clipPath id={handClipId}>
          <path d={ABAD_HAND_PATH.d} transform={svgHandTransform} />
        </clipPath>
        <g id={backdropId}>
          <rect width={sizeSpec.width} height={sizeSpec.height} fill={bgHex} />
          {templateId === 'H3' && <image href={photoSrc} width={sizeSpec.width} height={sizeSpec.height}
            preserveAspectRatio="xMidYMid slice" />}
        </g>
      </defs>

      <g clipPath={`url(#${canvasClipId})`}>
        <use href={`#${backdropId}`} />

        {templateId === 'H3' ? (
          <path d={ABAD_HAND_PATH.d} transform={svgHandTransform} fill={handHex} />
        ) : (
          <>
            {guardrails.effectiveResonance && !handTransform.isCropped && (
              <g
                transform={svgResonanceTransform}
                fill="none"
                stroke={resHex}
                strokeOpacity={1}
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                {RESONANCE_RING_PATHS.map((d, idx) => (
                  <path key={idx} d={d} strokeWidth={thumbRingStrokeInResSpace} />
                ))}
              </g>
            )}

            <path
              d={ABAD_HAND_PATH.d}
              transform={svgHandTransform}
              fill={handHex}
              fillOpacity={1}
            />

            {sizeSpec.photoSlotBox && templateId === 'H1' ? (
              <rect
                x={sizeSpec.photoSlotBox.x}
                y={sizeSpec.photoSlotBox.y}
                width={sizeSpec.photoSlotBox.w}
                height={sizeSpec.photoSlotBox.h}
                fill={getAbadHeadlineHexOnBg(background)}
                stroke={handHex}
                strokeWidth={Math.max(16, sizeSpec.width * 0.018)}
              />
            ) : (
              <>
                {templateId === 'H1' && !handTransform.isCropped && (
                  <g fill={getAbadHeadlineHexOnBg(background)}>
                    <circle
                      cx={box.x + box.w * 0.5}
                      cy={box.y + box.h * 0.24}
                      r={box.w * 0.16}
                    />
                    <rect
                      x={box.x + box.w * 0.26}
                      y={box.y + box.h * 0.42}
                      width={box.w * 0.48}
                      height={box.h * 0.5}
                      rx={box.w * 0.16}
                      clipPath={`url(#${handClipId})`}
                    />
                  </g>
                )}

                {templateId === 'H1' && handTransform.isCropped && (
                  <g fill={getAbadHeadlineHexOnBg(background)}>
                    <circle
                      cx={sizeSpec.width * 0.5}
                      cy={sizeSpec.height * 0.36}
                      r={Math.min(sizeSpec.width, sizeSpec.height) * 0.08}
                    />
                    <rect
                      x={sizeSpec.width * 0.5 - Math.min(sizeSpec.width, sizeSpec.height) * 0.13}
                      y={sizeSpec.height * 0.46}
                      width={Math.min(sizeSpec.width, sizeSpec.height) * 0.26}
                      height={sizeSpec.height * 0.28}
                      rx={Math.min(sizeSpec.width, sizeSpec.height) * 0.09}
                    />
                  </g>
                )}
              </>
            )}

            {templateId === 'H2' && !handTransform.isCropped && (
              <g clipPath={`url(#${handClipId})`}>
                <image href={photoSrc} x={box.x} y={box.y} width={box.w} height={box.h}
                  preserveAspectRatio="xMidYMid slice" />
              </g>
            )}
          </>
        )}

        {/* Bottom-left headline bars */}
        <rect
          x={sizeSpec.headline.x}
          y={sizeSpec.headline.y}
          width={sizeSpec.headline.w * 0.78}
          height={barH}
          rx={barH * 0.2}
          fill={textHex}
        />
        <rect
          x={sizeSpec.headline.x}
          y={sizeSpec.headline.y + barH * 1.35}
          width={sizeSpec.headline.w * 0.92}
          height={barH}
          rx={barH * 0.2}
          fill={textHex}
        />
        <AbadThumbnailHeader sizeSpec={sizeSpec} logoLang={logoLang}
          variant={templateId === 'H3' ? 'white' : getAbadLogoVariantOnBackground(background)}
          coBrandingSystem={coBrandingSystem} coBrandingLockup={coBrandingLockup}
          institutionLogo={institutionLogo} backdropId={backdropId} />
      </g>
    </svg>
  );
};

