export interface BossItem {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  vkUrl: string;
}

export interface BackgroundItem {
  id: string;
  name: string;
  image: string;
  isClassic?: boolean;
}

export type PosterFormat = 'landscape' | 'portrait';

export interface SelectedBoss {
  boss: BossItem;
  /** Normalized X position (0..1) */
  x: number;
  /** Normalized Y position (0..1) */
  y: number;
  /** Relative scale multiplier */
  scale: number;
  flipX: boolean;
}

export interface PosterTextConfig {
  stampText: string;
  titleText: string;
  targetText: string;
  raiderText: string;
  titleSize: number;
  targetSize: number;
  raiderSize: number;
  targetColor: string;
}

export const FORMAT_DIMENSIONS: Record<PosterFormat, { width: number; height: number; label: string }> = {
  landscape: { width: 1280, height: 720, label: 'Горизонтальный (16:9)' },
  portrait: { width: 720, height: 1280, label: 'Вертикальный (9:16)' },
};
