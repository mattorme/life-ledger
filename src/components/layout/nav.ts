export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: 'dashboard' | 'stats' | 'track' | 'goals' | 'insights' | 'finance' | 'ask';
}

/** One definition, consumed by both the web sidebar and the native tab bar. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Dashboard', icon: 'dashboard' },
  { href: '/stats', label: 'Statistics', icon: 'stats' },
  { href: '/track', label: 'Track', icon: 'track' },
  { href: '/finance', label: 'Finance', icon: 'finance' },
  { href: '/goals', label: 'Goals', icon: 'goals' },
  { href: '/insights', label: 'Insights', icon: 'insights' },
  { href: '/ask', label: 'Ask', icon: 'ask' },
];
