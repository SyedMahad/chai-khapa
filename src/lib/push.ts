import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim() || ''
const supported = () => typeof window !== 'undefined' && window.isSecureContext &&
  'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator

function urlBase64ToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - input.length % 4) % 4)
  const binary = atob((input + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const buffer = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) buffer[i] = binary.charCodeAt(i)
  return buffer
}

// A phone that installed the PWA before push shipped is still controlled by an
// older worker with no push/notificationclick handlers. Force the freshest
// worker to take over before subscribing, so push actually gets delivered.
async function activateLatestWorker(registration: ServiceWorkerRegistration): Promise<void> {
  try { await registration.update() } catch { /* offline or dev server; ready worker is still usable */ }
  if (!registration.waiting) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 4000)
    navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(timer); resolve() }, { once: true })
    registration.waiting?.postMessage({ type: 'SKIP_WAITING' })
  })
}

export async function forgetDevicePush(userId: string): Promise<void> {
  if (!supported()) return
  try {
    const registration = await navigator.serviceWorker.ready
    const current = await registration.pushManager.getSubscription()
    if (!current) return
    if (supabase) {
      const { error } = await supabase.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', current.endpoint)
      if (error) console.warn('[Chai Khapa] Device deregistration failed; unsubscribing locally', error)
    }
    await current.unsubscribe()
  } catch (error) { console.warn('[Chai Khapa] Could not remove push subscription on sign out', error) }
}

export function usePushNotifications(userId: string | null) {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(supported() ? Notification.permission : 'unsupported')
  // Vite's HMR dev server intentionally does not install a service worker.
  // Test Web Push with `npm run build && npm run preview` (or deployed HTTPS).
  const available = import.meta.env.PROD && supported() && Boolean(publicKey)

  const refresh = useCallback(async () => {
    if (!available || !userId || !supabase) { setEnabled(false); return }
    try {
      const reg = await navigator.serviceWorker.ready
      const subscription = await reg.pushManager.getSubscription()
      if (!subscription) { setEnabled(false); return }
      const { data, error: readError } = await supabase.from('push_subscriptions')
        .select('id').eq('user_id', userId).eq('endpoint', subscription.endpoint).maybeSingle()
      if (readError) throw readError
      setEnabled(Boolean(data))
    } catch { setEnabled(false) }
  }, [available, userId])
  useEffect(() => { void refresh() }, [refresh])

  const enable = async () => {
    if (!available || !userId || !supabase) return
    setBusy(true); setError('')
    try {
      // Permission must originate from the explicit Enable button gesture.
      const value = await Notification.requestPermission()
      setPermission(value)
      if (value !== 'granted') throw new Error('Notifications are disabled in your browser settings.')
      const reg = await navigator.serviceWorker.ready
      await activateLatestWorker(reg)
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
      const json = sub.toJSON()
      if (!json.keys?.auth || !json.keys?.p256dh) throw new Error('Browser did not return the required push keys.')
      const { error: saveError } = await supabase.from('push_subscriptions').upsert({
        user_id: userId, endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth,
        user_agent: navigator.userAgent.slice(0, 500), updated_at: new Date().toISOString(),
      }, { onConflict: 'endpoint' })
      if (saveError) throw saveError
      setEnabled(true)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not enable push notifications.') }
    finally { setBusy(false) }
  }
  const disable = async () => {
    if (!available || !userId || !supabase) return
    setBusy(true); setError('')
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        const { error: removeError } = await supabase.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', sub.endpoint)
        if (removeError) throw removeError
        await sub.unsubscribe()
      }
      setEnabled(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not disable push notifications.') }
    finally { setBusy(false) }
  }

  const instructions = import.meta.env.DEV ? 'For push testing, use npm run build followed by npm run preview, or open the deployed HTTPS app.' :
    !supported() ? 'This browser does not support Web Push in this context. Try an installed PWA or another supported browser.' :
    !publicKey ? 'Push notifications have not been activated by the app administrator yet.' :
      permission === 'denied' ? 'Notifications are blocked. Allow them in your browser or device settings.' :
        /iPhone|iPad|iPod/i.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches
          ? 'On iPhone, first add Chai Khapa to your Home Screen and open it there.' :
          'Receive new chai sessions and payment confirmations even when the app is closed.'
  return { available, enabled, busy, error, permission, instructions, enable, disable, refresh }
}
