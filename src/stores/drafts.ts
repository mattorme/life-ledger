import { create } from 'zustand';
import { todayLocal, type LocalDate } from '@/lib/date';

export interface DraftEntry {
  readonly id: string;
  readonly metricSlug: string;
  readonly value: number;
  readonly date: LocalDate;
  readonly createdAt: number;
}

interface DraftState {
  readonly entries: readonly DraftEntry[];
  readonly add: (metricSlug: string, value: number) => void;
  readonly remove: (id: string) => void;
}

/**
 * Entries logged this session. Client-generated ids mean the eventual sync is
 * an idempotent upsert — see docs/02-architecture.md §7.
 */
export const useDraftStore = create<DraftState>((set) => ({
  entries: [],
  add: (metricSlug, value) =>
    set((s) => ({
      entries: [
        {
          id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
          metricSlug,
          value,
          date: todayLocal(),
          createdAt: Date.now(),
        },
        ...s.entries,
      ],
    })),
  remove: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
}));
