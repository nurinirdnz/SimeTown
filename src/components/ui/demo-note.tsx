'use client';

import { Text } from '@/components/ui/localized-text';
import { useApi } from '@/lib/hooks';
import type { Me } from '@/lib/types';

/** True on the hosted demo, where the programme's rules are fixed for every visitor. */
export function useHostedDemo(): boolean {
  return useApi<Me>('/me').data?.hostedDemo ?? false;
}

const NOTES = {
  setting: 'This setting is fixed on the public demo, so every visitor sees the same rules.',
  item: 'This belongs to the shared demo, so it stays as it is for the next visitor.',
};

/** Says why a control next to it is greyed out on the hosted demo. */
export function DemoNote({ kind, className = '' }: { kind: keyof typeof NOTES; className?: string }) {
  return <p className={`text-sm text-ink-500 ${className}`}><Text>{NOTES[kind]}</Text></p>;
}
