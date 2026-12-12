// Phone notifications (Web Push). Works on Android (Chrome) and on iPhone
// (iOS 16.4+) once the app has been added to the Home Screen.

import { put, get, getVapidPublicKey, cloud } from './store.js';
import { hashStr } from './util.js';

const LOCAL_KEY = 'fp.pushId';

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

/** 'on' | 'off' | 'denied' | 'needs-install' | 'unsupported' | 'local' */
export async function pushState() {
  if (!cloud) return 'local';
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const id = localStorage.getItem(LOCAL_KEY);
    return sub && id && get(id) ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function enablePush(label) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were not allowed. You can turn them on in your phone settings.');
  const key = await getVapidPublicKey();
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Re-subscribe if the server key changed
    const cur = sub.options && sub.options.applicationServerKey;
    if (cur && btoa(String.fromCharCode(...new Uint8Array(cur))).replace(/=+$/, '') !== btoa(String.fromCharCode(...b64ToBytes(key))).replace(/=+$/, '')) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  const j = sub.toJSON();
  const id = 'push-' + hashStr(j.endpoint);
  put('pushsub', { id, endpoint: j.endpoint, keys: j.keys, label: label || 'Phone', createdAt: new Date().toISOString() });
  localStorage.setItem(LOCAL_KEY, id);
}

export async function testNotification() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Festive Planner', {
    body: 'Notifications are working on this phone. 🎄',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: 'test',
  });
}
