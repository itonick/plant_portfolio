export type PlantStyle = 'filament' | 'particle' | 'wire';

export interface ThemeConfig {
  plantStyle: PlantStyle;
  accent: string;
  glow: number;
}

export const ACCENT_PRESETS = ['#6CFFA8', '#7FE8FF', '#C9A2FF', '#FFE08A'] as const;

export const DEFAULT_CONFIG: ThemeConfig = {
  plantStyle: 'filament',
  accent: ACCENT_PRESETS[0],
  glow: 0.75,
};

const PLANT_STYLES: readonly PlantStyle[] = ['filament', 'particle', 'wire'];

/**
 * Theme variables (handoff: State Management) adjustable via URL query:
 *   ?style=filament|particle|wire
 *   ?accent=7FE8FF   (hex, "#" optional)
 *   ?glow=0.9        (0.2–1.5)
 */
export function readConfig(search: string = window.location.search): ThemeConfig {
  const params = new URLSearchParams(search);
  const config = { ...DEFAULT_CONFIG };

  const style = params.get('style') ?? params.get('plantStyle');
  if (style && (PLANT_STYLES as readonly string[]).includes(style)) {
    config.plantStyle = style as PlantStyle;
  }

  const accent = params.get('accent');
  if (accent && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(accent)) {
    config.accent = accent.startsWith('#') ? accent : `#${accent}`;
  }

  const glow = Number(params.get('glow'));
  if (Number.isFinite(glow) && glow > 0) {
    config.glow = Math.min(1.5, Math.max(0.2, glow));
  }

  return config;
}
