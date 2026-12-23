import { useCallback, useEffect, useRef, useState } from 'react'

declare const __CK_APP_VERSION__: string
export const APP_VERSION = __CK_APP_VERSION__

// App forms opt in with data-ck-protect; editing them makes updates wait.
export function hasUnsavedWork(): boolean {
  return Boolean(document.querySelector('[data-ck-protect][data-ck-dirty="true"]'))
}

export function useAppUpdates() {
  const [available, setAvailable] = useState(false)
  const [checking, setChecking] = useState(false)
  const [notice, setNotice] = useState('')
  const [latestVersion, setLatestVersion] = useState<string | null>(null)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const activatingRef = useRef(false)
  const checkingRef = useRef(false)

  const check = useCallback(async () => {
    if (checkingRef.current || !navigator.onLine) return
    checkingRef.current = true
    setChecking(true)
    try {
      const response = await fetch('/version.json', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
      if (response.ok) {
        const body: unknown = await response.json()
        const remote = body && typeof body === 'object' && 'version' in body ? String(body.version) : ''
        if (remote && remote !== APP_VERSION) {
          setLatestVersion(remote)
          setAvailable(true)
        }
      }
      if (registrationRef.current) {
        await registrationRef.current.update()
        if (registrationRef.current.waiting) setAvailable(true)
      }
    } catch { /* Offline and transient build checks must not interrupt the app. */ }
    finally { checkingRef.current = false; setChecking(false) }
  }, [])

  useEffect(() => {
    if (!import.meta.env.PROD) return
    let cancelled = false
    let reg: ServiceWorkerRegistration | null = null
    const listenForWaiting = (registration: ServiceWorkerRegistration) => {
      if (registration.waiting && navigator.serviceWorker.controller) setAvailable(true)
    }
    const onFound = () => {
      const worker = reg?.installing
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) setAvailable(true)
      })
    }
    const onController = () => { if (activatingRef.current) window.location.reload() }
    navigator.serviceWorker?.addEventListener('controllerchange', onController)
    void (async () => {
      try {
        if ('serviceWorker' in navigator) {
          reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
          if (cancelled) return
          registrationRef.current = reg
          listenForWaiting(reg)
          reg.addEventListener('updatefound', onFound)
        }
        if (!cancelled) void check()
      } catch { if (!cancelled) void check() }
    })()
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    const onOnline = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void check() }, 10 * 60_000)
    return () => {
      cancelled = true
      navigator.serviceWorker?.removeEventListener('controllerchange', onController)
      reg?.removeEventListener('updatefound', onFound)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.clearInterval(timer)
    }
  }, [check])

  const apply = useCallback(async () => {
    if (hasUnsavedWork()) {
      setNotice('You have unsaved changes. Save or cancel your edits before updating Chai Khapa.')
      return
    }
    setNotice('')
    activatingRef.current = true
    if (registrationRef.current?.waiting) {
      registrationRef.current.waiting.postMessage({ type: 'SKIP_WAITING' })
      window.setTimeout(() => { if (activatingRef.current) window.location.reload() }, 3500)
    } else window.location.reload()
  }, [])

  return { available, checking, notice, latestVersion, installedVersion: APP_VERSION, check, apply, dismiss: () => setAvailable(false) }
}

export function installFormDirtyTracking(): () => void {
  function mark(event: Event) {
    const target = event.target
    if (!(target instanceof Element)) return
    const form = target.closest('form[data-ck-protect]')
    const settlement = target.closest('[data-ck-protect="settlement"]')
    if (form) form.setAttribute('data-ck-dirty', 'true')
    else if (settlement && event.type !== 'click') settlement.setAttribute('data-ck-dirty', 'true')
  }
  // Covers amount changes, checked attendees and add/remove contributor clicks.
  document.addEventListener('input', mark, true)
  document.addEventListener('change', mark, true)
  document.addEventListener('click', mark, true)
  return () => {
    document.removeEventListener('input', mark, true)
    document.removeEventListener('change', mark, true)
    document.removeEventListener('click', mark, true)
  }
}
