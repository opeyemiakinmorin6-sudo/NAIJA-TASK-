import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://naijatask.com.ng",
  "Access-Control-Allow-Headers": "content-type, x-nt-push-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) throw new Error("Push sender is not configured.");

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: config, error: configError } = await admin.rpc("nt_get_web_push_config");
    if (configError || !config) throw new Error("Push credentials are unavailable.");
    const expectedSecret = String(config.nt_push_webhook_secret || "");
    const suppliedSecret = req.headers.get("x-nt-push-secret") || "";
    if (!expectedSecret || !safeEqual(expectedSecret, suppliedSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const body = await req.json();
    const notificationId = Number(body.notification_id);
    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return Response.json({ error: "Invalid notification id" }, { status: 400, headers: corsHeaders });
    }

    const { data: notification, error: notificationError } = await admin
      .from("notifications")
      .select("id,user_id,title,message,type,created_at")
      .eq("id", notificationId)
      .maybeSingle();
    if (notificationError) throw notificationError;
    if (!notification) return Response.json({ ok: true, skipped: "notification_not_found" }, { headers: corsHeaders });

    const { data: subscriptions, error: subscriptionsError } = await admin
      .from("nt_push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", notification.user_id);
    if (subscriptionsError) throw subscriptionsError;
    if (!subscriptions?.length) return Response.json({ ok: true, sent: 0, skipped: "no_subscriptions" }, { headers: corsHeaders });

    const vapidDetails = {
      subject: String(config.nt_vapid_subject || "mailto:notifications@naijatask.com.ng"),
      publicKey: String(config.nt_vapid_public_key || ""),
      privateKey: String(config.nt_vapid_private_key || ""),
    };
    if (!vapidDetails.publicKey || !vapidDetails.privateKey) throw new Error("VAPID credentials are incomplete.");

    const urlFor = (type: string) => {
      const t = String(type || "").toLowerCase();
      if (t === "available_task" || t === "task_slots_added") return "/dashboard.html#availableTasksSection";
      if (t.startsWith("poster_")) return "/poster-dashboard.html#posterProofList";
      if (t.startsWith("market")) return "/marketplace.html";
      if (/wallet|withdraw|deposit/.test(t)) return "/wallet.html";
      return "/notifications.html";
    };

    const payload = JSON.stringify({
      id: notification.id,
      title: notification.title || "NAIJA TASK update",
      body: notification.message || "You have a new update.",
      url: urlFor(notification.type),
      icon: "/assets/naija-task-logo.svg",
      tag: "nt-" + notification.id,
    });

    const outcomes = await Promise.all(subscriptions.map(async (sub: any) => {
      const subscription = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      };
      try {
        await webpush.sendNotification(subscription, payload, {
          vapidDetails,
          TTL: 60 * 60 * 12,
          urgency: "high",
        });
        return { id: sub.id, sent: true };
      } catch (error: any) {
        const status = Number(error?.statusCode || error?.status || 0);
        if (status === 404 || status === 410) {
          await admin.from("nt_push_subscriptions").delete().eq("id", sub.id);
        }
        return { id: sub.id, sent: false, status: status || null };
      }
    }));

    return Response.json({
      ok: true,
      sent: outcomes.filter(x => x.sent).length,
      failed: outcomes.filter(x => !x.sent).length,
    }, { headers: corsHeaders });
  } catch (error) {
    console.error("nt-send-web-push:", error);
    return Response.json({ error: "Push delivery failed" }, { status: 500, headers: corsHeaders });
  }
});
