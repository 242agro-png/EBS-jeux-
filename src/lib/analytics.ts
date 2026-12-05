import type { InteractionEventType } from '../types/contest.ts';

function getClientDeviceId(): string {
  try {
    const key = 'ebs_device_uid';
    let val = window.localStorage.getItem(key);
    if (!val) {
      val = `dev_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      window.localStorage.setItem(key, val);
    }
    return val;
  } catch {
    return 'dev_session';
  }
}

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
        clientDeviceId: getClientDeviceId(),
      }),
    }).catch(() => {
      // Non-blocking analytics
    });
  } catch {
    // Non-blocking analytics
  }
}
