import {
  getBackendMode,
  getOrCreateClientDeviceId,
  recordCloudInteraction,
} from './contestApi.ts';
import type { InteractionEventType } from '../types/contest.ts';

export function trackInteraction(
  eventType: Extract<
    InteractionEventType,
    'page_view' | 'whatsapp_share_click' | 'website_click' | 'quiz_started'
  >,
  step: string,
  sessionToken?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    if (getBackendMode() === 'cloud') {
      void recordCloudInteraction(eventType, step);
      return;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }
    fetch('/api/analytics/track', {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        eventType,
        step,
        clientDeviceId: getOrCreateClientDeviceId(),
      }),
    })
      .then((res) => {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok && !ct.includes('application/json')) {
          void recordCloudInteraction(eventType, step);
        }
      })
      .catch(() => {
        void recordCloudInteraction(eventType, step);
      });
  } catch {
    // Non-blocking analytics
  }
}
