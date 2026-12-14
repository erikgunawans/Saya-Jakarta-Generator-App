export type ProductMockup = 'merch-mug' | 'merch-tumbler' | 'merch-emoney';

const WIDTH = 1000;
const HEIGHT = 740;

export function paintCardMockup(canvas: HTMLCanvasElement, artwork: HTMLCanvasElement) {
  if (!artwork.width || !artwork.height) return;
  if (canvas.width !== WIDTH || canvas.height !== HEIGHT) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
  }
  const context = canvas.getContext('2d');
  if (!context) return;
  const ctx = context;
  const backdrop = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  backdrop.addColorStop(0, '#f8fafb');
  backdrop.addColorStop(1, '#cdd7e2');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.filter = 'blur(15px)';
  ctx.fillStyle = '#27384c55';
  ctx.beginPath();
  ctx.ellipse(510, 574, 340, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(500, 365);
  ctx.rotate(-0.065);
  const width = 700;
  const height = width * 54 / 85.6;
  ctx.fillStyle = '#657285';
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2 + 6, width, height, 25);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, 25);
  ctx.clip();
  ctx.drawImage(artwork, -width / 2, -height / 2, width, height);
  const finish = ctx.createLinearGradient(-350, -220, 350, 220);
  finish.addColorStop(0, '#fff3');
  finish.addColorStop(0.5, '#ffffff00');
  finish.addColorStop(1, '#06142726');
  ctx.fillStyle = finish;
  ctx.fillRect(-350, -225, 700, 450);
  ctx.restore();
}

type Drinkware = Exclude<ProductMockup, 'merch-emoney'>;

const DRINKWARE_PHOTOS = {
  'merch-mug': {
    width: 570, height: 451, cropY: 0, cropX: [152, 814],
    centers: [379, 1156], radius: 139, printTop: 103, printBottom: 366,
    topCurve: 24, bottomCurve: 29,
  },
  'merch-tumbler': {
    width: 590, height: 569, cropY: 455, cropX: [118, 809],
    centers: [381, 1154], radius: 93, printTop: 593, printBottom: 794,
    topCurve: 15, bottomCurve: 20,
  },
} as const;

export function paintDrinkwareMockup(canvas: HTMLCanvasElement, artwork: HTMLCanvasElement,
  photo: HTMLImageElement, product: Drinkware, side: boolean) {
  const surface = DRINKWARE_PHOTOS[product];
  const angle = side ? 1 : 0;
  const cropX = surface.cropX[angle];
  const center = surface.centers[angle] - cropX;
  const scale = 2;
  const width = surface.width * scale;
  const height = surface.height * scale;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, cropX, surface.cropY, surface.width, surface.height, 0, 0, width, height);

  // Each view samples its own half of the exported artwork. The tumbler
  // reverse uses the narrower lower section of the product.
  const tumbler = product === 'merch-tumbler';
  const lowerFace = tumbler && side;
  const radius = lowerFace ? 64 : surface.radius;
  const sourceWidth = artwork.width / 2;
  const sourceLeft = side ? sourceWidth : 0;
  const sourceTop = artwork.height * (tumbler ? (side ? 0.75 : 0.09) : 0);
  const sourceHeight = artwork.height * (tumbler ? (side ? 0.25 : 0.59) : 1);
  const printTop = lowerFace ? 855 : surface.printTop;
  const printBottom = lowerFace ? 974 : surface.printBottom;
  // One print pixel has the same physical scale on both axes at the front meridian.
  const centerHeight = (printBottom + surface.bottomCurve) - (printTop + surface.topCurve);
  const printArc = tumbler ? 2.55 : (sourceWidth / sourceHeight) * centerHeight / radius;
  const sampleWidth = Math.max(1, sourceWidth / (radius * scale * printArc));
  ctx.globalCompositeOperation = 'multiply';
  for (let x = Math.ceil((center - radius) * scale); x < (center + radius) * scale; x++) {
    const position = ((x + 0.5) / scale - center) / radius;
    if (Math.abs(position) >= 1) continue;
    const u = Math.asin(position) / printArc + 0.5;
    if (u < 0 || u >= 1) continue;
    const curve = Math.sqrt(1 - position * position);
    const top = (printTop - surface.cropY + (lowerFace ? 9 : surface.topCurve) * curve) * scale;
    const bottom = (printBottom - surface.cropY + (lowerFace ? 10 : surface.bottomCurve) * curve) * scale;
    const sourceX = sourceLeft + Math.min(u * sourceWidth, sourceWidth - sampleWidth);
    ctx.drawImage(artwork, sourceX, sourceTop, sampleWidth, sourceHeight, x, top, 1, bottom - top);
  }
  ctx.restore();
}

export function mugReferenceImages(photo: HTMLImageElement, artwork: HTMLCanvasElement, logoSide: boolean) {
  const surface = DRINKWARE_PHOTOS['merch-mug'];
  const reference = document.createElement('canvas');
  reference.width = surface.width;
  reference.height = surface.height;
  const context = reference.getContext('2d');
  if (!context) throw new Error('Kanvas tidak tersedia.');
  context.drawImage(photo, surface.cropX[logoSide ? 1 : 0], surface.cropY, surface.width, surface.height,
    0, 0, surface.width, surface.height);
  const blank = reference.toDataURL('image/jpeg', 0.92);
  const faceWidth = artwork.width / 2;
  reference.width = Math.min(1000, faceWidth);
  reference.height = Math.round(reference.width * artwork.height / faceWidth);
  context.drawImage(artwork, logoSide ? faceWidth : 0, 0, faceWidth, artwork.height,
    0, 0, reference.width, reference.height);
  return { blank, artwork: reference.toDataURL('image/jpeg', 0.94) };
}
