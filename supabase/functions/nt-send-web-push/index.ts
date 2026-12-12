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
function adminDestination(type: string): string {
  const t = String(type || "").toLowerCase();
  if (/security|fraud|risk|critical/.test(t)) return "security";
  if (/withdrawal/.test(t)) return "withdrawals";
  if (/submission|appeal/.test(t)) return "submissions";
  if (/new_task/.test(t)) return "tasks";
  if (/marketplace|report|order|product/.test(t)) return "marketplace";
  if (/deposit|payment/.test(t)) return "wallet";
  if (/poster/.test(t)) return "posters";
  if (/new_tasker|new_member/.test(t)) return "users";
  return "notifications";
}
function safeAdminUrl(actionUrl: unknown, type: string): string {
  const fallback = "/admin.html#" + adminDestination(type);
  if (typeof actionUrl !== "string" || !actionUrl.startsWith("/admin.html#")) return fallback;
  try {
    const parsed = new URL(actionUrl, "https://naijatask.com.ng");
    const page = parsed.hash.slice(1);
    if (parsed.origin !== "https://naijatask.com.ng" || !/^[a-z0-9_-]{1,60}$/i.test(page)) return fallback;
    return "/admin.html#" + page;
  } catch { return fallback; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) throw new Error("Push sender is not configured.");
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: config, error: configError } = await admin.rpc("nt_get_web_push_config");
    if (configError || !config) throw new Error("Push credentials are unavailable.");
    const expectedSecret = String(config.nt_push_webhook_secret || "");
    const suppliedSecret = req.headers.get("x-nt-push-secret") || "";
    if (!expectedSecret || !safeEqual(expectedSecret, suppliedSecret)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });

    const body = await req.json();
    const notificationId = Number(body.notification_id);
    const source = body.source === "admin_notifications" ? "admin_notifications" : "notifications";
    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) return Response.json({ error: "Invalid notification id" }, { status: 400, headers: corsHeaders });

    let notification: any = null;
    let recipientIds: string[] = [];
    if (source === "admin_notifications") {
      const { data, error } = await admin.from("admin_notifications").select("id,user_id,type,title,message,action_url,severity,created_at").eq("id", notificationId).maybeSingle();
      if (error) throw error;
      notification = data;
      if (!notification) return Response.json({ ok: true, skipped: "notification_not_found" }, { headers: corsHeaders });
      // notify_active_admins creates one row per administrator. Deliver this row
      // only to its owner; broadcasting each row to every admin caused N×N duplicates.
      if (notification.user_id) {
        const { data: activeAdmin, error: adminError } = await admin.from("admin_users").select("user_id").eq("user_id", notification.user_id).eq("active", true).maybeSingle();
        if (adminError) throw adminError;
        if (activeAdmin?.user_id) recipientIds = [String(activeAdmin.user_id)];
      }
    } else {
      const { data, error } = await admin.from("notifications").select("id,user_id,title,message,type,created_at").eq("id", notificationId).maybeSingle();
      if (error) throw error;
      notification = data;
      if (!notification) return Response.json({ ok: true, skipped: "notification_not_found" }, { headers: corsHeaders });
      recipientIds = [String(notification.user_id)];
    }
    if (!recipientIds.length) return Response.json({ ok: true, sent: 0, skipped: "no_recipients" }, { headers: corsHeaders });
    const { data: subscriptions, error: subscriptionsError } = await admin.from("nt_push_subscriptions").select("id,endpoint,p256dh,auth,user_id").in("user_id", recipientIds);
    if (subscriptionsError) throw subscriptionsError;
    if (!subscriptions?.length) return Response.json({ ok: true, sent: 0, skipped: "no_subscriptions" }, { headers: corsHeaders });

    const vapidDetails = {
      subject: String(config.nt_vapid_subject || "mailto:notifications@naijatask.com.ng"),
      publicKey: String(config.nt_vapid_public_key || ""),
      privateKey: String(config.nt_vapid_private_key || ""),
    };
    if (!vapidDetails.publicKey || !vapidDetails.privateKey) throw new Error("VAPID credentials are incomplete.");
    const isAdmin = source === "admin_notifications";
    const destination = isAdmin ? safeAdminUrl(notification.action_url, notification.type) : (() => {
      const t = String(notification.type || "").toLowerCase();
      if (t === "available_task" || t === "task_slots_added") return "/dashboard.html#availableTasksSection";
      if (t.startsWith("poster_")) return "/poster-dashboard.html#posterProofList";
      if (t.startsWith("market")) return "/marketplace.html";
      if (/wallet|withdraw|deposit/.test(t)) return "/wallet.html";
      return "/notifications.html";
    })();
    const payload = JSON.stringify({
      id: notification.id,
      title: notification.title || (isAdmin ? "NAIJA TASK Admin alert" : "NAIJA TASK update"),
      body: notification.message || "You have a new update.",
      url: destination,
      icon: "/assets/naija-task-logo.svg",
      tag: (isAdmin ? "nt-admin-" : "nt-") + notification.id,
      severity: isAdmin ? (notification.severity === "critical" ? "critical" : "important") : undefined,
    });
    const outcomes = await Promise.all(subscriptions.map(async (sub: any) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
          vapidDetails, TTL: 60 * 60 * 12, urgency: isAdmin && notification.severity === "critical" ? "high" : "normal",
        });
        return { id: sub.id, sent: true };
      } catch (error: any) {
        const status = Number(error?.statusCode || error?.status || 0);
        if (status === 404 || status === 410) await admin.from("nt_push_subscriptions").delete().eq("id", sub.id);
        return { id: sub.id, sent: false, status: status || null };
      }
    }));
    return Response.json({ ok: true, sent: outcomes.filter(x => x.sent).length, failed: outcomes.filter(x => !x.sent).length, source }, { headers: corsHeaders });
  } catch (error) {
    console.error("nt-send-web-push:", error);
    return Response.json({ error: "Push delivery failed" }, { status: 500, headers: corsHeaders });
  }
});
