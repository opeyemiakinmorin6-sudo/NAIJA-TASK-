import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const FLW_SECRET = Deno.env.get("FLUTTERWAVE_SECRET_KEY") || Deno.env.get("FLW_SECRET_KEY") || "";
const VTPASS_API_KEY = Deno.env.get("VTPASS_API_KEY") || Deno.env.get("VT_PASS_API_KEY") || "";
const VTPASS_SECRET_KEY = Deno.env.get("VTPASS_SECRET_KEY") || Deno.env.get("VT_PASS_SECRET_KEY") || "";
const VTPASS_BASE = (Deno.env.get("VTPASS_BASE_URL") || Deno.env.get("VT_PASS_BASE_URL") || "").replace(/\/(pay|requery|service-variations)\/?$/, "").replace(/\/$/, "");
const ORIGINS = new Set(["https://naijatask.com.ng", "https://www.naijatask.com.ng"]);
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

function headers(req: Request) {
  const origin = req.headers.get("Origin") || "";
  return {
    ...(ORIGINS.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function reply(req: Request, status: number, data: Record<string, unknown>) {
  return new Response(JSON.stringify(data), { status, headers: headers(req) });
}
function normalizePhone(value: unknown) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("234")) digits = "0" + digits.slice(3);
  else if (digits.length === 10) digits = "0" + digits;
  if (!/^0[789]\d{9}$/.test(digits)) throw new Error("Enter a valid Nigerian mobile number.");
  return digits;
}
function newVtpassRequestId() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
  const stamp = v.year + v.month + v.day + v.hour + v.minute;
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return stamp + Array.from(bytes, b => String(b % 10)).join("");
}
function providerStatus(payload: any) {
  const code = String(payload?.code ?? payload?.response_code ?? "");
  const state = String(payload?.content?.transactions?.status ?? payload?.status ?? "").toLowerCase();
  if (code === "000" && ["delivered", "successful", "success", "completed"].includes(state)) return "successful";
  if (["040", "091", "016", "010", "011", "012", "013", "017", "018", "023", "027"].includes(code)) return "failed";
  if (/fail|error|rejected/.test(state)) return "failed";
  return "pending";
}
async function authenticate(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) throw new Error("Please sign in first.");
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Your session has expired. Sign in again.");
  return data.user;
}
function safeRedirect(value: unknown) {
  let u: URL;
  try { u = new URL(String(value || "")); } catch { throw new Error("A valid return page is required."); }
  if (u.protocol !== "https:" || !ORIGINS.has(u.origin)) throw new Error("Return page must be on the official NAIJA TASK website.");
  return u.toString();
}
async function initiate(user: any, body: any) {
  if (!FLW_SECRET || !VTPASS_API_KEY || !VTPASS_SECRET_KEY || !/^https:\/\/(www\.)?vtpass\.com(\/|$)/i.test(VTPASS_BASE) || /sandbox/i.test(VTPASS_BASE)) {
    throw new Error("Secure Flutterwave or VTpass production configuration is incomplete. No payment was started.");
  }
  const kind = String(body.order_type || "");
  if (!["airtime", "data"].includes(kind)) throw new Error("Choose airtime or data.");
  const phone = normalizePhone(body.phone);
  const { data: settings, error: settingsError } = await admin.from("platform_settings")
    .select("airtime_service_enabled,data_service_enabled").eq("id", 1).maybeSingle();
  if (settingsError || !settings) throw new Error("Airtime and data availability could not be checked.");
  if (kind === "airtime" && settings.airtime_service_enabled !== true) throw new Error("Airtime purchases are currently unavailable.");
  if (kind === "data" && settings.data_service_enabled !== true) throw new Error("Data purchases are currently unavailable.");
  const productId = String(body.product_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(productId)) throw new Error("Choose a valid bundle or network.");
  const { data: product, error: productError } = await admin.from("airtime_data_products")
    .select("id,name,type,product_type,network,amount,provider_amount,service_id,variation_code,active")
    .eq("id", productId).eq("active", true).maybeSingle();
  if (productError || !product || String(product.product_type || product.type).toLowerCase() !== kind) {
    throw new Error("The selected airtime or data bundle is no longer available. Refresh and choose again.");
  }
  if (!product.service_id) throw new Error("The selected network is not configured for delivery.");
  if (kind === "data" && !product.variation_code) throw new Error("The selected data bundle is not configured for delivery.");
  const providerAmount = kind === "airtime" ? Number(body.amount) : Number(product.provider_amount || product.amount);
  if (!Number.isFinite(providerAmount) || providerAmount <= 0 || (kind === "airtime" && (providerAmount < 50 || providerAmount > 50000))) {
    throw new Error("Enter a valid airtime amount between ₦50 and ₦50,000.");
  }
  const total = Math.round(providerAmount * 1.10 * 100) / 100;
  if (!user.email || !String(user.email).includes("@")) throw new Error("Add a valid email address to your account before paying.");
  const redirect = safeRedirect(body.redirect_url);
  const txRef = "NT-AD-" + crypto.randomUUID();
  const requestId = newVtpassRequestId();
  const { error: insertError } = await admin.from("airtime_data_payment_intents").insert({
    user_id: user.id, product_id: product.id, phone_number: phone, order_type: kind,
    provider_amount: providerAmount, total_amount: total, markup_amount: total - providerAmount,
    tx_ref: txRef, request_id: requestId, status: "pending",
  });
  if (insertError) throw new Error("Could not prepare this purchase securely. No payment was started.");
  let response: Response;
  try {
    response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: "Bearer " + FLW_SECRET, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: total, currency: "NGN", redirect_url: redirect,
        payment_options: "card,banktransfer,ussd",
        customer: { email: user.email, name: String(user.user_metadata?.full_name || user.email) },
        customizations: { title: "NaijaOne", description: kind === "airtime" ? "Airtime purchase" : "Data bundle purchase" },
        meta: { user_id: user.id, purpose: "airtime_data", order_type: kind, phone_number: phone },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    await admin.from("airtime_data_payment_intents").update({ status: "initiation_unknown", updated_at: new Date().toISOString() }).eq("tx_ref", txRef);
    throw new Error("Flutterwave did not confirm whether checkout was created. Do not retry this same purchase yet; refresh your orders or contact support.");
  }
  let payload: any;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || payload?.status !== "success" || !payload?.data?.link) {
    await admin.from("airtime_data_payment_intents").update({ status: "initiation_failed", provider_response: payload || {}, updated_at: new Date().toISOString() }).eq("tx_ref", txRef);
    throw new Error(payload?.message || "Flutterwave could not start checkout. No payment was taken.");
  }
  await admin.from("airtime_data_payment_intents").update({ checkout_url: payload.data.link, updated_at: new Date().toISOString() }).eq("tx_ref", txRef);
  return { success: true, payment_url: payload.data.link, tx_ref: txRef, amount: total, provider_amount: providerAmount, network: product.network, product_name: product.name };
}
async function verifyAndFulfil(user: any, txRef: string, transactionId: string) {
  if (!txRef || txRef.length > 200) throw new Error("Missing payment reference.");
  const { data: intent, error: intentError } = await admin.from("airtime_data_payment_intents").select("*")
    .eq("tx_ref", txRef).eq("user_id", user.id).maybeSingle();
  if (intentError || !intent) throw new Error("This payment reference does not belong to your account.");
  if (String(intent.status) === "successful" && intent.order_id) {
    const { data: completed } = await admin.from("airtime_data_orders").select("id,status")
      .eq("id", intent.order_id).maybeSingle();
    return { success: true, status: completed?.status || "successful", order_id: intent.order_id, message: "Payment confirmed and purchase delivered." };
  }
  if (intent.status === "review_required") throw new Error("Your payment is under review. Do not pay again; contact support.");
  const response = await fetch("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef), {
    headers: { Authorization: "Bearer " + FLW_SECRET, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  let provider: any;
  try { provider = await response.json(); } catch { throw new Error("Flutterwave verification is temporarily unavailable. Do not pay again; check this order shortly."); }
  const tx = provider?.data;
  if (!response.ok || provider?.status !== "success" || !tx || String(tx.tx_ref || "") !== txRef) {
    throw new Error("Flutterwave has not confirmed this payment yet. Do not pay again; try checking again shortly.");
  }
  const state = String(tx.status || "").toLowerCase();
  if (state !== "successful") {
    if (["failed", "cancelled", "canceled", "expired", "declined"].includes(state)) {
      await admin.from("airtime_data_payment_intents").update({ status: "payment_failed", provider_status: state, provider_transaction_id: String(tx.id || ""), provider_response: provider, updated_at: new Date().toISOString() }).eq("id", intent.id);
      return { success: false, status: "payment_failed", message: "Flutterwave did not complete the payment. No airtime or data was ordered." };
    }
    return { success: false, status: "pending", message: "Payment is still pending. Do not pay again; check again shortly." };
  }
  const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(intent.total_amount) * 100);
  const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
  if (!tx.id || !amountMatches || !currencyMatches) {
    await admin.from("airtime_data_payment_intents").update({ status: "review_required", provider_status: state, provider_transaction_id: String(tx.id || ""), provider_response: provider, updated_at: new Date().toISOString() }).eq("id", intent.id);
    throw new Error("The verified payment amount or currency does not match. The order is paused for admin review; do not pay again.");
  }
  const { error: paidError } = await admin.from("airtime_data_payment_intents").update({
    status: "paid", provider_status: state, provider_transaction_id: String(tx.id), provider_response: provider, paid_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", intent.id).in("status", ["pending", "initiation_unknown"]);
  if (paidError) throw new Error("Payment is verified but order preparation is still processing. Do not pay again.");
  const { data: reserved, error: reserveError } = await admin.rpc("create_airtime_data_order_from_payment", { p_tx_ref: txRef });
  if (reserveError || !reserved?.order_id) throw new Error("Payment is verified, but delivery preparation needs support review. Do not pay again.");
  const orderId = String(reserved.order_id);
  const { data: order, error: orderError } = await admin.from("airtime_data_orders")
    .select("id,status,request_id,service_id,variation_code,phone_number,network,order_type,provider_amount,product_name")
    .eq("id", orderId).maybeSingle();
  if (orderError || !order) throw new Error("Payment is verified, but the delivery record could not be loaded. Do not pay again.");
  if (["successful", "delivered", "completed"].includes(String(order.status).toLowerCase())) {
    await admin.from("airtime_data_payment_intents").update({ status: "successful", fulfilled_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", intent.id);
    return { success: true, status: "successful", order_id: orderId, message: "Payment confirmed and purchase delivered." };
  }
  if (["successful", "delivered", "completed"].includes(String(order.status).toLowerCase())) {
    await admin.from("airtime_data_payment_intents").update({ status: "successful", fulfilled_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", intent.id);
    return { success: true, status: "successful", order_id: orderId, message: "Payment confirmed and purchase delivered." };
  }
  if (!VTPASS_API_KEY || !VTPASS_SECRET_KEY || !/^https:\/\/(www\.)?vtpass\.com(\/|$)/i.test(VTPASS_BASE) || /sandbox/i.test(VTPASS_BASE)) {
    await admin.from("airtime_data_payment_intents").update({ status: "paid_delivery_review", updated_at: new Date().toISOString() }).eq("id", intent.id);
    throw new Error("Payment is confirmed, but delivery configuration needs review. Do not pay again; contact support.");
  }
  let vtPayload: any = null;
  if (["pending", "submitting"].includes(String(order.status).toLowerCase())) {
    // A previous /pay call may have reached VTpass even if its response was lost.
    // Requery only; never submit the same paid order to /pay a second time.
    try {
      const qr = await fetch(VTPASS_BASE + "/requery", {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": VTPASS_API_KEY, "secret-key": VTPASS_SECRET_KEY, "Accept": "application/json" },
        body: JSON.stringify({ request_id: order.request_id }), signal: AbortSignal.timeout(20000),
      });
      if (!qr.ok) return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. VTpass is still checking delivery; do not pay again." };
      vtPayload = await qr.json();
    } catch {
      return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. VTpass is still checking delivery; do not pay again." };
    }
  } else if (String(order.status).toLowerCase() === "processing") {
    const { data: claimed } = await admin.from("airtime_data_orders").update({ status: "submitting", updated_at: new Date().toISOString() })
      .eq("id", orderId).eq("status", "processing").select("id").maybeSingle();
    if (!claimed) return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. Your delivery request is already being processed; do not pay again." };
    const body: Record<string, unknown> = { request_id: order.request_id, serviceID: order.service_id, billersCode: order.phone_number, phone: order.phone_number, amount: Number(order.provider_amount) };
    if (order.order_type === "data") body.variation_code = order.variation_code;
    try {
      const vr = await fetch(VTPASS_BASE + "/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": VTPASS_API_KEY, "secret-key": VTPASS_SECRET_KEY, "Accept": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
      });
      vtPayload = await vr.json();
      if (!vr.ok) throw new Error("VTpass HTTP " + vr.status);
    } catch {
      await admin.from("airtime_data_orders").update({ status: "pending", provider_reference: order.request_id, provider_response: { note: "VTpass response not confirmed; requery required. Do not submit again.", code: "NETWORK_UNKNOWN" }, updated_at: new Date().toISOString() }).eq("id", orderId);
      await admin.from("airtime_data_payment_intents").update({ status: "pending_delivery", updated_at: new Date().toISOString() }).eq("id", intent.id);
      return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. VTpass is checking delivery; do not pay again." };
    }
  } else {
    return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. Your delivery is being checked; do not pay again." };
  }
  const deliveryStatus = providerStatus(vtPayload);
  await admin.from("airtime_data_orders").update({
    status: deliveryStatus,
    provider_reference: String(vtPayload?.content?.transactions?.transactionId || vtPayload?.requestId || order.request_id),
    provider_response: vtPayload, updated_at: new Date().toISOString(),
  }).eq("id", orderId);
  if (deliveryStatus === "successful") {
    await admin.from("airtime_data_payment_intents").update({ status: "successful", fulfilled_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", intent.id);
    return { success: true, status: "successful", order_id: orderId, message: "Payment confirmed and purchase delivered successfully." };
  }
  if (deliveryStatus === "failed") {
    await admin.from("airtime_data_payment_intents").update({ status: "delivery_failed_review", provider_response: vtPayload, updated_at: new Date().toISOString() }).eq("id", intent.id);
    return { success: false, status: "delivery_failed_review", order_id: orderId, message: "Payment was received, but VTpass declined delivery. Your order has been flagged for refund review. Please contact support; do not pay again." };
  }
  await admin.from("airtime_data_orders").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", orderId);
  await admin.from("airtime_data_payment_intents").update({ status: "pending_delivery", updated_at: new Date().toISOString() }).eq("id", intent.id);
  return { success: true, status: "pending", order_id: orderId, message: "Payment confirmed. Your airtime or data is processing; do not pay again." };
  return { success: true, status: String(order.status), order_id: orderId, message: "Your payment and delivery request are recorded. Check order status shortly." };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(req) });
  if (req.method !== "POST") return reply(req, 405, { success: false, error: "Use POST." });
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY || !FLW_SECRET) return reply(req, 503, { success: false, error: "Payment service configuration is incomplete." });
  try {
    const origin = req.headers.get("Origin") || "";
    if (origin && !ORIGINS.has(origin)) return reply(req, 403, { success: false, error: "This website is not permitted to use payments." });
    const user = await authenticate(req);
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid payment request.");
    const action = String(body.action || "");
    if (action === "initiate") return reply(req, 200, await initiate(user, body));
    if (action === "verify") return reply(req, 200, await verifyAndFulfil(user, String(body.tx_ref || ""), String(body.transaction_id || "")));
    return reply(req, 400, { success: false, error: "Unknown payment action." });
  } catch (error) {
    return reply(req, 400, { success: false, error: error instanceof Error ? error.message : "Payment request failed." });
  }
});
