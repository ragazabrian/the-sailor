export type CaptionSize = 'standard' | 'large' | 'xlarge' | 'off';
export type GuidanceMode = 'on' | 'minimal';
export type QualityPreset = 'performance' | 'high' | 'ultra';

export interface GameSettings {
  masterVolume: number;
  ambienceVolume: number;
  dialogueVolume: number;
  lookSpeed: number;
  sway: number;
  grain: number;
  exposure: number;
  captions: CaptionSize;
  guidance: GuidanceMode;
  quality: QualityPreset;
  invertY: boolean;
  lightning: boolean;
  showFps: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 90,
  ambienceVolume: 80,
  dialogueVolume: 95,
  lookSpeed: 100,
  sway: 85,
  grain: 75,
  exposure: 105,
  captions: 'standard',
  guidance: 'on',
  quality: 'high',
  invertY: false,
  lightning: true,
  showFps: false,
};

export interface SaveData {
  chapter: number;
  highestChapter: number;
  mugsPoured: boolean;
  radioTuned: boolean;
  beaconsLocked: number;
  discoveredLogs: string[];
  ending: string | null;
}

export const DEFAULT_SAVE: SaveData = {
  chapter: 0,
  highestChapter: 0,
  mugsPoured: false,
  radioTuned: false,
  beaconsLocked: 0,
  discoveredLogs: [],
  ending: null,
};

const SETTINGS_KEY = 'the-sailor-settings-v1';
const SAVE_KEY = 'the-sailor-save-v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage errors
  }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return { ...DEFAULT_SAVE, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function persistSave(d: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch {
    // ignore storage errors
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export interface ChapterMeta {
  index: number;
  code: string;
  title: string;
  timeLabel: string;
  zone: string;
  task: string;
  stormIntensity: number;
}

export const CHAPTERS: ChapterMeta[] = [
  {
    index: 0,
    code: '01 · TWO FOR TEA',
    title: 'Two for tea',
    timeLabel: 'TUESDAY AFTERNOON · 16:40',
    zone: 'GALLEY',
    task: 'Pour two mugs of tea at the stove',
    stormIntensity: 0.35,
  },
  {
    index: 1,
    code: '02 · THE DEAD CHANNEL',
    title: 'The dead channel',
    timeLabel: 'TUESDAY DUSK · 19:12',
    zone: 'RADIO ROOM',
    task: 'Tune the shortwave dial to 156.800 MHz',
    stormIntensity: 0.62,
  },
  {
    index: 2,
    code: '03 · BEARING ZERO-TWO',
    title: 'Bearing zero-two',
    timeLabel: 'TUESDAY NIGHT · 23:48',
    zone: 'EXTERIOR CATWALK',
    task: 'Open the bulkhead hatch & sight 3 beacons (Z / Right-Click)',
    stormIntensity: 0.92,
  },
  {
    index: 3,
    code: '04 · THE AUTOMATIC LIGHT',
    title: 'The automatic light',
    timeLabel: 'WEDNESDAY DAWN · 05:14',
    zone: 'CONTROL BREAKER BAY',
    task: 'Engage the breaker console & make the final call',
    stormIntensity: 0.78,
  },
];
