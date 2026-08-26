import { create } from 'zustand';

export interface RunningTimer {
  readonly metricSlug: string;
  readonly label: string;
  readonly startedAt: number;
}

interface TimerState {
  readonly running: RunningTimer | null;
  readonly start: (metricSlug: string, label: string) => void;
  readonly stop: () => { metricSlug: string; seconds: number } | null;
}

/**
 * Durable local state, deliberately separate from server state. A running
 * timer must survive navigation and never wait on the network.
 */
export const useTimerStore = create<TimerState>((set, get) => ({
  running: null,
  start: (metricSlug, label) =>
    set({ running: { metricSlug, label, startedAt: Date.now() } }),
  stop: () => {
    const running = get().running;
    if (!running) return null;
    set({ running: null });
    return {
      metricSlug: running.metricSlug,
      seconds: Math.round((Date.now() - running.startedAt) / 1000),
    };
  },
}));
