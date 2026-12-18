export {};

interface CatDrawOptions {
  x: number;
  y: number;
  s: number;
  t: number;
  pose: string;
  look?: { x: number; y: number };
  sx?: number;
  sy?: number;
  rot?: number;
  flip?: boolean;
  dark?: boolean;
  shadow?: boolean;
  stars?: boolean;
  blink?: number;
  peek?: boolean;
}

declare global {
  interface Window {
    MwrtCatArt?: {
      drawCat(ctx: CanvasRenderingContext2D, options: CatDrawOptions): void;
      CAT_POSES: string[];
      version: number;
    };
  }
}
