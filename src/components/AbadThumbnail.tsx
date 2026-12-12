import React, { useId } from 'react';
import {
  ABAD_HAND_PATH,
  AbadBgKey,
  AbadCropShapeId,
  AbadHandColorKey,
  AbadHandPlacementId,
  AbadHandPresetId,
  AbadHandScaleId,
  AbadSizeSpec,
  AbadTemplateId,
  CoBrandingLockupId,
  CoBrandingSystemId,
  PALETTE,
  RESONANCE_HAND,
  computeAbadHandTransform,
  getAbadHeadlineHexOnBg,
  getAbadResonanceHex,
  resolveAbadGraphicGuardrails,
  resolveStrictAbadAccentHex,
  resolveStrictAbadBackgroundHex,
} from '../templates';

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
  hasPartnerLogo?: boolean;
}

const EXACT_5_RESONANCE_RINGS = RESONANCE_HAND.paths.slice(1, 6);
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
  hasPartnerLogo = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const canvasClipId = `abad-canvas-${uid}`;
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
  const logoHex =
    templateId === 'H3' ? PALETTE.white : background === 'white' ? PALETTE.ink : PALETTE.white;

  const box = handTransform.unrotatedBox;
  const { width: W, margin } = sizeSpec;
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

  const barH = Math.max(36, Math.round(sizeSpec.headline.maxSize * 0.68));

  return (
    <svg
      viewBox={`0 0 ${sizeSpec.width} ${sizeSpec.height}`}
      className="h-auto max-h-14 w-auto max-w-full rounded border border-neutral-200 shadow-2xs dark:border-neutral-700"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={canvasClipId}>
          <rect x={0} y={0} width={sizeSpec.width} height={sizeSpec.height} />
        </clipPath>
        <clipPath id={handClipId}>
          <path d={ABAD_HAND_PATH.d} transform={svgHandTransform} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${canvasClipId})`}>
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
            <circle
              cx={sizeSpec.width * 0.52}
              cy={sizeSpec.height * 0.44}
              r={Math.min(sizeSpec.width, sizeSpec.height) * 0.34}
              fill="#64748b"
            />
            <path d={ABAD_HAND_PATH.d} transform={svgHandTransform} fill={handHex} fillOpacity={1} />
          </>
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
                {EXACT_5_RESONANCE_RINGS.map((d, idx) => (
                  <path key={idx} d={d} strokeWidth={thumbRingStrokeInResSpace} />
                ))}
              </g>
            )}

            <path
              d={ABAD_HAND_PATH.d}
              transform={svgHandTransform}
              fill={templateId === 'H2' ? '#64748b' : handHex}
              fillOpacity={1}
            />

            {sizeSpec.photoSlotBox && templateId === 'H1' ? (
              <rect
                x={sizeSpec.photoSlotBox.x}
                y={sizeSpec.photoSlotBox.y}
                width={sizeSpec.photoSlotBox.w}
                height={sizeSpec.photoSlotBox.h}
                fill={background === 'white' ? '#334155' : '#cbd5e1'}
                fillOpacity={0.65}
                stroke={handHex}
                strokeWidth={Math.max(16, sizeSpec.width * 0.018)}
              />
            ) : (
              <>
                {templateId === 'H1' && !handTransform.isCropped && (
                  <g fill={background === 'white' ? '#334155' : '#cbd5e1'}>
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
                  <g fill={background === 'white' ? '#334155' : '#cbd5e1'}>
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
                <circle
                  cx={box.x + box.w * 0.5}
                  cy={box.y + box.h * 0.48}
                  r={box.w * 0.28}
                  fill="#e2e8f0"
                />
              </g>
            )}
          </>
        )}

        {/* Header Logo Lockup: Sistem 01 Standalone vs Sistem 02 (Jaya Raya strictly on LEFT) */}
        {coBrandingSystem === 'sistem-02' && (
          <rect
            x={crestX}
            y={margin + (primaryH - crestH) / 2}
            width={crestW}
            height={crestH}
            rx={Math.max(10, crestW * 0.2)}
            fill="#F8CC00"
            fillOpacity={0.95}
          />
        )}
        <rect
          x={abadX}
          y={margin}
          width={primaryW}
          height={primaryH}
          rx={Math.max(10, primaryH * 0.16)}
          fill={logoHex}
          fillOpacity={0.92}
        />
        {coBrandingSystem === 'sistem-02' && partnerX !== null && (
          <rect
            x={partnerX}
            y={margin + (primaryH - partnerH) / 2}
            width={partnerW}
            height={partnerH}
            rx={Math.max(10, partnerH * 0.18)}
            fill="#139BFA"
            fillOpacity={0.92}
          />
        )}

        {/* Bottom-left headline bars */}
        <rect
          x={sizeSpec.headline.x}
          y={sizeSpec.headline.y}
          width={sizeSpec.headline.w * 0.78}
          height={barH}
          rx={barH * 0.2}
          fill={textHex}
          fillOpacity={0.92}
        />
        <rect
          x={sizeSpec.headline.x}
          y={sizeSpec.headline.y + barH * 1.35}
          width={sizeSpec.headline.w * 0.92}
          height={barH}
          rx={barH * 0.2}
          fill={textHex}
          fillOpacity={0.8}
        />
      </g>
    </svg>
  );
};

