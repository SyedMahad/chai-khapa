// Chai Khapa Web Push dispatcher (Supabase Edge / Deno).
// Called ONLY by a server-side secret from Cron or a database webhook.
// Keeps the database-backed notifications inbox authoritative.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const url = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY')
const pushToken = Deno.env.get('PUSH_DISPATCH_TOKEN')
const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
const subject = Deno.env.get('VAPID_SUBJECT')

function authorized(req: Request) {
  const provided = req.headers.get('Authorization') || ''
  // Secret comparison only for sufficiently long, server-generated tokens.
  if (!pushToken || pushToken.length < 32 || !provided.startsWith('Bearer ')) return false
  const actual = new TextEncoder().encode(provided.slice(7))
  const expected = new TextEncoder().encode(pushToken)
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i]
  return diff === 0
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (!authorized(request)) return new Response('Unauthorized', { status: 401 })
  if (!url || !serviceKey || !publicKey || !privateKey || !subject) return new Response('Push secrets not configured', { status: 503 })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  webpush.setVapidDetails(subject, publicKey, privateKey)

  const cutoff = new Date(Date.now() - 3 * 24 * 3600_000).toISOString()
  // Small-group bound. Inbox never disappears even if push expires or the send fails.
  const { data: notifications, error: findError } = await admin.from('notifications')
    .select('id,recipient_user_id,created_at,title,body,target_type,target_id,group_id')
    .gte('created_at', cutoff).order('created_at', { ascending: false }).limit(250)
  if (findError) { console.error('push queue query failed', findError); return new Response('Queue failed', { status: 500 }) }

  let delivered = 0, failed = 0, skipped = 0
  for (const notification of notifications ?? []) {
    const { data: devices, error } = await admin.from('push_subscriptions')
      .select('id,endpoint,p256dh,auth,created_at').eq('user_id', notification.recipient_user_id)
      .lte('created_at', notification.created_at)
    if (error) { failed++; console.error('Push devices lookup failed', error); continue }
    for (const device of devices ?? []) {
      // Atomically claim a device delivery even if Cron and webhook run together.
      const { data: claimed, error: claimError } = await admin.rpc('claim_push_delivery', {
        p_notification_id: notification.id, p_subscription_id: device.id,
      })
      if (claimError || !claimed) { skipped++; if (claimError) console.error('Push claim failed', claimError); continue }
      try {
        const url = notification.target_type === 'settlement_transfer' && notification.target_id
          ? `/app/dues?transfer=${notification.target_id}`
          : notification.target_type === 'expense' ? '/app/activity' : '/app/groups'
        const withGroup = notification.group_id ? `${url}${url.includes('?') ? '&' : '?'}group=${notification.group_id}` : url
        await webpush.sendNotification({
          endpoint: device.endpoint,
          keys: { p256dh: device.p256dh, auth: device.auth },
        }, JSON.stringify({ title: notification.title, body: notification.body, url: withGroup, tag: `ck-${notification.id}` }), { TTL: 86400, urgency: 'normal' })
        await admin.from('push_delivery_log').update({ state: 'delivered', updated_at: new Date().toISOString(), last_error: null })
          .eq('notification_id', notification.id).eq('subscription_id', device.id)
        delivered++
      } catch (e) {
        const status = Number((e as { statusCode?: number }).statusCode || 0)
        const expired = status === 404 || status === 410
        const { data: entry } = await admin.from('push_delivery_log').select('attempts')
          .eq('notification_id', notification.id).eq('subscription_id', device.id).single()
        const attempts = entry?.attempts ?? 1
        await admin.from('push_delivery_log').update({
          state: expired || attempts >= 5 ? 'dead' : 'failed',
          updated_at: new Date().toISOString(),
          next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000).toISOString(),
          last_error: `HTTP ${status || 'unknown'}`,
        }).eq('notification_id', notification.id).eq('subscription_id', device.id)
        if (expired) await admin.from('push_subscriptions').delete().eq('id', device.id)
        failed++
        console.warn('Web Push delivery failed', { status, notification_id: notification.id })
      }
    }
  }
  return Response.json({ delivered, failed, skipped })
})
