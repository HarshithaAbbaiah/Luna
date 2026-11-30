import type { ISODate } from './dates';
import { DEFAULT_BACKUP, type BackupState } from './backup';

export const FLOWS = ['spotting', 'light', 'medium', 'heavy'] as const;
export type Flow = (typeof FLOWS)[number];

export const SYMPTOMS = [
  'cramps',
  'headache',
  'acne',
  'bloating',
  'fatigue',
  'backPain',
  'breastTenderness',
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export const MOODS = ['happy', 'calm', 'sad', 'anxious', 'irritated'] as const;
export type Mood = (typeof MOODS)[number];

export const FLOW_LABELS: Record<Flow, string> = {
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
};

export const SYMPTOM_LABELS: Record<Symptom, string> = {
  cramps: 'Cramps',
  headache: 'Headache',
  acne: 'Acne',
  bloating: 'Bloating',
  fatigue: 'Fatigue',
  backPain: 'Back pain',
  breastTenderness: 'Breast tenderness',
};

export const MOOD_LABELS: Record<Mood, string> = {
  happy: 'Happy',
  calm: 'Calm',
  sad: 'Sad',
  anxious: 'Anxious',
  irritated: 'Irritated',
};

/** Icon name (see components/Icon.tsx) for each mood. */
export const MOOD_ICON = {
  happy: 'moodHappy',
  calm: 'moodCalm',
  sad: 'moodSad',
  anxious: 'moodAnxious',
  irritated: 'moodIrritated',
} as const satisfies Record<Mood, string>;

/** A recorded period. `end` is undefined while the period is ongoing (or the end wasn't recorded). */
export interface PeriodEntry {
  id: string;
  start: ISODate;
  end?: ISODate;
}

export interface DailyLog {
  date: ISODate;
  flow?: Flow;
  symptoms: Symptom[];
  moods: Mood[];
  /** 1 (very low) – 5 (very high) */
  energy?: number;
  /** 1 (very poor) – 5 (excellent) */
  sleep?: number;
  notes: string;
  updatedAt: number;
}

export interface ReminderSettings {
  enabled: boolean;
  /** Remind this many days before the estimated next period (0 = on the day). */
  periodDaysBefore: number;
  periodReminder: boolean;
  fertileReminder: boolean;
  dailyLogReminder: boolean;
  /** Hour of day (0–23) after which the daily-log reminder may be shown. */
  dailyLogHour: number;
  /** Hide cycle details in notification text (lock-screen privacy). */
  discreet: boolean;
}

export interface PinSettings {
  /** PBKDF2-SHA256 hash, base64. */
  hash: string;
  salt: string;
  iterations: number;
  length: number;
}

export interface Settings {
  /** Typical cycle length, used only until at least one full cycle has been recorded. Undefined = unknown. */
  typicalCycleLength?: number;
  /** Typical period length used when an end date wasn't recorded. Undefined = unknown. */
  typicalPeriodLength?: number;
  /** Luteal phase length used to estimate ovulation (default 14). */
  lutealLength: number;
  weekStartsOn: 0 | 1;
  showFertility: boolean;
  reminders: ReminderSettings;
  pin?: PinSettings;
  /** Auto-lock after this many minutes in the background (0 = only on launch). */
  autoLockMinutes: number;
  /** Backup reminder state – device-specific, never taken from an imported file. */
  backup: BackupState;
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lutealLength: 14,
  weekStartsOn: 1,
  showFertility: true,
  reminders: {
    enabled: false,
    periodDaysBefore: 2,
    periodReminder: true,
    fertileReminder: false,
    dailyLogReminder: false,
    dailyLogHour: 20,
    discreet: false,
  },
  autoLockMinutes: 1,
  backup: DEFAULT_BACKUP,
  onboarded: false,
};
