export const PHOTOGRAPHY_PILLARS = [
  {
    id: 'kota-jakarta', label: 'Kota Jakarta',
    description: 'Suasana pagi di jalan lingkungan Jakarta, dengan cakrawala kota di kejauhan.',
  },
  {
    id: 'transportasi', label: 'Transportasi',
    description: 'Kereta MRT Jakarta melintas di jalur layang di atas jalan kota.',
  },
  {
    id: 'landmark', label: 'Landmark',
    description: 'Monas terlihat dari taman di Medan Merdeka dalam cahaya pagi.',
  },
  {
    id: 'manusia', label: 'Manusia',
    description: 'Potret pedagang Jakarta yang sedang menata barang di pasar lingkungan.',
  },
  {
    id: 'makanan', label: 'Makanan',
    description: 'Kerak telor Betawi yang baru matang, dengan serundeng dan bawang goreng.',
  },
  {
    id: 'budaya', label: 'Budaya',
    description: 'Pertunjukan ondel-ondel Betawi bersama pemusik di halaman kampung Jakarta.',
  },
] as const;

export type PhotoPillarId = (typeof PHOTOGRAPHY_PILLARS)[number]['id'];
export const PHOTO_LOGO_CORNERS = ['top-left', 'top-center', 'top-right'] as const;
export type PhotoLogoCorner = (typeof PHOTO_LOGO_CORNERS)[number];
export const PHOTO_ASPECT_RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'] as const;
export type PhotoAspectRatio = (typeof PHOTO_ASPECT_RATIOS)[number];

const logoZone: Record<PhotoLogoCorner, string> = {
  'top-left': 'upper left, covering the left third of the upper quarter',
  'top-center': 'upper center, covering the middle third of the upper quarter',
  'top-right': 'upper right, covering the right third of the upper quarter',
};

export function buildPhotoPrompt(
  pillar: (typeof PHOTOGRAPHY_PILLARS)[number],
  direction: string,
  corner: PhotoLogoCorner,
  aspectRatio: PhotoAspectRatio,
): string {
  return [
    `Create a single photorealistic editorial photograph for the 5 Abad Jakarta campaign, in a ${aspectRatio} frame.`,
    `Depict Jakarta, Indonesia, within the official photography pillar "${pillar.label}". Default scene: ${pillar.description}`,
    'Use natural light, believable detail and a documentary viewpoint. Keep architecture, culture and everyday activities specific to Jakarta.',
    direction && `Additional scene preference, within this pillar: ${JSON.stringify(direction)}.`,
    `Reserve clean, uncluttered negative space at the ${logoZone[corner]} of the image for a logo to be added later. Use a continuous, low-detail area of even tone. Keep the subject, faces, structures, and strong edges outside that area.`,
    'The photograph itself must contain zero embedded text anywhere: no letters, numerals, signs with writing, logos, watermarks, captions, graphics, or overlays. Do not render a logo in the reserved space.',
  ].filter(Boolean).join('\n');
}
