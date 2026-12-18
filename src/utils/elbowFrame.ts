// Positions are fractions of the cutout image so they follow the person during zoom and pan.
export interface ElbowPoint {
  x: number;
  y: number;
  size: number;
}
export interface ElbowFrame {
  enabled: boolean;
  points: (ElbowPoint | null)[];
}
export const emptyElbowFrame: ElbowFrame = { enabled: false, points: [null, null] };
