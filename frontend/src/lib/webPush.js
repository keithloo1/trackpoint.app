const FALLBACK_VAPID_PUBLIC_KEY =
  'BCEIrj8n2wl9eIAMXSek_wriqHtHI-QiZBH-zjny4jzaYUm4NGlJIYzqiahVeDvZDyT1PsTZw23GJuYCQ7yGcq0';

export const getVapidPublicKey = () => {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY || FALLBACK_VAPID_PUBLIC_KEY).trim();
};

export const isIOSDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
};

export const isStandalonePWA = () => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  );
};

export const isPushSupported = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
};

export const getDeviceLabel = () => {
  if (typeof navigator === 'undefined') return 'Coach Device';
  const ua = navigator.userAgent || '';
  const mode = isStandalonePWA() ? 'App' : 'Browser';
  if (/iPhone/.test(ua)) return `iPhone (${mode})`;
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return `iPad (${mode})`;
  }
  if (/Android/.test(ua)) return `Android (${mode})`;
  if (/Mac/.test(ua)) return `Mac (${mode})`;
  if (/Win/.test(ua)) return `Windows (${mode})`;
  return `Device (${mode})`;
};

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerPushServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Worker is not supported on this browser.');
  }
  const existing = await navigator.serviceWorker.getRegistration('/sw.js');
  if (existing) {
    await existing.update().catch(() => {});
  } else {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  return navigator.serviceWorker.ready;
}

export async function getExistingPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDeviceToPush() {
  if (!isPushSupported()) {
    if (isIOSDevice() && !isStandalonePWA()) {
      throw new Error(
        'On iPhone/iPad, open TrackPoint from your Home Screen icon (Share → Add to Home Screen) to enable lock-screen push alerts.'
      );
    }
    throw new Error('Background push notifications are not supported by this browser.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked for TrackPoint. Enable them in your device/browser settings.'
        : 'Notification permission was dismissed.'
    );
  }

  const registration = await registerPushServiceWorker();
  let subscription = await registration.pushManager.getSubscription();

  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    throw new Error('Missing VAPID public key configuration.');
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
    });
  }

  return {
    subscription,
    json: subscription.toJSON(),
    deviceLabel: getDeviceLabel()
  };
}

export async function unsubscribeDeviceFromPush() {
  const existing = await getExistingPushSubscription();
  if (!existing) return null;
  const endpoint = existing.endpoint;
  await existing.unsubscribe();
  return endpoint;
}

export async function sendServerPush({ trainerId, title, body, url = '/dashboard', tag = 'trackpoint-alert', endpoint = null }) {
  const res = await fetch('/api/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trainerId, title, body, url, tag, endpoint })
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = { error: `HTTP ${res.status}` };
  }
  if (!res.ok) {
    throw new Error(data.error || `Push server returned ${res.status}`);
  }
  return data;
}

export function firePushAlert({ trainerId, title, body, url = '/dashboard', tag = 'trackpoint-live' }) {
  try {
    fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ trainerId, title, body, url, tag })
    }).catch(() => {});
  } catch {
    // Non-blocking background push trigger
  }
}
