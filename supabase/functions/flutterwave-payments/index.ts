import { createClient } from "npm:@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const FLW_SECRET_KEY = Deno.env.get("FLUTTERWAVE_SECRET_KEY") ||
    Deno.env.get("FLW_SECRET_KEY") ||
    "";
const ALLOWED_ORIGINS = new Set([
    "https://naijatask.com.ng",
    "https://www.naijatask.com.ng",
]);
const db = createClient(SUPABASE_URL, SERVICE_KEY);
function cors(req: Request) {
    const origin = req.headers.get("Origin") || "";
    const allowedOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "";
    return {
        ...(allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
        "Content-Type": "application/json",
    };
}
function response(req: Request, data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: cors(req),
    });
}
function errorResponse(req: Request, message: string, status = 400) {
    return response(req, { success: false, error: message }, status);
}
function amountOf(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        throw new Error("The payment amount is invalid.");
    }
    return Math.round(n * 100) / 100;
}
function newReference() {
    return "NT-" + crypto.randomUUID();
}
function safeUrl(value: unknown): string {
    let url: URL;
    try {
        url = new URL(String(value || ""));
    }
    catch {
        throw new Error("A valid payment return URL is required.");
    }
    if (url.protocol !== "https:" ||
        !ALLOWED_ORIGINS.has(url.origin)) {
        throw new Error("The payment return URL must belong to the official NAIJA TASK website.");
    }
    return url.toString();
}
function safeExternalUrl(value: unknown, field: string): string {
    let url: URL;
    try {
        url = new URL(String(value || ""));
    }
    catch {
        throw new Error("Enter a valid " + field + " URL.");
    }
    if (url.protocol !== "https:") {
        throw new Error(field + " URL must use HTTPS.");
    }
    return url.toString();
}
async function settings() {
    const { data, error } = await db
        .from("platform_settings")
        .select("*")
        .limit(1)
        .maybeSingle();
    if (error || !data) {
        throw new Error("Could not load platform settings.");
    }
    return data;
}
async function flutterwave(path: string, options: RequestInit = {}) {
    if (!FLW_SECRET_KEY) {
        throw new Error("Flutterwave secret key is not configured.");
    }
    const result = await fetch("https://api.flutterwave.com/v3" + path, {
        ...options,
        headers: {
            Authorization: "Bearer " + FLW_SECRET_KEY,
            "Content-Type": "application/json",
            ...(options.headers || {}),
        },
    });
    let data: any;
    try {
        data = await result.json();
    }
    catch {
        throw new Error("Flutterwave returned an unreadable response.");
    }
    if (!result.ok) {
        console.error("Flutterwave API error:", data);
        throw new Error(data?.message || "Flutterwave request failed.");
    }
    return data;
}
async function checkout(userId: string, email: string, purpose: string, txRef: string, amount: number, redirectUrl: string, metadata: Record<string, unknown> = {}) {
    if (!email || !email.includes("@")) {
        throw new Error("Your account needs a valid email address.");
    }
    const result = await flutterwave("/payments", {
        method: "POST",
        body: JSON.stringify({
            tx_ref: txRef,
            amount,
            currency: "NGN",
            redirect_url: redirectUrl,
            payment_options: "card,banktransfer,ussd",
            customer: {
                email,
                name: "NAIJA TASK user",
            },
            customizations: {
                title: "NAIJA TASK",
                description: "Payment for " + purpose,
            },
            meta: {
                user_id: userId,
                purpose,
                ...metadata,
            },
        }),
    });
    if (result.status !== "success" || !result.data?.link) {
        throw new Error("Flutterwave did not return a checkout link.");
    }
    return {
        success: true,
        payment_url: result.data.link,
        tx_ref: txRef,
    };
}
/* =========================================================
MEMBERSHIP: ACTIVATION AND VIP
========================================================= */
async function reconcileStaleMembershipPayment(payment: {
    id: string;
    user_id: string;
    purpose: string;
    amount: number | string;
    tx_ref: string;
    created_at: string;
}) {
    const txRef = String(payment.tx_ref || "").trim();
    if (!txRef) return { status: "unresolved" as const };
    // Check Flutterwave immediately on every reconciliation request.
    // A provider response explicitly stating that this exact reference has
    // no transaction is conclusive: checkout did not create a charge, so the
    // pending placeholder can be released immediately. Network/API errors,
    // empty responses, and ambiguous errors remain locked.
    const response = await fetch(
        "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
        { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } }
    );
    let providerResult: any = null;
    try { providerResult = await response.json(); } catch { /* keep the payment locked */ }

    const transaction = providerResult?.data;
    const now = new Date().toISOString();

    if (response.ok && providerResult?.status === "success" && transaction &&
        String(transaction.tx_ref || "") === txRef) {
        const providerStatus = String(transaction.status || "").toLowerCase();
        const transactionId = String(transaction.id || "");
        const amountMatches = Math.round(Number(transaction.amount) * 100) === Math.round(Number(payment.amount) * 100);
        const currencyMatches = String(transaction.currency || "").toUpperCase() === "NGN";

        if (providerStatus === "successful") {
            if (!transactionId || !amountMatches || !currencyMatches) {
                await db.from("membership_payments").update({
                    provider_status: "review_required",
                    provider_transaction_id: transactionId || null,
                    provider_checked_at: now,
                }).eq("id", payment.id).eq("status", "pending");
                return { status: "unresolved" as const };
            }
            await verifyMembership(payment.user_id, payment.purpose, txRef, transactionId);
            await db.from("membership_payments").update({
                provider_status: providerStatus,
                provider_transaction_id: transactionId,
                provider_checked_at: now,
            }).eq("id", payment.id);
            return { status: "successful" as const };
        }

        if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
            const { error } = await db.from("membership_payments").update({
                status: "failed",
                provider_status: providerStatus,
                provider_transaction_id: transactionId || null,
                provider_checked_at: now,
            }).eq("id", payment.id).eq("status", "pending");
            if (error) throw new Error("Flutterwave confirmed the payment failed, but the pending record could not be reset.");
            return { status: "failed" as const };
        }

        await db.from("membership_payments").update({
            provider_status: providerStatus || "pending",
            provider_transaction_id: transactionId || null,
            provider_checked_at: now,
        }).eq("id", payment.id).eq("status", "pending");
        return { status: "pending" as const };
    }

    // Flutterwave's reference-verification endpoint can return 400/404
    // with an explicit "no transaction found" message when no charge exists.
    // Release only for that precise provider-confirmed result; never infer
    // failure from a timeout, generic 400, 401/403, 429, or 5xx response.
    const providerMessage = String(providerResult?.message || providerResult?.error || "").toLowerCase();
    const definitelyNotFound = [400, 404].includes(response.status) &&
        providerResult?.status === "error" &&
        providerResult?.data == null &&
        /(no transaction (was )?found|transaction (was )?not found|transaction does not exist|no transaction exists)/i.test(providerMessage);
    if (definitelyNotFound) {
        const { error } = await db.from("membership_payments").update({
            status: "failed",
            provider_status: "not_found",
            provider_checked_at: now,
        }).eq("id", payment.id).eq("status", "pending").is("flw_transaction_id", null);
        if (error) throw new Error("Flutterwave found no charge, but the pending record could not be reset.");
        return { status: "failed" as const };
    }

    await db.from("membership_payments").update({
        provider_status: "reconciliation_unavailable",
        provider_checked_at: now,
    }).eq("id", payment.id).eq("status", "pending");
    return { status: "unresolved" as const };
}

async function reconcileMembershipForUser(userId: string, purpose: string, txRef: string) {
    if (!["activation", "vip"].includes(purpose) || !txRef || txRef.length > 200) {
        throw new Error("A valid membership payment reference is required.");
    }
    const { data: payment, error } = await db.from("membership_payments")
        .select("id,user_id,purpose,amount,tx_ref,status,created_at,provider_checked_at,flw_transaction_id,verified_at")
        .eq("user_id", userId).eq("purpose", purpose).eq("tx_ref", txRef)
        .maybeSingle();
    if (error || !payment) throw new Error("The pending membership payment could not be found.");
    if (["successful", "verified"].includes(String(payment.status).toLowerCase())) {
        if (purpose === "activation") {
            if (!payment.flw_transaction_id || !payment.verified_at) throw new Error("The earlier activation payment is missing its verification record. Contact support; do not pay again.");
            const { data: activationProfile, error: activationProfileError } = await db.from("profiles").select("role,is_activated").eq("id", userId).maybeSingle();
            if (activationProfileError || !activationProfile || activationProfile.role !== "tasker") throw new Error("The verified activation payment is not linked to a Tasker profile. Contact support.");
            if (activationProfile.is_activated !== true) {
                const { error: restoreError } = await db.from("profiles").update({ is_activated: true }).eq("id", userId).eq("role", "tasker");
                if (restoreError) throw new Error("Your activation payment is verified, but account activation could not be restored. Please retry or contact support.");
            }
        }
        return { success: true, status: "successful", already_verified: true };
    }
    if (String(payment.status).toLowerCase() !== "pending") {
        return { success: false, status: String(payment.status).toLowerCase() };
    }
    // A short server-side cooldown prevents rapid browser polling from repeatedly
    // querying Flutterwave. The signed webhook can still update the row immediately.
    const lastChecked = payment.provider_checked_at ? new Date(payment.provider_checked_at).getTime() : 0;
    if (Number.isFinite(lastChecked) && lastChecked > 0 && Date.now() - lastChecked < 15000) {
        return { success: false, status: "pending" };
    }
    const result = await reconcileStaleMembershipPayment(payment as any);
    return { success: result.status === "successful", status: result.status };
}

async function initiateMembership(user: {
    id: string;
    email?: string;
}, purpose: string, redirectUrl: string) {
    const s = await settings();
    let fee: number;
    if (purpose === "activation") {
        if (s.activation_enabled !== true) {
            throw new Error("Account activation is disabled.");
        }
        fee = amountOf(s.activation_fee);
    }
    else if (purpose === "vip") {
        if (s.vip_enabled !== true) {
            throw new Error("VIP membership is disabled.");
        }
        fee = amountOf(s.vip_price);
    }
    else {
        throw new Error("Unsupported membership type.");
    }
    const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("role, is_activated, is_vip")
        .eq("id", user.id)
        .maybeSingle();
    if (profileError || !profile) {
        throw new Error("Your user profile could not be found.");
    }
    if (purpose === "activation" && profile.role !== "tasker") {
        throw new Error("Tasker activation is available only to Tasker accounts.");
    }
    if (purpose === "activation" && profile.is_activated) {
        throw new Error("Your account is already activated.");
    }
    if (purpose === "vip" && profile.is_vip) {
        throw new Error("Your account already has VIP.");
    }
    if (purpose === "activation") {
        const { data: verifiedPayment, error: verifiedPaymentError } = await db.from("membership_payments")
            .select("tx_ref,status,flw_transaction_id,verified_at")
            .eq("user_id", user.id).eq("purpose", "activation")
            .in("status", ["successful", "verified"])
            .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (verifiedPaymentError) throw new Error("Could not check your earlier activation payment. No new charge was started.");
        if (verifiedPayment) {
            if (!verifiedPayment.flw_transaction_id || !verifiedPayment.verified_at) throw new Error("An earlier activation payment is awaiting verification review. Do not pay again; contact NAIJA TASK support.");
            await reconcileMembershipForUser(user.id, "activation", verifiedPayment.tx_ref);
            throw new Error("Your earlier activation payment has been verified and your account restored. Refresh this page to continue.");
        }
    }
    // A pending Flutterwave reference may already have been charged even if
    // the browser never returned its transaction ID. Never reopen or reuse it:
    // doing so can create a second real charge. Require reconciliation first.
    const { data: pendingRows, error: pendingError } = await db
        .from("membership_payments")
        .select("id,user_id,purpose,amount,tx_ref,status,created_at")
        .eq("user_id", user.id)
        .eq("purpose", purpose)
        .in("status", ["pending", "PENDING"])
        .order("created_at", { ascending: true })
        .limit(10);
    if (pendingError) {
        throw new Error("Could not check your previous membership payment. No new charge was started.");
    }
    for (const pending of pendingRows || []) {
        const reconciliation = await reconcileStaleMembershipPayment(pending as any);
        if (reconciliation.status === "successful") {
            throw new Error(purpose === "activation"
                ? "Your previous payment was confirmed successfully. Your account is now activated."
                : "Your previous payment was confirmed successfully. Your VIP membership is now active.");
        }
        if (reconciliation.status !== "failed") {
            throw new Error("Flutterwave has not returned a final result for your previous payment yet. Your Tasker account remains locked. Check again shortly; you can start a new payment as soon as Flutterwave confirms that no transaction was created or that the attempt failed.");
        }
    }
    const txRef = newReference();
    const { error: insertError } = await db
        .from("membership_payments")
        .insert({
        user_id: user.id,
        purpose,
        amount: fee,
        currency: "NGN",
        tx_ref: txRef,
        status: "pending",
    });
    if (insertError) {
        console.error("Membership insert error:", insertError);
        throw new Error("Could not create the membership payment record. No checkout was started.");
    }
    return await checkout(user.id, user.email || "", purpose, txRef, fee, redirectUrl);
}
/* =========================================================
POSTER TASK PAYMENT
========================================================= */
async function reconcilePendingPosterPayment(payment: any, userId: string, userClient: ReturnType<typeof createClient>) {
    const txRef = String(payment?.tx_ref || "").trim();
    if (!txRef || !payment?.id || String(payment?.payment_method || "").toLowerCase() !== "flutterwave") {
        return { status: "unresolved" as const };
    }
    const ageMs = Date.now() - new Date(payment.created_at).getTime();
    let providerResponse: Response;
    let providerResult: any = null;
    try {
        providerResponse = await fetch(
            "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
            { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } }
        );
        try { providerResult = await providerResponse.json(); } catch { /* leave payment locked */ }
    } catch {
        return { status: "unresolved" as const };
    }

    const transaction = providerResult?.data;
    if (providerResponse.ok && providerResult?.status === "success" && transaction &&
        String(transaction.tx_ref || "") === txRef) {
        const providerStatus = String(transaction.status || "").toLowerCase();
        if (providerStatus === "successful") {
            const amountMatches = Math.round(Number(transaction.amount) * 100) === Math.round(Number(payment.amount) * 100);
            const currencyMatches = String(transaction.currency || "").toUpperCase() === "NGN";
            if (!transaction.id || !amountMatches || !currencyMatches) {
                return { status: "unresolved" as const };
            }
            try {
                await verifyPosterPayment(userId, txRef, String(transaction.id), String(payment.id), userClient);
                return { status: "successful" as const };
            } catch (error) {
                console.error("Poster payment reconciliation needs review:", error);
                return { status: "unresolved" as const };
            }
        }
        if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
            const { error } = await db.from("poster_payments").update({
                status: "REJECTED",
                payment_status: "failed",
                rejection_reason: "Flutterwave confirmed that this payment did not succeed (" + providerStatus + ").",
            }).eq("id", payment.id).eq("poster_id", userId)
              .eq("payment_status", "pending").is("flw_transaction_id", null);
            if (error) throw new Error("Flutterwave confirmed the poster payment failed, but its record could not be updated.");
            return { status: "failed" as const };
        }
        return { status: "pending" as const };
    }

    const providerMessage = String(providerResult?.message || providerResult?.error || "").toLowerCase();
    const definitelyNotFound = (providerResponse.status === 400 || providerResponse.status === 404) &&
        /(not found|no transaction|transaction does not exist|invalid tx_ref)/i.test(providerMessage);
    if (definitelyNotFound && Number.isFinite(ageMs) && ageMs >= 50 * 60 * 1000) {
        const { error } = await db.from("poster_payments").update({
            status: "REJECTED",
            payment_status: "failed",
            rejection_reason: "Flutterwave confirmed no transaction exists for this reference after the 50-minute safety window.",
        }).eq("id", payment.id).eq("poster_id", userId)
          .eq("payment_status", "pending").is("flw_transaction_id", null);
        if (error) throw new Error("Flutterwave found no poster charge, but the pending record could not be released.");
        return { status: "failed" as const };
    }
    return { status: "unresolved" as const };
}
async function initiatePosterPayment(user: {
    id: string;
    email?: string;
}, taskId: string, redirectUrl: string, userClient: ReturnType<typeof createClient>) {
    if (!taskId || !/^\d+$/.test(taskId)) {
        throw new Error("A valid task ID is required.");
    }
    const { data: task, error: taskError } = await db
        .from("tasks")
        .select("id, created_by, slots, active, payment_status")
        .eq("id", taskId)
        .eq("created_by", user.id)
        .maybeSingle();
    if (taskError || !task) {
        throw new Error("Your task was not found, or it does not belong to your account.");
    }
    if (task.active === true ||
        String(task.payment_status || "").toUpperCase() === "PAID") {
        throw new Error("This task is already paid or active. Do not submit another payment.");
    }
    const { data: amountData, error: amountError } = await userClient.rpc("get_poster_task_payment_amount", { p_task_id: taskId });
    if (amountError) {
        throw new Error("Could not calculate the task funding amount securely.");
    }
    const fee = amountOf(amountData);
    const { data: existing, error: existingError } = await db
        .from("poster_payments")
        .select("*")
        .eq("task_id", taskId)
        .eq("poster_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (existingError) {
        throw new Error("Could not check the existing poster payment record.");
    }
    let paymentId: string;
    let txRef: string;
    if (existing) {
        let oldStatus = String(existing.status || "").toUpperCase();
        let oldPaymentStatus = String(existing.payment_status || "").toLowerCase();
        if (oldPaymentStatus === "pending" && ["PENDING", "UNDER_REVIEW"].includes(oldStatus) &&
            String(existing.payment_method || "").toLowerCase() === "flutterwave") {
            const reconciliation = await reconcilePendingPosterPayment(existing, user.id, userClient);
            if (reconciliation.status === "successful") {
                throw new Error("Your previous poster payment was confirmed by Flutterwave. The task is awaiting administrator review; do not pay again.");
            }
            if (reconciliation.status === "failed") {
                oldStatus = "REJECTED";
                oldPaymentStatus = "failed";
            } else {
                throw new Error("Your previous poster payment is still being reconciled with Flutterwave. Do not pay again. Please retry the payment check later.");
            }
        }
        if (oldStatus === "APPROVED" || oldPaymentStatus === "paid" ||
            String(existing.flw_transaction_id || "").trim() !== "") {
            throw new Error("This task already has a paid or approved payment record.");
        }
        // Never reopen a pending payment reference or silently replace a legacy
        // manual-transfer reference. Either may already represent money received.
        // Only an explicitly rejected record can start a fresh checkout.
        if (oldStatus !== "REJECTED") {
            throw new Error("A previous poster payment is still awaiting review or confirmation. Do not pay again. Contact support so the existing reference can be reconciled first.");
        }
        txRef = newReference();
        const { data: updatedPayment, error: updateError } = await db
            .from("poster_payments")
            .update({
            amount: fee,
            payment_method: "FLUTTERWAVE",
            payment_reference: txRef,
            proof_url: null,
            status: "PENDING",
            payment_status: "pending",
            tx_ref: txRef,
            rejection_reason: null,
            reviewed_by: null,
            reviewed_at: null,
        })
            .eq("id", existing.id)
            .eq("poster_id", user.id)
            .eq("status", "REJECTED")
            .is("flw_transaction_id", null)
            .select("id")
            .maybeSingle();
        if (updateError || !updatedPayment) {
            throw new Error("Could not safely prepare a new payment after rejection. Refresh the page or contact support before trying again.");
        }
        paymentId = String(existing.id);
    }
    else {
        txRef = newReference();
        const { data: inserted, error: insertError } = await db
            .from("poster_payments")
            .insert({
            poster_id: user.id,
            task_id: taskId,
            amount: fee,
            payment_method: "FLUTTERWAVE",
            payment_reference: txRef,
            status: "UNDER_REVIEW",
            payment_status: "pending",
            tx_ref: txRef,
        })
            .select("id")
            .single();
        if (insertError || !inserted) {
            throw new Error("Could not create the poster payment record.");
        }
        paymentId = String(inserted.id);
    }
    const returnUrl = new URL(redirectUrl);
    returnUrl.searchParams.set("nt_poster_return", "1");
    returnUrl.searchParams.set("nt_poster_payment_id", paymentId);
    returnUrl.searchParams.set("task_id", taskId);
    let result: { success: boolean; payment_url: string; tx_ref: string };
    try {
        result = await checkout(user.id, user.email || "", "poster_task", txRef, fee, returnUrl.toString(), {
            payment_id: paymentId,
            task_id: taskId,
        });
    } catch (checkoutError) {
        // Preserve the pending reference: Flutterwave may have created a checkout
        // even if the response was lost. A retry reconciles this reference first.
        console.error("Poster checkout creation did not complete; payment kept pending for reconciliation:", checkoutError);
        throw new Error("Flutterwave checkout could not be opened. Your payment reference has been kept safe while we check whether a charge was created. Do not try another payment until this check finishes.");
    }
    return {
        ...result,
        payment_id: paymentId,
        amount: fee,
    };
}
/* =========================================================
MARKETPLACE PAYMENT
========================================================= */
async function releaseMarketplaceCheckoutReservation(orderId: string, txRef: string) {
    const { error } = await db.rpc("marketplace_release_checkout_reservation", {
        p_order_id: orderId,
        p_tx_ref: txRef,
    });
    if (error) throw new Error("Flutterwave confirmed that this checkout did not complete, but stock could not be safely released. Contact support before retrying.");
}

async function reconcileMarketplaceCheckout(order: any, userId: string) {
    const txRef = String(order?.tx_ref || "").trim();
    if (!txRef) return { status: "none" as const };
    if (String(order.payment_status || "").toLowerCase() === "paid") {
        return { status: "paid" as const };
    }
    const ageMs = Date.now() - new Date(order.payment_started_at || order.created_at).getTime();
    let providerResponse: Response;
    let providerResult: any = null;
    try {
        providerResponse = await fetch(
            "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
            { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } }
        );
        try { providerResult = await providerResponse.json(); } catch { /* keep checkout locked */ }
    } catch {
        return { status: "unresolved" as const };
    }

    const transaction = providerResult?.data;
    if (providerResponse.ok && providerResult?.status === "success" && transaction &&
        String(transaction.tx_ref || "") === txRef) {
        const providerStatus = String(transaction.status || "").toLowerCase();
        if (providerStatus === "successful") {
            try {
                await verifyMarketplacePayment(userId, txRef, String(transaction.id || ""), String(order.id));
                return { status: "paid" as const };
            } catch (error) {
                console.error("Marketplace payment reconciliation needs review:", error);
                return { status: "unresolved" as const };
            }
        }
        if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
            await releaseMarketplaceCheckoutReservation(String(order.id), txRef);
            return { status: "failed" as const };
        }
        return { status: "pending" as const };
    }

    const providerMessage = String(providerResult?.message || providerResult?.error || "").toLowerCase();
    const definitelyNotFound = (providerResponse.status === 400 || providerResponse.status === 404) &&
        /(not found|no transaction|transaction does not exist|invalid tx_ref)/i.test(providerMessage);
    if (definitelyNotFound && Number.isFinite(ageMs) && ageMs >= 50 * 60 * 1000) {
        await releaseMarketplaceCheckoutReservation(String(order.id), txRef);
        return { status: "failed" as const };
    }
    return { status: "unresolved" as const };
}

async function initiateMarketplacePayment(user: { id: string; email?: string }, orderId: string, redirectUrl: string) {
    if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
        throw new Error("A valid marketplace order is required.");
    }
    const { data: order, error } = await db.from("marketplace_orders")
        .select("id,buyer_id,seller_id,status,payment_status,protection_status,payout_status,stock_reservation_status,tx_ref,flw_transaction_id,total_amount,created_at,payment_started_at")
        .eq("id", orderId).eq("buyer_id", user.id).maybeSingle();
    if (error || !order) throw new Error("This marketplace order was not found for your account.");
    if (String(order.payment_status || "").toLowerCase() === "paid") {
        return { success: true, already_paid: true, message: "This order is already paid. No new charge was started." };
    }
    if (!["seller_approved_pending_payment", "awaiting_payment"].includes(String(order.status || "").toLowerCase())) {
        throw new Error("The seller must approve this order before you can pay.");
    }
    const amount = amountOf(order.total_amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("This order has an invalid payment amount.");

    if (order.tx_ref) {
        const reconciled = await reconcileMarketplaceCheckout(order, user.id);
        if (reconciled.status === "paid") {
            return { success: true, already_paid: true, message: "Flutterwave confirmed your earlier payment. Your order is paid and awaiting seller fulfilment." };
        }
        if (reconciled.status !== "failed") {
            throw new Error(reconciled.status === "pending"
                ? "A Flutterwave payment for this order is still pending. Do not pay again; refresh My Orders shortly."
                : "The previous payment reference is still being checked. Do not pay again yet; retry after the status is resolved.");
        }
        const refreshed = await db.from("marketplace_orders")
            .select("id,buyer_id,status,payment_status,tx_ref,total_amount,created_at")
            .eq("id", orderId).eq("buyer_id", user.id).maybeSingle();
        if (refreshed.error || !refreshed.data) throw new Error("Could not refresh the order after checking its previous payment.");
        order.tx_ref = refreshed.data.tx_ref;
        order.status = refreshed.data.status;
    }

    const txRef = "NTM-" + crypto.randomUUID();
    const { data: reservation, error: reserveError } = await db.rpc("marketplace_start_checkout", {
        p_order_id: orderId,
        p_buyer_id: user.id,
        p_tx_ref: txRef,
    });
    if (reserveError) throw new Error(reserveError.message || "Could not reserve product stock for checkout.");
    if (reservation?.already_paid) {
        return { success: true, already_paid: true, message: "This order is already paid." };
    }

    try {
        const result = await checkout(user.id, user.email || "", "marketplace order", txRef, amount, redirectUrl, {
            order_id: orderId,
            seller_id: order.seller_id,
        });
        return { ...result, order_id: orderId, amount };
    } catch (checkoutError) {
        // Keep the reserved stock and reference until Flutterwave has been checked.
        // The provider may have created a charge even if the response was lost.
        console.error("Marketplace checkout creation did not complete; reference retained:", checkoutError);
        throw new Error("Flutterwave checkout could not be opened. Your order's payment reference is being checked safely. Do not start another payment or pay the seller directly yet.");
    }
}
/* =========================================================
ADVERTISEMENT PAYMENT
========================================================= */
async function reconcilePendingAdPayment(payment: any, userId: string) {
    const txRef = String(payment?.payment_reference || "").trim();
    if (!txRef || !payment?.id) return { status: "unresolved" as const };
    const ageMs = Date.now() - new Date(payment.created_at).getTime();
    let providerResponse: Response;
    let providerResult: any = null;
    try {
        providerResponse = await fetch(
            "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
            { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } }
        );
        try { providerResult = await providerResponse.json(); } catch { /* keep payment pending */ }
    } catch {
        return { status: "unresolved" as const };
    }

    const transaction = providerResult?.data;
    if (providerResponse.ok && providerResult?.status === "success" && transaction &&
        String(transaction.tx_ref || "") === txRef) {
        const providerStatus = String(transaction.status || "").toLowerCase();
        if (providerStatus === "successful") {
            const amountMatches = Math.round(Number(transaction.amount) * 100) === Math.round(Number(payment.amount) * 100);
            const currencyMatches = String(transaction.currency || "").toUpperCase() === "NGN";
            if (!transaction.id || !amountMatches || !currencyMatches) return { status: "unresolved" as const };
            try {
                await verifyAdPayment(userId, txRef, String(transaction.id));
                return { status: "successful" as const };
            } catch (error) {
                console.error("Ad payment reconciliation needs review:", error);
                return { status: "unresolved" as const };
            }
        }
        if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
            const { error } = await db.from("ad_campaign_payments").update({ status: "failed" })
                .eq("id", payment.id).eq("payer_user_id", userId)
                .eq("status", "pending").is("flw_transaction_id", null);
            if (error) throw new Error("Flutterwave confirmed the ad payment failed, but its record could not be updated.");
            return { status: "failed" as const };
        }
        return { status: "pending" as const };
    }

    const providerMessage = String(providerResult?.message || providerResult?.error || "").toLowerCase();
    const definitelyNotFound = (providerResponse.status === 400 || providerResponse.status === 404) &&
        /(not found|no transaction|transaction does not exist|invalid tx_ref)/i.test(providerMessage);
    if (definitelyNotFound && Number.isFinite(ageMs) && ageMs >= 50 * 60 * 1000) {
        const { error } = await db.from("ad_campaign_payments").update({ status: "failed" })
            .eq("id", payment.id).eq("payer_user_id", userId)
            .eq("status", "pending").is("flw_transaction_id", null);
        if (error) throw new Error("Flutterwave found no ad charge, but the pending record could not be released.");
        return { status: "failed" as const };
    }
    return { status: "unresolved" as const };
}
async function initiateAdCampaign(user: {
    id: string;
    email?: string;
}, body: Record<string, unknown>, redirectUrl: string) {
    const s = await settings();
    const { data: pendingAdPayments, error: pendingAdError } = await db
        .from("ad_campaign_payments")
        .select("*")
        .eq("payer_user_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(10);
    if (pendingAdError) throw new Error("Could not check your previous advertisement payment. No new charge was started.");
    for (const pendingAd of pendingAdPayments || []) {
        const reconciliation = await reconcilePendingAdPayment(pendingAd, user.id);
        if (reconciliation.status === "successful") {
            throw new Error("Your previous advertisement payment was confirmed. It is awaiting administrator approval; do not pay again.");
        }
        if (reconciliation.status !== "failed") {
            throw new Error("A previous advertisement payment is still being reconciled with Flutterwave. Do not pay again until the check is complete.");
        }
    }
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const imageUrl = body.image_url
        ? safeExternalUrl(body.image_url, "Advertisement image")
        : "";
    const targetUrl = safeExternalUrl(body.target_url, "Advertisement destination");
    const placement = String(body.placement || "");
    const days = Number(body.days);
    if (!title || !description) {
        throw new Error("Enter the campaign name and description.");
    }
    if (title.length > 150 || description.length > 3000) {
        throw new Error("The advertisement text is too long.");
    }
    if (!["dashboard", "ads_page", "both"].includes(placement)) {
        throw new Error("Choose a valid ad placement.");
    }
    if (![1, 3, 7, 14, 30].includes(days)) {
        throw new Error("Choose a supported campaign duration.");
    }
    const dashboardFee = Number(s.ad_dashboard_placement_fee);
    const pageFee = Number(s.ad_page_placement_fee);
    const dailyFee = Number(s.ad_daily_fee);
    if (!Number.isFinite(dashboardFee) ||
        !Number.isFinite(pageFee) ||
        !Number.isFinite(dailyFee) ||
        dashboardFee < 0 ||
        pageFee < 0 ||
        dailyFee < 0) {
        throw new Error("The administrator has not configured valid advertisement prices.");
    }
    let placementFee = 0;
    if (placement === "dashboard" || placement === "both") {
        placementFee += dashboardFee;
    }
    if (placement === "ads_page" || placement === "both") {
        placementFee += pageFee;
    }
    const total = amountOf(placementFee + dailyFee * days);
    const txRef = newReference();
    const now = new Date();
    const end = new Date(now.getTime() + days * 86400000);
    const { data: ad, error: adError } = await db
        .from("platform_ads")
        .insert({
        title,
        description,
        image_url: imageUrl || null,
        target_url: targetUrl,
        placement,
        active: false,
        priority: 0,
        start_at: now.toISOString(),
        end_at: end.toISOString(),
        created_by: user.id,
    })
        .select("id")
        .single();
    if (adError || !ad) {
        throw new Error("Could not create the pending ad campaign.");
    }
    const { error: paymentError } = await db
        .from("ad_campaign_payments")
        .insert({
        ad_id: ad.id,
        payer_user_id: user.id,
        amount: total,
        currency: "NGN",
        status: "pending",
        payment_reference: txRef,
        provider: "flutterwave",
    });
    if (paymentError) {
        await db
            .from("platform_ads")
            .delete()
            .eq("id", ad.id)
            .eq("created_by", user.id);
        throw new Error("Could not create the ad payment record.");
    }
    let result: { success: boolean; payment_url: string; tx_ref: string };
    try {
        result = await checkout(user.id, user.email || "", "advertisement", txRef, total, redirectUrl, { ad_id: ad.id });
    }
    catch (checkoutError) {
        // Do not delete a pending payment after a checkout transport/API error:
        // Flutterwave may have created the charge before the response was lost.
        // The next campaign attempt reconciles this exact reference first.
        console.error("Ad checkout creation did not complete; payment kept pending for reconciliation:", checkoutError);
        throw new Error("Flutterwave checkout could not be opened. Your advertisement payment reference has been kept safe while we check whether a charge was created. Do not pay again until this check finishes.");
    }
    return {
        ...result,
        ad_id: ad.id,
        amount: total,
    };
}
/* =========================================================
FLUTTERWAVE TRANSACTION VERIFICATION
========================================================= */
async function verifyTransaction(transactionId: string, txRef: string) {
    if (!transactionId || !txRef) {
        throw new Error("The transaction ID and reference are required.");
    }
    const result = await flutterwave("/transactions/" + encodeURIComponent(transactionId) + "/verify");
    const t = result?.data;
    if (result.status !== "success" ||
        t?.status !== "successful" ||
        String(t?.id) !== String(transactionId) ||
        String(t?.tx_ref) !== txRef ||
        String(t?.currency).toUpperCase() !== "NGN") {
        throw new Error("Flutterwave has not verified this payment.");
    }
    return t;
}
function requireExactAmount(paid: unknown, expected: unknown) {
    const a = amountOf(paid);
    const b = amountOf(expected);
    if (Math.round(a * 100) !== Math.round(b * 100)) {
        throw new Error("The verified amount does not match the required price.");
    }
}
/* =========================================================
GLOBAL TRANSACTION LEDGER
========================================================= */
async function claimFlutterwaveTransaction(transactionId: string, paymentTable: string, paymentRecordId: string, txRef: string, userId: string, amount: unknown) {
    const row = {
        transaction_id: String(transactionId),
        payment_table: paymentTable,
        payment_record_id: String(paymentRecordId),
        tx_ref: txRef,
        user_id: userId,
        amount: amountOf(amount),
        currency: "NGN",
    };
    const { error: insertError } = await db
        .from("flutterwave_transaction_ledger")
        .insert(row);
    if (!insertError)
        return;
    if (insertError.code !== "23505") {
        console.error("Ledger insert error:", insertError);
        throw new Error("Could not securely record this Flutterwave transaction.");
    }
    // A retry is permitted only for the exact same payment.
    const { data: byTransaction, error: transactionError } = await db
        .from("flutterwave_transaction_ledger")
        .select("transaction_id, payment_table, payment_record_id, tx_ref, user_id, amount")
        .eq("transaction_id", String(transactionId))
        .maybeSingle();
    if (transactionError) {
        throw new Error("Could not verify the existing transaction record.");
    }
    if (byTransaction &&
        byTransaction.payment_table === paymentTable &&
        String(byTransaction.payment_record_id) === String(paymentRecordId) &&
        byTransaction.tx_ref === txRef &&
        byTransaction.user_id === userId &&
        Math.round(Number(byTransaction.amount) * 100) ===
            Math.round(amountOf(amount) * 100)) {
        return;
    }
    const { data: byPayment, error: paymentError } = await db
        .from("flutterwave_transaction_ledger")
        .select("transaction_id")
        .eq("payment_table", paymentTable)
        .eq("payment_record_id", String(paymentRecordId))
        .maybeSingle();
    if (paymentError) {
        throw new Error("Could not check the payment transaction history.");
    }
    if (byPayment) {
        throw new Error("This payment record already has a different verified transaction.");
    }
    throw new Error("This Flutterwave transaction has already been used for another payment.");
}
/* =========================================================
VERIFY MEMBERSHIP
========================================================= */
async function verifyMembership(userId: string, purpose: string, txRef: string, transactionId: string) {
    const { data: payment, error } = await db
        .from("membership_payments")
        .select("*")
        .eq("tx_ref", txRef)
        .eq("user_id", userId)
        .eq("purpose", purpose)
        .maybeSingle();
    if (error || !payment) {
        throw new Error("The membership payment record was not found.");
    }
    const t = await verifyTransaction(transactionId, txRef);
    requireExactAmount(t.amount, payment.amount);
    const alreadyVerified = ["successful", "verified"].includes(String(payment.status).toLowerCase());
    if (alreadyVerified &&
        String(payment.flw_transaction_id || "") !== String(t.id)) {
        throw new Error("This membership payment was already verified with a different transaction.");
    }
    await claimFlutterwaveTransaction(String(t.id), "membership_payments", String(payment.id), txRef, userId, payment.amount);
    if (!alreadyVerified) {
        const { data: updated, error: updateError } = await db
            .from("membership_payments")
            .update({
            status: "successful",
            flw_transaction_id: String(t.id),
            verified_at: new Date().toISOString(),
        })
            .eq("id", payment.id)
            .eq("user_id", userId)
            .eq("tx_ref", txRef)
            .is("flw_transaction_id", null)
            .select("id");
        if (updateError) {
            throw new Error("Could not save the verified membership payment.");
        }
        if (!updated || updated.length !== 1) {
            const { data: latest, error: latestError } = await db
                .from("membership_payments")
                .select("status, flw_transaction_id")
                .eq("id", payment.id)
                .maybeSingle();
            if (latestError ||
                String(latest?.flw_transaction_id || "") !== String(t.id) ||
                !["successful", "verified"].includes(String(latest?.status || "").toLowerCase())) {
                throw new Error("The membership payment changed during verification. Please retry.");
            }
        }
    }
    // Recheck the authoritative profile role before applying a verified membership.
    const { data: membershipProfile, error: membershipProfileError } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (membershipProfileError || !membershipProfile) throw new Error("Could not confirm the account type for this payment.");
    if (purpose === "activation" && membershipProfile.role !== "tasker") throw new Error("Tasker activation can only be applied to a Tasker account.");
    // Apply membership even if a previous attempt failed after saving payment.
    const profileUpdate = purpose === "activation"
        ? { is_activated: true }
        : purpose === "vip"
            ? { is_vip: true }
            : null;
    if (!profileUpdate) {
        throw new Error("Unsupported membership type.");
    }
    const { error: profileError } = await db
        .from("profiles")
        .update(profileUpdate)
        .eq("id", userId)
        .eq("role", purpose === "activation" ? "tasker" : membershipProfile.role);
    if (profileError) {
        throw new Error("Payment verified, but the membership update failed. Retry verification or contact support.");
    }
    return {
        success: true,
        already_verified: alreadyVerified,
    };
}
/* =========================================================
ADMIN RECONCILIATION OF PENDING MEMBERSHIP PAYMENTS
========================================================= */
async function adminReconcilePendingMembershipPayments(adminUserId: string) {
    if (!adminUserId) throw new Error("Administrator sign-in is required.");
    const { data: admin, error: adminError } = await db
        .from("admin_users")
        .select("user_id")
        .eq("user_id", adminUserId)
        .eq("active", true)
        .maybeSingle();
    if (adminError || !admin) throw new Error("Active administrator access required.");

    const { data: pendingRows, error: pendingError } = await db
        .from("membership_payments")
        .select("id,user_id,purpose,amount,currency,tx_ref,status,flw_transaction_id,created_at")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(50);
    if (pendingError) throw new Error("Could not load pending membership payments.");

    const results: Array<Record<string, unknown>> = [];
    let verified = 0;
    let failed = 0;
    let duplicateSuccess = 0;
    let stillPending = 0;
    let unresolved = 0;

    for (const payment of pendingRows || []) {
        const txRef = String(payment.tx_ref || "").trim();
        const paymentId = String(payment.id);
        try {
            if (!txRef || !payment.user_id || !["activation", "vip"].includes(String(payment.purpose))) {
                unresolved++;
                results.push({ payment_id: paymentId, status: "review_required", message: "Payment record is missing a valid reference, owner or membership type." });
                continue;
            }
            const providerResult = await flutterwave(
                "/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef)
            );
            const transaction = providerResult?.data;
            if (providerResult?.status !== "success" || !transaction ||
                String(transaction.tx_ref || "") !== txRef) {
                unresolved++;
                results.push({ payment_id: paymentId, tx_ref: txRef, status: "unresolved", message: "Flutterwave did not return a matching transaction. Record left unchanged." });
                continue;
            }
            const providerStatus = String(transaction.status || "").toLowerCase();
            const providerTransactionId = String(transaction.id || "");
            const providerCheckedAt = new Date().toISOString();
            const amountMatches = Math.round(Number(transaction.amount) * 100) === Math.round(Number(payment.amount) * 100);
            const currencyMatches = String(transaction.currency || "").toUpperCase() === "NGN";

            if (!amountMatches || !currencyMatches || !providerTransactionId) {
                await db.from("membership_payments").update({
                    provider_status: "review_required",
                    provider_transaction_id: providerTransactionId || null,
                    provider_checked_at: providerCheckedAt,
                }).eq("id", paymentId).eq("status", "pending");
                unresolved++;
                results.push({ payment_id: paymentId, tx_ref: txRef, status: "review_required", message: "Provider record found, but amount, currency or transaction ID did not match. No membership was granted." });
                continue;
            }

            if (providerStatus === "successful") {
                const { data: priorPaid, error: priorError } = await db
                    .from("membership_payments")
                    .select("id,flw_transaction_id")
                    .eq("user_id", payment.user_id)
                    .eq("purpose", payment.purpose)
                    .in("status", ["successful", "verified"])
                    .neq("id", paymentId)
                    .limit(1)
                    .maybeSingle();
                if (priorError) throw new Error("Could not check for an earlier successful membership payment.");

                if (priorPaid) {
                    await claimFlutterwaveTransaction(providerTransactionId, "membership_payments", paymentId, txRef, payment.user_id, payment.amount);
                    const { error: duplicateUpdateError } = await db
                        .from("membership_payments")
                        .update({
                            status: "duplicate_success_review",
                            flw_transaction_id: providerTransactionId,
                            verified_at: providerCheckedAt,
                            provider_status: providerStatus,
                            provider_transaction_id: providerTransactionId,
                            provider_checked_at: providerCheckedAt,
                        })
                        .eq("id", paymentId)
                        .eq("status", "pending")
                        .is("flw_transaction_id", null);
                    if (duplicateUpdateError) throw new Error("Duplicate successful charge was verified but could not be flagged for refund review.");
                    duplicateSuccess++;
                    results.push({ payment_id: paymentId, tx_ref: txRef, status: "duplicate_success_review", transaction_id: providerTransactionId, message: "A second successful payment was found. It was not applied twice; refund review is required." });
                    continue;
                }

                await verifyMembership(payment.user_id, String(payment.purpose), txRef, providerTransactionId);
                await db.from("membership_payments").update({
                    provider_status: providerStatus,
                    provider_transaction_id: providerTransactionId,
                    provider_checked_at: providerCheckedAt,
                }).eq("id", paymentId);
                verified++;
                results.push({ payment_id: paymentId, tx_ref: txRef, status: "successful", transaction_id: providerTransactionId, message: "Flutterwave verified the payment and membership was applied." });
                continue;
            }

            if (providerStatus === "failed") {
                const { error: failedUpdateError } = await db
                    .from("membership_payments")
                    .update({
                        status: "failed",
                        provider_status: providerStatus,
                        provider_transaction_id: providerTransactionId,
                        provider_checked_at: providerCheckedAt,
                    })
                    .eq("id", paymentId)
                    .eq("status", "pending")
                    .is("flw_transaction_id", null);
                if (failedUpdateError) throw new Error("Flutterwave reported failure, but the local payment record could not be updated.");
                failed++;
                results.push({ payment_id: paymentId, tx_ref: txRef, status: "failed", transaction_id: providerTransactionId, message: "Flutterwave confirmed failure. A new payment attempt may now be started." });
                continue;
            }

            await db.from("membership_payments").update({
                provider_status: providerStatus || "unknown",
                provider_transaction_id: providerTransactionId,
                provider_checked_at: providerCheckedAt,
            }).eq("id", paymentId).eq("status", "pending");
            stillPending++;
            results.push({ payment_id: paymentId, tx_ref: txRef, status: "pending", transaction_id: providerTransactionId, message: "Flutterwave has not reported a final result. No new charge or membership change was made." });
        }
        catch (error) {
            // Retry through the conservative reference reconciler. In
            // particular, a provider 400/404 saying "not found" may release
            // a stale pending reference only after the full 50-minute window.
            try {
                const fallback = await reconcileStaleMembershipPayment(payment as any);
                if (fallback.status === "successful") {
                    verified++;
                    results.push({ payment_id: paymentId, tx_ref: txRef, status: "successful", message: "Flutterwave confirmed the payment during the safe retry check; membership was applied." });
                    continue;
                }
                if (fallback.status === "failed") {
                    failed++;
                    results.push({ payment_id: paymentId, tx_ref: txRef, status: "failed", message: "Flutterwave confirmed no successful charge or a terminal failure; this payment reference is now retryable." });
                    continue;
                }
                if (fallback.status === "pending") {
                    stillPending++;
                    results.push({ payment_id: paymentId, tx_ref: txRef, status: "pending", message: "Flutterwave has not reported a final result. The payment remains locked; do not pay again." });
                    continue;
                }
            } catch (fallbackError) {
                console.error("Membership fallback reconciliation failed:", fallbackError);
            }
            unresolved++;
            results.push({
                payment_id: paymentId,
                tx_ref: txRef,
                status: "unresolved",
                message: error instanceof Error ? error.message : "Provider reconciliation could not be completed. Record left for review.",
            });
        }
    }

    return {
        success: true,
        checked: (pendingRows || []).length,
        verified,
        failed,
        duplicate_success_review: duplicateSuccess,
        still_pending: stillPending,
        unresolved,
        results,
    };
}
/* =========================================================
VERIFY POSTER PAYMENT
========================================================= */
async function verifyPosterPayment(userId: string, txRef: string, transactionId: string, paymentId: string, userClient: ReturnType<typeof createClient>) {
    if (!paymentId || !/^\\d+$/.test(paymentId)) {
        throw new Error("A valid poster payment ID is required.");
    }
    if (!txRef || !transactionId) {
        throw new Error("The transaction reference and ID are required.");
    }
    const { data: payment, error } = await db
        .from("poster_payments")
        .select("*")
        .eq("id", paymentId)
        .eq("poster_id", userId)
        .eq("tx_ref", txRef)
        .maybeSingle();
    if (error || !payment) {
        throw new Error("The poster payment record was not found.");
    }
    if (String(payment.payment_method || "").toLowerCase() !== "flutterwave") {
        throw new Error("Only Flutterwave payments can be verified here.");
    }

    const t = await verifyTransaction(transactionId, txRef);
    const alreadyPaid = String(payment.payment_status || "").toLowerCase() === "paid";
    if (alreadyPaid && String(payment.flw_transaction_id || "") !== String(t.id)) {
        throw new Error("This payment was already verified with a different transaction.");
    }

    const { data: task, error: taskError } = await db
        .from("tasks")
        .select("id, created_by, active, payment_status")
        .eq("id", payment.task_id)
        .eq("created_by", userId)
        .maybeSingle();
    if (taskError || !task) {
        throw new Error("The task was not found or does not belong to this poster.");
    }

    const { data: expectedAmount, error: amountError } = await userClient.rpc("get_poster_task_payment_amount", { p_task_id: String(payment.task_id) });
    if (amountError) {
        throw new Error("Could not recalculate the required task payment.");
    }
    requireExactAmount(payment.amount, expectedAmount);
    requireExactAmount(t.amount, expectedAmount);

    if (!alreadyPaid &&
        (task.active === true || String(task.payment_status || "").toUpperCase() === "PAID")) {
        throw new Error("This task is already active or paid. Contact support if payment was deducted.");
    }

    // Reserve the provider transaction in the immutable ledger before finalizing
    // payment approval and task moderation state in one database transaction.
    await claimFlutterwaveTransaction(String(t.id), "poster_payments", String(payment.id), txRef, userId, payment.amount);

    const { data: finalized, error: finalizeError } = await db.rpc("finalize_verified_poster_payment", {
        p_payment_id: Number(payment.id),
        p_tx_ref: txRef,
        p_transaction_id: String(t.id),
    });
    if (finalizeError || !finalized || finalized.success !== true) {
        console.error("Verified Flutterwave poster payment could not be finalized:", finalizeError);
        throw new Error("Flutterwave verified your payment, but NAIJA TASK could not finish recording it. Do not pay again. Refresh the payment status or contact support with reference " + txRef + ".");
    }

    return {
        success: true,
        already_verified: alreadyPaid,
        payment_approved: true,
        payment_status: "paid",
        task_status: finalized.task_status,
        task_moderation_status: finalized.task_moderation_status,
        awaiting_admin_review: String(finalized.task_moderation_status || "").toUpperCase() === "PENDING_REVIEW",
        task_published: finalized.task_published === true,
    };
}
/* =========================================================
VERIFY MARKETPLACE PAYMENT
========================================================= */
async function verifyMarketplacePayment(userId: string, txRef: string, transactionId: string, orderId: string) {
    if (!userId || !txRef || !transactionId || !orderId) {
        throw new Error("The marketplace payment return is incomplete. Do not pay again; contact support if you were charged.");
    }
    const { data: order, error } = await db.from("marketplace_orders")
        .select("id,buyer_id,seller_id,status,payment_status,protection_status,tx_ref,flw_transaction_id,total_amount,stock_reservation_status")
        .eq("id", orderId).eq("buyer_id", userId).eq("tx_ref", txRef).maybeSingle();
    if (error || !order) throw new Error("The payment reference does not match an order on your account.");

    const transaction = await verifyTransaction(transactionId, txRef);
    requireExactAmount(transaction.amount, order.total_amount);

    await claimFlutterwaveTransaction(
        String(transaction.id),
        "marketplace_orders",
        String(order.id),
        txRef,
        userId,
        order.total_amount
    );

    const { data: result, error: confirmError } = await db.rpc("marketplace_mark_checkout_paid", {
        p_order_id: orderId,
        p_buyer_id: userId,
        p_tx_ref: txRef,
        p_flw_transaction_id: String(transaction.id),
    });
    if (confirmError || !result?.success) {
        throw new Error("Flutterwave verified the charge, but NAIJA TASK could not finish updating the order. Do not pay again; contact support with reference " + txRef + ".");
    }
    return {
        success: true,
        already_verified: result.already_paid === true,
        protection_status: "held",
        awaiting_seller_fulfilment: true,
    };
}
async function saveMarketplaceSellerBankAccount(userId: string, bankCode: string, accountNumber: string) {
    const verified = await resolveNigerianAccount(bankCode, accountNumber);
    const { error: clearError } = await db.from("bank_accounts")
        .update({ is_default: false }).eq("user_id", userId);
    if (clearError) throw new Error("Could not prepare your saved payout account.");
    const { data, error } = await db.from("bank_accounts").upsert({
        user_id: userId,
        bank_code: verified.bank_code,
        bank_name: verified.bank_name,
        account_number: verified.account_number,
        account_name: verified.account_name,
        is_default: true,
        is_verified: true,
        verified_at: new Date().toISOString(),
    }, { onConflict: "user_id,bank_code,account_number" })
        .select("user_id,bank_code,bank_name,account_number,account_name,is_default,is_verified,verified_at")
        .single();
    if (error || !data) throw new Error("Your verified seller payout bank account could not be saved.");
    return { success: true, bank_account: data };
}

async function adminProcessMarketplaceRefund(adminUserId: string, refundId: string, userClient: ReturnType<typeof createClient>) {
    const { data: admin, error: adminError } = await userClient.from("admin_users")
        .select("user_id").eq("user_id", adminUserId).eq("active", true).maybeSingle();
    if (adminError || !admin) throw new Error("Administrator access is required to process marketplace refunds.");

    const { data: refund, error: refundError } = await db.from("marketplace_refunds")
        .select("id,order_id,buyer_id,amount,currency,status,provider,provider_reference,dispute_id")
        .eq("id", refundId).maybeSingle();
    if (refundError || !refund) throw new Error("Marketplace refund request not found.");
    const { data: order, error: orderError } = await db.from("marketplace_orders")
        .select("id,flw_transaction_id,payment_status,payout_status,protection_status")
        .eq("id", refund.order_id).maybeSingle();
    if (orderError || !order || order.payment_status !== "paid" || !order.flw_transaction_id) {
        throw new Error("The original verified marketplace payment could not be found.");
    }
    if (order.payout_status === "paid" || order.protection_status === "released") {
        throw new Error("Seller payout was already released. This refund needs manual administrator handling.");
    }

    let providerRefund: any = null;
    if (refund.provider_reference) {
        const fetched = await flutterwave("/refunds/" + encodeURIComponent(String(refund.provider_reference)), { method: "GET" });
        providerRefund = fetched?.data || fetched;
    } else {
        if (String(refund.status).toLowerCase() !== "requested") {
            return {
                success: false,
                status: "processing",
                message: "The refund request has already been submitted or is awaiting reconciliation. Do not submit another refund. Check Flutterwave's refund history using the original transaction."
            };
        }
        const { data: claimed, error: claimError } = await db.from("marketplace_refunds")
            .update({ status: "processing", failure_reason: null })
            .eq("id", refundId).eq("status", "requested").is("provider_reference", null)
            .select("id").maybeSingle();
        if (claimError || !claimed) {
            return { success: false, status: "processing", message: "Another administrator may already be processing this refund. Do not submit it again." };
        }
        try {
            const created = await flutterwave("/transactions/" + encodeURIComponent(String(order.flw_transaction_id)) + "/refund", {
                method: "POST",
                body: JSON.stringify({
                    amount: amountOf(refund.amount),
                    comments: "NAIJA TASK Marketplace order refund " + String(refund.order_id),
                }),
            });
            providerRefund = created?.data;
            if (!providerRefund?.id) throw new Error("Flutterwave did not return a refund reference.");
        } catch (error) {
            await db.from("marketplace_refunds").update({
                failure_reason: error instanceof Error ? error.message.slice(0, 500) : "Refund submission result is unknown.",
            }).eq("id", refundId).eq("status", "processing").is("provider_reference", null);
            console.error("Marketplace refund submission needs dashboard reconciliation:", error);
            return {
                success: false,
                status: "processing",
                message: "Flutterwave did not return a conclusive refund result. The request is locked against duplicate submission. Check Flutterwave's refund history before taking any further action."
            };
        }
    }

    const refundAmount = providerRefund?.amount_refunded;
    if (refundAmount !== undefined && Math.round(amountOf(refundAmount) * 100) !== Math.round(amountOf(refund.amount) * 100)) {
        throw new Error("Flutterwave's refund amount does not match the approved marketplace refund. Administrator review is required.");
    }
    const linkedTransactionId = providerRefund?.transaction_id || providerRefund?.tx_id;
    if (linkedTransactionId && String(linkedTransactionId) !== String(order.flw_transaction_id)) {
        throw new Error("Flutterwave's refund record does not match this marketplace payment. Administrator review is required.");
    }
    const providerStatus = String(providerRefund?.status || "").toLowerCase();
    const completedStatuses = ["completed-bank-transfer", "completed-momo", "completed-mpgs", "completed-offline", "completed-preauth", "succeeded"];
    const failedStatuses = ["failed", "cancelled", "canceled", "rejected"];
    const mappedStatus = completedStatuses.includes(providerStatus) ? "succeeded"
        : failedStatuses.includes(providerStatus) ? "failed" : "processing";
    const providerReference = providerRefund?.id ? String(providerRefund.id) : String(refund.provider_reference || "");
    const { error: saveError } = await db.from("marketplace_refunds").update({
        status: mappedStatus,
        provider: "flutterwave",
        provider_reference: providerReference || null,
        processed_at: mappedStatus === "succeeded" || mappedStatus === "failed" ? new Date().toISOString() : null,
        failure_reason: mappedStatus === "failed" ? "Flutterwave reports that the refund failed." : null,
    }).eq("id", refundId);
    if (saveError) throw new Error("Flutterwave refund status was received but could not be saved. Check the refund reference in Flutterwave.");

    if (mappedStatus === "succeeded") {
        const { error: orderUpdateError } = await db.from("marketplace_orders").update({
            payment_status: "refunded",
            protection_status: "refunded",
            payout_status: "blocked",
            status: "refunded",
            updated_at: new Date().toISOString(),
        }).eq("id", refund.order_id);
        if (orderUpdateError) throw new Error("Refund succeeded at Flutterwave, but the order record needs administrator reconciliation.");
    }

    return {
        success: mappedStatus === "succeeded",
        status: mappedStatus,
        refund_reference: providerReference || null,
        message: mappedStatus === "succeeded"
            ? "Flutterwave confirms the marketplace refund is complete."
            : mappedStatus === "failed"
                ? "Flutterwave reports that the refund failed. Seller payout remains blocked; review the refund in Flutterwave."
                : "Flutterwave has accepted or is still processing the refund. It is not yet marked complete."
    };
}

/* =========================================================
VERIFY ADVERTISEMENT PAYMENT
========================================================= */
async function verifyAdPayment(userId: string, txRef: string, transactionId: string) {
    const { data: payment, error } = await db
        .from("ad_campaign_payments")
        .select("*")
        .eq("payment_reference", txRef)
        .eq("payer_user_id", userId)
        .maybeSingle();
    if (error || !payment) {
        throw new Error("The ad campaign payment was not found.");
    }
    const { data: ad, error: adError } = await db
        .from("platform_ads")
        .select("id, created_by, active")
        .eq("id", payment.ad_id)
        .eq("created_by", userId)
        .maybeSingle();
    if (adError || !ad) {
        throw new Error("The advertisement campaign was not found.");
    }
    const t = await verifyTransaction(transactionId, txRef);
    requireExactAmount(t.amount, payment.amount);
    const alreadyPaid = String(payment.status || "").toLowerCase() === "paid";
    if (alreadyPaid &&
        String(payment.flw_transaction_id || "") !== String(t.id)) {
        throw new Error("This advertisement payment was already verified with a different transaction.");
    }
    await claimFlutterwaveTransaction(String(t.id), "ad_campaign_payments", String(payment.id), txRef, userId, payment.amount);
    if (!alreadyPaid) {
        const { data: updated, error: updateError } = await db
            .from("ad_campaign_payments")
            .update({
            status: "paid",
            paid_at: new Date().toISOString(),
            provider: "flutterwave",
            flw_transaction_id: String(t.id),
        })
            .eq("id", payment.id)
            .eq("payer_user_id", userId)
            .eq("payment_reference", txRef)
            .neq("status", "paid")
            .is("flw_transaction_id", null)
            .select("id");
        if (updateError) {
            throw new Error("Could not save the verified ad payment.");
        }
        if (!updated || updated.length !== 1) {
            const { data: latest, error: latestError } = await db
                .from("ad_campaign_payments")
                .select("status, flw_transaction_id")
                .eq("id", payment.id)
                .maybeSingle();
            if (latestError ||
                String(latest?.status || "").toLowerCase() !== "paid" ||
                String(latest?.flw_transaction_id || "") !== String(t.id)) {
                throw new Error("The advertisement payment changed during verification. Please retry.");
            }
        }
    }
    // Payment does not publish the advertisement automatically.
    return {
        success: true,
        already_verified: alreadyPaid,
        awaiting_admin_approval: true,
    };
}
/* =========================================================
NIGERIAN BANK DIRECTORY AND ACCOUNT NAME RESOLUTION
========================================================= */
async function getNigerianBanks() {
    const result = await flutterwave("/banks/NG?include_provider_type=1", { method: "GET" });
    if (result.status !== "success" || !Array.isArray(result.data)) {
        throw new Error("The Nigerian bank list is temporarily unavailable.");
    }
    return result.data
        .filter((bank: any) => bank && String(bank.code || "").trim() && String(bank.name || "").trim())
        .map((bank: any) => ({
            code: String(bank.code).trim(),
            name: String(bank.name).trim(),
            provider_type: String(bank.provider_type || bank.type || "bank").toLowerCase(),
        }))
        .filter((bank: any) => !bank.provider_type || bank.provider_type.includes("bank"))
        .sort((a: any, b: any) => a.name.localeCompare(b.name));
}
async function resolveNigerianAccount(bankCode: string, accountNumber: string) {
    const code = String(bankCode || "").trim();
    const number = String(accountNumber || "").trim();
    if (!/^\d{10}$/.test(number)) {
        throw new Error("Enter a valid 10-digit Nigerian account number.");
    }
    if (!code || code.length > 20) {
        throw new Error("Select a valid bank.");
    }
    const banks = await getNigerianBanks();
    const bank = banks.find((item: any) => item.code === code);
    if (!bank) {
        throw new Error("The selected bank is not supported. Please choose another bank.");
    }
    const result = await flutterwave("/accounts/resolve", {
        method: "POST",
        body: JSON.stringify({ account_number: number, account_bank: code }),
    });
    const resolvedNumber = String(result?.data?.account_number || "").trim();
    const accountName = String(result?.data?.account_name || "").trim();
    if (result.status !== "success" || !accountName || resolvedNumber !== number) {
        throw new Error(result.message || "We could not verify this account. Check the bank and account number.");
    }
    return { bank_code: code, bank_name: bank.name, account_number: number, account_name: accountName };
}
async function createVerifiedWithdrawal(userId: string, body: Record<string, unknown>) {
    // Enforce the account boundary on the server as well as in the browser.
    // The Edge Function uses the service-role client, so it must explicitly
    // verify the authenticated user's database role before creating a payout.
    const { data: accountProfile, error: accountProfileError } = await db
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();

    if (accountProfileError || !accountProfile) {
        throw new Error("Your account type could not be verified. No withdrawal was created.");
    }

    const accountRole = String(accountProfile.role || "").trim().toLowerCase();
    if (!["tasker", "user"].includes(accountRole)) {
        throw new Error("Withdrawals are available only to Tasker accounts. Poster payments are managed separately in the Poster workspace.");
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
        throw new Error("Enter a valid withdrawal amount.");
    }
    const settingsData = await settings();
    if (settingsData.withdrawals_enabled === false) {
        throw new Error("Withdrawal requests are currently disabled.");
    }
    const minimum = Number(settingsData.minimum_withdrawal ?? 500);
    if (amount < minimum) {
        throw new Error("Minimum withdrawal is ₦" + minimum.toLocaleString("en-NG") + ".");
    }
    const verified = await resolveNigerianAccount(String(body.bank_code || ""), String(body.account_number || ""));
    const clientName = String(body.account_name || "").trim().toLocaleLowerCase();
    if (!clientName || clientName !== verified.account_name.toLocaleLowerCase()) {
        throw new Error("The verified account details changed. Verify the account again.");
    }
    const dailyLimit = Math.max(1, Number(settingsData.withdrawals_per_day || 1));
    const { data: requestResult, error: requestError } = await db.rpc("create_verified_withdrawal_request", {
        p_user_id: userId,
        p_amount: amount,
        p_daily_limit: dailyLimit,
        p_bank_name: verified.bank_name,
        p_bank_code: verified.bank_code,
        p_account_name: verified.account_name,
        p_account_number: verified.account_number,
    });
    if (requestError || !requestResult?.success) {
        console.error("Atomic verified withdrawal request failed:", requestError);
        throw new Error(requestError?.message || "Your verified withdrawal request could not be saved. Please try again.");
    }
    return { success: true, withdrawal_id: requestResult.withdrawal_id, account_name: verified.account_name, bank_name: verified.bank_name };
}

/* =========================================================
FLUTTERWAVE BANK PAYOUTS FOR APPROVED TASKER WITHDRAWALS
========================================================= */
async function requireActivePayoutAdmin(adminUserId: string) {
    const { data, error } = await db.from("admin_users")
        .select("user_id").eq("user_id", adminUserId).eq("active", true).maybeSingle();
    if (error || !data) throw new Error("Active administrator access is required to send or check a bank payout.");
}

async function saveWithdrawalPayoutSummary(withdrawalId: number, status: string, reference: string | null, transferId: string | null) {
    const { error } = await db.from("withdrawals").update({
        flutterwave_transfer_status: status,
        flutterwave_transfer_reference: reference,
        flutterwave_transfer_id: transferId,
        flutterwave_transfer_updated_at: new Date().toISOString(),
    }).eq("id", withdrawalId);
    if (error) throw new Error("Could not save the withdrawal payout status for the administrator.");
}
async function syncFlutterwaveWithdrawalTransfer(withdrawal: any, attempt: any, userClient: ReturnType<typeof createClient>) {
    let providerResult: any;
    try {
        if (attempt.flw_transfer_id) {
            providerResult = await flutterwave("/transfers/" + encodeURIComponent(String(attempt.flw_transfer_id)), { method: "GET" });
        } else {
            providerResult = await flutterwave("/transfers?reference=" + encodeURIComponent(String(attempt.transfer_reference)), { method: "GET" });
        }
    } catch (error) {
        await db.from("flutterwave_withdrawal_transfers").update({
            status: "unknown",
            last_checked_at: new Date().toISOString(),
            last_error: String(error instanceof Error ? error.message : "Transfer status could not be checked.").slice(0, 500),
            updated_at: new Date().toISOString(),
        }).eq("id", attempt.id);
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "unknown", String(attempt.transfer_reference), attempt.flw_transfer_id ? String(attempt.flw_transfer_id) : null);
        return { success: false, status: "unknown", message: "Flutterwave could not confirm the transfer status. The payout is locked against duplicate sending. Check again later." };
    }

    let transfer = providerResult?.data;
    if (Array.isArray(transfer)) {
        transfer = transfer.find((item: any) => String(item?.reference || "") === String(attempt.transfer_reference));
    }
    if (!transfer || String(transfer.reference || "") !== String(attempt.transfer_reference)) {
        await db.from("flutterwave_withdrawal_transfers").update({
            status: "unknown",
            last_checked_at: new Date().toISOString(),
            last_error: "Flutterwave has not returned this exact transfer reference.",
            updated_at: new Date().toISOString(),
        }).eq("id", attempt.id);
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "unknown", String(attempt.transfer_reference), attempt.flw_transfer_id ? String(attempt.flw_transfer_id) : null);
        return { success: false, status: "unknown", message: "Flutterwave has not returned a matching transfer yet. No second transfer was sent." };
    }

    const transferId = transfer.id ? String(transfer.id) : null;
    const providerStatus = String(transfer.status || "").trim().toLowerCase();
    const expectedAmount = Number(withdrawal.payout_amount);
    const actualAmount = Number(transfer.amount);
    const accountMatches = String(transfer.account_number || "").replace(/\s/g, "") === String(withdrawal.account_number || "").replace(/\s/g, "");
    const bankMatches = String(transfer.bank_code || transfer.bankCode || "").trim() === String(withdrawal.bank_code || "").trim();
    const normalizeName = (value: unknown) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const beneficiaryMatches = normalizeName(transfer.full_name || transfer.beneficiary_name) === normalizeName(withdrawal.account_name);
    const amountMatches = Number.isFinite(actualAmount) && Math.round(actualAmount * 100) === Math.round(expectedAmount * 100);
    const currencyMatches = String(transfer.currency || "").toUpperCase() === "NGN";

    if (!transferId || !accountMatches || !bankMatches || !beneficiaryMatches || !amountMatches || !currencyMatches) {
        await db.from("flutterwave_withdrawal_transfers").update({
            status: "review_required",
            flw_transfer_id: transferId,
            provider_status: providerStatus || "unknown",
            last_checked_at: new Date().toISOString(),
            last_error: "Transfer details did not exactly match the approved withdrawal. Manual review required.",
            updated_at: new Date().toISOString(),
        }).eq("id", attempt.id);
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "review_required", String(attempt.transfer_reference), transferId);
        return { success: false, status: "review_required", message: "Flutterwave returned transfer details that do not exactly match the approved withdrawal. The payout has been stopped for manual review." };
    }

    const now = new Date().toISOString();
    if (["successful", "success"].includes(providerStatus)) {
        const { error: attemptError } = await db.from("flutterwave_withdrawal_transfers").update({
            status: "successful",
            flw_transfer_id: transferId,
            provider_status: providerStatus,
            last_checked_at: now,
            last_error: null,
            updated_at: now,
        }).eq("id", attempt.id);
        if (attemptError) throw new Error("Flutterwave confirmed the transfer, but the payout record could not be updated. Check status again; do not resend.");
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "successful", String(transfer.reference), transferId);
        const { data: paid, error: paidError } = await userClient.rpc("admin_mark_withdrawal_paid_safe", {
            p_withdrawal_id: withdrawal.id,
            p_payout_reference: String(transfer.reference),
        });
        if (paidError || !paid || paid.success !== true || paid.status !== "paid") {
            console.error("Verified Flutterwave payout could not update withdrawal status:", paidError);
            return { success: false, status: "successful_review", transfer_reference: transfer.reference, message: "Flutterwave confirms the bank transfer succeeded, but NAIJA TASK could not finish updating the withdrawal record. Do not resend. An administrator must reconcile this payout." };
        }
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "paid", String(transfer.reference), transferId);
        return { success: true, status: "paid", transfer_reference: transfer.reference, message: "Flutterwave confirms the bank payout succeeded. The withdrawal is now recorded as paid." };
    }

    if (["failed", "reversed", "cancelled", "canceled"].includes(providerStatus)) {
        const { error } = await db.from("flutterwave_withdrawal_transfers").update({
            status: "failed",
            flw_transfer_id: transferId,
            provider_status: providerStatus,
            last_checked_at: now,
            last_error: String(transfer.complete_message || providerStatus).slice(0, 500),
            updated_at: now,
        }).eq("id", attempt.id);
        if (error) throw new Error("Flutterwave returned a failed transfer, but the payout record could not be updated.");
        await saveWithdrawalPayoutSummary(Number(withdrawal.id), "failed", String(transfer.reference), transferId);
        return { success: false, status: "failed", transfer_reference: transfer.reference, message: "Flutterwave reports that this transfer failed. The withdrawal remains approved and unpaid; an administrator can review before retrying." };
    }

    const { error } = await db.from("flutterwave_withdrawal_transfers").update({
        status: "processing",
        flw_transfer_id: transferId,
        provider_status: providerStatus || "unknown",
        last_checked_at: now,
        last_error: null,
        updated_at: now,
    }).eq("id", attempt.id);
    if (error) throw new Error("Transfer status was retrieved but could not be saved.");
    return { success: true, status: "processing", transfer_reference: transfer.reference, message: "Flutterwave has accepted the transfer, but it is not yet confirmed as successful. NAIJA TASK will not mark it paid until Flutterwave confirms completion." };
}

async function adminSendOrCheckWithdrawalTransfer(adminUserId: string, withdrawalId: number, userClient: ReturnType<typeof createClient>) {
    await requireActivePayoutAdmin(adminUserId);
    if (!Number.isSafeInteger(withdrawalId) || withdrawalId <= 0) throw new Error("A valid withdrawal ID is required.");

    const { data: withdrawal, error: withdrawalError } = await db.from("withdrawals")
        .select("id,user_id,amount,fee_amount,payout_amount,status,bank_name,bank_code,account_name,account_number,payout_reference")
        .eq("id", withdrawalId).maybeSingle();
    if (withdrawalError || !withdrawal) throw new Error("The withdrawal request could not be found.");
    if (String(withdrawal.status || "").toLowerCase() === "paid") {
        return { success: true, status: "paid", message: "This withdrawal is already recorded as paid." };
    }
    if (String(withdrawal.status || "").toLowerCase() !== "approved") {
        throw new Error("Approve the withdrawal first. Only approved withdrawals can be sent to a bank.");
    }
    const amount = Number(withdrawal.payout_amount);
    if (!Number.isSafeInteger(amount) || amount <= 0 ||
        !/^\d{10}$/.test(String(withdrawal.account_number || "")) ||
        !String(withdrawal.bank_code || "").trim() ||
        !String(withdrawal.account_name || "").trim()) {
        throw new Error("The approved withdrawal is missing a valid payout amount or verified bank details.");
    }

    const { data: existing, error: existingError } = await db.from("flutterwave_withdrawal_transfers")
        .select("*").eq("withdrawal_id", withdrawalId).maybeSingle();
    if (existingError) throw new Error("Could not check whether this withdrawal already has a Flutterwave transfer.");

    if (existing && ["initiating", "unknown", "processing", "successful", "review_required"].includes(String(existing.status))) {
        return await syncFlutterwaveWithdrawalTransfer(withdrawal, existing, userClient);
    }

    let attempt = existing;
    if (existing && String(existing.status) === "failed") {
        const newReference = "NTW-" + withdrawalId + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
        const { data: retried, error: retryError } = await db.from("flutterwave_withdrawal_transfers").update({
            transfer_reference: newReference,
            flw_transfer_id: null,
            amount,
            status: "initiating",
            provider_status: null,
            created_by: adminUserId,
            last_checked_at: null,
            last_error: null,
            updated_at: new Date().toISOString(),
        }).eq("id", existing.id).eq("status", "failed").select("*").maybeSingle();
        if (retryError || !retried) throw new Error("This failed transfer changed while it was being retried. Refresh the withdrawal list.");
        attempt = retried;
    } else if (!existing) {
        const reference = "NTW-" + withdrawalId + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
        const { data: created, error: createError } = await db.from("flutterwave_withdrawal_transfers").insert({
            withdrawal_id: withdrawalId,
            transfer_reference: reference,
            amount,
            currency: "NGN",
            status: "initiating",
            created_by: adminUserId,
        }).select("*").single();
        if (createError || !created) {
            // A concurrent admin click may have created the unique row.
            const { data: raced } = await db.from("flutterwave_withdrawal_transfers")
                .select("*").eq("withdrawal_id", withdrawalId).maybeSingle();
            if (raced) return await syncFlutterwaveWithdrawalTransfer(withdrawal, raced, userClient);
            throw new Error("Could not safely reserve a unique payout reference. No transfer was sent.");
        }
        attempt = created;
    } else {
        throw new Error("This withdrawal payout is in a state that requires manual review.");
    }
    await saveWithdrawalPayoutSummary(withdrawalId, "initiating", String(attempt.transfer_reference), null);

    try {
        const provider = await flutterwave("/transfers", {
            method: "POST",
            body: JSON.stringify({
                account_bank: String(withdrawal.bank_code),
                account_number: String(withdrawal.account_number),
                amount,
                currency: "NGN",
                debit_currency: "NGN",
                beneficiary_name: String(withdrawal.account_name),
                reference: String(attempt.transfer_reference),
                narration: "NAIJA TASK tasker withdrawal #" + withdrawalId,
            }),
        });
        const transfer = provider?.data;
        if (provider?.status !== "success" || !transfer ||
            String(transfer.reference || "") !== String(attempt.transfer_reference)) {
            await db.from("flutterwave_withdrawal_transfers").update({
                status: "unknown",
                provider_status: String(transfer?.status || "unknown"),
                flw_transfer_id: transfer?.id ? String(transfer.id) : null,
                last_checked_at: new Date().toISOString(),
                last_error: "Flutterwave did not return a matching transfer reference. Reconcile before retrying.",
                updated_at: new Date().toISOString(),
            }).eq("id", attempt.id);
            await saveWithdrawalPayoutSummary(withdrawalId, "unknown", String(attempt.transfer_reference), transfer?.id ? String(transfer.id) : null);
            return { success: false, status: "unknown", message: "Flutterwave did not return a clear transfer result. The reference is reserved; check its status before attempting anything else." };
        }
        return await syncFlutterwaveWithdrawalTransfer(withdrawal, {
            ...attempt,
            flw_transfer_id: transfer.id ? String(transfer.id) : null,
        }, userClient);
    } catch (error) {
        await db.from("flutterwave_withdrawal_transfers").update({
            status: "unknown",
            last_checked_at: new Date().toISOString(),
            last_error: String(error instanceof Error ? error.message : "Transfer initiation response was not conclusive.").slice(0, 500),
            updated_at: new Date().toISOString(),
        }).eq("id", attempt.id);
        await saveWithdrawalPayoutSummary(withdrawalId, "unknown", String(attempt.transfer_reference), attempt.flw_transfer_id ? String(attempt.flw_transfer_id) : null);
        return { success: false, status: "unknown", transfer_reference: attempt.transfer_reference, message: "Flutterwave did not return a conclusive response. The payout is locked against duplicate sending; use Check payout status before retrying." };
    }
}

/* =========================================================
POSTER WALLET DEPOSITS
========================================================= */
async function initiatePosterWalletDeposit(user: { id: string; email?: string }, amountInput: unknown, redirectUrl: string) {
    const amount = amountOf(amountInput);
    const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError || !profile || !["poster", "task_poster"].includes(String(profile.role || "").toLowerCase())) throw new Error("Only a registered Poster can deposit into the Poster Wallet.");
    if (!user.email || !user.email.includes("@")) throw new Error("Your Poster account needs a valid email address.");
    const txRef = newReference();
    const { data: deposit, error: insertError } = await db.from("deposits").insert({
        user_id: user.id, amount, payment_method: "FLUTTERWAVE", reference: txRef,
        status: "pending", currency: "NGN", provider_status: "checkout_created"
    }).select("id").single();
    if (insertError || !deposit) throw new Error("Could not create the deposit record. No checkout was started.");
    try {
        const checkoutResult = await checkout(user.id, user.email, "Poster Wallet deposit", txRef, amount, redirectUrl, { deposit_id: deposit.id, wallet_type: "poster" });
        return { ...checkoutResult, deposit_id: deposit.id, amount, currency: "NGN" };
    } catch (error) {
        await db.from("deposits").update({ provider_status: "checkout_initialization_failed", updated_at: new Date().toISOString() }).eq("id", deposit.id).eq("status", "pending");
        throw error;
    }
}

async function initiateNaijaOneBillOrderPayment(user: { id: string; email?: string }, metadata: Record<string, unknown>, redirectUrl: string) {
    const orderId = String(metadata.order_id || "");
    const productId = String(metadata.product_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f-]{36}$/i.test(productId)) throw new Error("The bill order is incomplete.");
    const { data: order, error: orderError } = await db.from("naijaone_bill_orders").select("*")
        .eq("id", orderId).eq("user_id", user.id).eq("status", "verified").maybeSingle();
    if (orderError || !order) throw new Error("Verify your bill details again before paying.");
    const { data: product, error: productError } = await db.from("naijaone_bill_catalogue").select("*")
        .eq("id", productId).eq("service_id", order.service_id).eq("active", true).eq("availability_status", "available").maybeSingle();
    if (productError || !product) throw new Error("This bill product is no longer available.");
    const tvRenew = order.category === "tv" && order.delivery_data?.subscription_type === "renew";
    let base = tvRenew ? Number(order.verification_response?.Renewal_Amount || 0) :
        order.category === "electricity" ? Number(metadata.amount || 0) : Number(product.provider_amount || 0);
    if (order.category === "electricity") {
        if (!Number.isFinite(base) || base < 500 || base > 500000) throw new Error("Enter an electricity amount between ₦500 and ₦500,000.");
    } else if (!Number.isFinite(base) || base <= 0 || (!tvRenew && Math.round(base * 100) !== Math.round(Number(product.provider_amount) * 100)) ) {
        throw new Error("The supplier price could not be confirmed. Refresh the plan and try again.");
    }
    const quantity = order.service_id === "waec" ? Math.max(1, Math.min(10, Number(metadata.quantity || 1))) : 1;
    base = Number((base * quantity).toFixed(2));
    const total = Number((base * 1.12).toFixed(2));
    const { data: oldPayment, error: oldError } = await db.from("naijaone_bill_direct_payments").select("*").eq("order_id", orderId).maybeSingle();
    if (oldError) throw new Error("Could not check your previous direct payment attempt.");
    if (oldPayment && ["pending", "successful", "review_required", "refund_review"].includes(String(oldPayment.status))) {
        throw new Error("A previous direct payment for this order is still being checked or has already been received. Check your order status; do not pay again.");
    }
    const txRef = newReference();
    const paymentRow = { user_id: user.id, order_id: orderId, amount: total, currency: "NGN", tx_ref: txRef,
        status: "pending", provider_status: "checkout_created", updated_at: new Date().toISOString() };
    let paymentId = "";
    if (oldPayment) {
        const { data: updated, error } = await db.from("naijaone_bill_direct_payments").update(paymentRow).eq("id", oldPayment.id).eq("status", "failed").select("id").single();
        if (error || !updated) throw new Error("The previous payment attempt could not be safely reopened.");
        paymentId = updated.id;
    } else {
        const { data: created, error } = await db.from("naijaone_bill_direct_payments").insert(paymentRow).select("id").single();
        if (error || !created) throw new Error("Could not create the direct bill payment record.");
        paymentId = created.id;
    }
    const { error: orderUpdateError } = await db.from("naijaone_bill_orders").update({
        provider_amount: base, customer_amount: total,
        variation_code: order.category === "electricity" ? order.variation_code : product.variation_code,
        delivery_data: { ...order.delivery_data, product_id: product.id, quantity, payment_method: "flutterwave" },
        updated_at: new Date().toISOString()
    }).eq("id", orderId).eq("user_id", user.id).eq("status", "verified");
    if (orderUpdateError) { await db.from("naijaone_bill_direct_payments").update({status:"failed",provider_status:"order_update_failed",updated_at:new Date().toISOString()}).eq("id",paymentId).eq("status","pending"); throw new Error("Could not save the verified bill total. No payment was started."); }
    try {
        const checkoutResult = await checkout(user.id, user.email || "", "NaijaOne bill purchase", txRef, total, redirectUrl, {
            bill_order_id: orderId, direct_payment_id: paymentId, wallet_type: "naijaone_bill"
        });
        return { ...checkoutResult, order_id: orderId, amount: total, currency: "NGN" };
    } catch (error) {
        await db.from("naijaone_bill_direct_payments").update({ status: "failed", provider_status: "checkout_initialization_failed", updated_at: new Date().toISOString() }).eq("id", paymentId).eq("status", "pending");
        throw error;
    }
}

async function verifyNaijaOneBillOrderPayment(userId: string, txRef: string, transactionId: string, orderId: string, authHeader: string) {
    if (!txRef || !transactionId || !/^[0-9a-f-]{36}$/i.test(orderId)) throw new Error("The bill payment return is incomplete. Do not pay again.");
    const { data: payment, error } = await db.from("naijaone_bill_direct_payments").select("*")
        .eq("tx_ref", txRef).eq("order_id", orderId).eq("user_id", userId).maybeSingle();
    if (error || !payment) throw new Error("This Flutterwave payment reference does not match your bill order.");
    if (payment.status === "failed") return { success: false, status: "failed", message: "Flutterwave did not complete this payment." };
    const transaction = await verifyTransaction(transactionId, txRef);
    requireExactAmount(transaction.amount, payment.amount);
    await claimFlutterwaveTransaction(String(transaction.id), "naijaone_bill_direct_payments", String(payment.id), txRef, userId, payment.amount);
    if (payment.status !== "successful") {
        const { error: updateError } = await db.from("naijaone_bill_direct_payments").update({
            status: "successful", provider_status: "flutterwave_verified", provider_transaction_id: String(transaction.id), updated_at: new Date().toISOString()
        }).eq("id", payment.id).eq("status", "pending");
        if (updateError) throw new Error("Flutterwave verified your payment, but the bill payment record could not be updated. Do not pay again; contact support with " + txRef + ".");
    }
    const { data: billOrder, error: billOrderError } = await db.from("naijaone_bill_orders")
        .select("delivery_data,customer_phone,provider_amount").eq("id", orderId).eq("user_id", userId).single();
    if (billOrderError || !billOrder) throw new Error("The verified bill order could not be loaded. Your payment is recorded; contact support with " + txRef + ".");
    const billResult = await fetch(SUPABASE_URL + "/functions/v1/naijaone-bill-payments", {
        method: "POST",
        headers: { "Authorization": authHeader, "apikey": Deno.env.get("SUPABASE_ANON_KEY") || SERVICE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "purchase", payment_method: "flutterwave", flutterwave_tx_ref: txRef,
            order_id: orderId, product_id: String(billOrder.delivery_data?.product_id || ""),
            phone: String(billOrder.customer_phone || ""), amount: Number(billOrder.provider_amount || 0),
            quantity: Number(billOrder.delivery_data?.quantity || 1) })
    });
    let result: any = null;
    try { result = await billResult.json(); } catch { /* return a safe pending state */ }
    if (!billResult.ok && billResult.status !== 202) throw new Error(result?.message || "Your payment was verified, but supplier processing needs review. Do not pay again.");
    return { success: result?.status === "successful", status: result?.status || "manual_review", delivery: result?.delivery || null,
        message: result?.message || "Your payment was verified and supplier processing is being checked.", tx_ref: txRef };
}

async function reconcileNaijaOneBillOrderPayment(userId: string, txRef: string, orderId: string, authHeader: string) {
    if (!txRef || txRef.length > 200 || !/^[0-9a-f-]{36}$/i.test(orderId)) throw new Error("The direct bill payment reference is incomplete.");
    const { data: payment, error } = await db.from("naijaone_bill_direct_payments").select("*")
        .eq("user_id", userId).eq("order_id", orderId).eq("tx_ref", txRef).maybeSingle();
    if (error || !payment) throw new Error("The direct bill payment could not be found.");
    if (payment.status === "failed") return { success: false, status: "failed" };
    const response = await fetch("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
        { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } });
    let result: any = null; try { result = await response.json(); } catch {}
    const transaction = result?.data;
    if (response.ok && result?.status === "success" && transaction && String(transaction.tx_ref || "") === txRef) {
        const providerStatus = String(transaction.status || "").toLowerCase();
        if (providerStatus === "successful") return await verifyNaijaOneBillOrderPayment(userId, txRef, String(transaction.id || ""), orderId, authHeader);
        if (["failed","cancelled","canceled","expired","declined"].includes(providerStatus)) {
            const { error: updateError } = await db.from("naijaone_bill_direct_payments").update({status:"failed",provider_status:providerStatus,updated_at:new Date().toISOString()}).eq("id",payment.id).eq("status","pending");
            if (updateError) throw new Error("Flutterwave confirmed the attempt failed, but its status could not be updated.");
            return {success:false,status:"failed"};
        }
        await db.from("naijaone_bill_direct_payments").update({provider_status:providerStatus||"pending",updated_at:new Date().toISOString()}).eq("id",payment.id).eq("status","pending");
        return {success:false,status:"pending"};
    }
    const message=String(result?.message||result?.error||"").toLowerCase();
    const notFound=[400,404].includes(response.status)&&result?.status==="error"&&result?.data==null&&/(no transaction (was )?found|transaction (was )?not found|transaction does not exist|no transaction exists)/i.test(message);
    if(notFound){const {error:updateError}=await db.from("naijaone_bill_direct_payments").update({status:"failed",provider_status:"not_found",updated_at:new Date().toISOString()}).eq("id",payment.id).eq("status","pending");if(updateError)throw new Error("The failed attempt could not be released for another payment.");return {success:false,status:"failed"};}
    return {success:false,status:"pending",message:"Flutterwave has not provided a final result yet. Do not pay again."};
}

async function initiateNaijaOneWalletDeposit(user: { id: string; email?: string }, amountInput: unknown, redirectUrl: string) {
    const amount = amountOf(amountInput);
    if (amount < 100 || amount > 500000) throw new Error("NaijaOne wallet funding must be between ₦100 and ₦500,000.");
    const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError || !profile || String(profile.role || "").toLowerCase() !== "user") throw new Error("Only a NaijaOne account can fund the NaijaOne wallet.");
    if (!user.email || !user.email.includes("@")) throw new Error("Your NaijaOne account needs a valid email address.");
    const txRef = newReference();
    const { data: deposit, error: insertError } = await db.from("naijaone_wallet_deposits").insert({
        user_id: user.id, amount, currency: "NGN", tx_ref: txRef, status: "pending", provider_status: "checkout_created"
    }).select("id").single();
    if (insertError || !deposit) throw new Error("Could not create the NaijaOne wallet funding record. No checkout was started.");
    try {
        const checkoutResult = await checkout(user.id, user.email, "NaijaOne Wallet funding", txRef, amount, redirectUrl, {
            deposit_id: deposit.id, wallet_type: "naijaone"
        });
        return { ...checkoutResult, deposit_id: deposit.id, amount, currency: "NGN" };
    } catch (error) {
        await db.from("naijaone_wallet_deposits").update({
            status: "failed", provider_status: "checkout_initialization_failed", updated_at: new Date().toISOString()
        }).eq("id", deposit.id).eq("status", "pending");
        throw error;
    }
}

async function reconcileNaijaOneWalletDeposit(userId: string, txRef: string) {
    if (!txRef || txRef.length > 200) throw new Error("A valid wallet funding reference is required.");
    const { data: deposit, error } = await db.from("naijaone_wallet_deposits")
        .select("id,user_id,amount,currency,tx_ref,status,provider_transaction_id")
        .eq("user_id", userId).eq("tx_ref", txRef).maybeSingle();
    if (error || !deposit) throw new Error("The NaijaOne wallet funding record could not be found.");
    if (deposit.status !== "pending") return { success: deposit.status === "successful", status: deposit.status };
    const providerResponse = await fetch(
        "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(txRef),
        { method: "GET", headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } }
    );
    let providerResult: any = null;
    try { providerResult = await providerResponse.json(); } catch { /* keep pending on unreadable response */ }
    const tx = providerResult?.data;
    const now = new Date().toISOString();
    if (providerResponse.ok && providerResult?.status === "success" && tx &&
        String(tx.tx_ref || "") === txRef) {
        const providerStatus = String(tx.status || "").toLowerCase();
        if (providerStatus === "successful") {
            const transactionId = String(tx.id || "");
            if (!transactionId ||
                Math.round(Number(tx.amount) * 100) !== Math.round(Number(deposit.amount) * 100) ||
                String(tx.currency || "").toUpperCase() !== "NGN") {
                await db.from("naijaone_wallet_deposits").update({
                    status: "review_required", provider_status: "review_required",
                    provider_transaction_id: transactionId || null, updated_at: now
                }).eq("id", deposit.id).eq("status", "pending");
                return { success: false, status: "review_required" };
            }
            return await verifyNaijaOneWalletDeposit(userId, txRef, transactionId);
        }
        if (["failed","cancelled","canceled","expired","declined"].includes(providerStatus)) {
            const { error: updateError } = await db.from("naijaone_wallet_deposits").update({
                status: "failed", provider_status: providerStatus, updated_at: now
            }).eq("id", deposit.id).eq("status", "pending");
            if (updateError) throw new Error("Flutterwave confirmed the payment did not complete, but the funding status could not be updated.");
            return { success: false, status: "failed", provider_status: providerStatus };
        }
        await db.from("naijaone_wallet_deposits").update({
            provider_status: providerStatus || "pending", updated_at: now
        }).eq("id", deposit.id).eq("status", "pending");
        return { success: false, status: "pending" };
    }
    const providerMessage = String(providerResult?.message || providerResult?.error || "").toLowerCase();
    const definitelyNotFound = [400,404].includes(providerResponse.status) &&
        providerResult?.status === "error" && providerResult?.data == null &&
        /(no transaction (was )?found|transaction (was )?not found|transaction does not exist|no transaction exists)/i.test(providerMessage);
    if (definitelyNotFound) {
        const { error: updateError } = await db.from("naijaone_wallet_deposits").update({
            status: "failed", provider_status: "not_found", updated_at: now
        }).eq("id", deposit.id).eq("status", "pending").is("provider_transaction_id", null);
        if (updateError) throw new Error("Flutterwave found no payment for this reference, but the funding status could not be updated.");
        return { success: false, status: "failed", provider_status: "not_found" };
    }
    return { success: false, status: "pending", message: "Flutterwave has not provided a final payment result yet." };
}

async function verifyNaijaOneWalletDeposit(userId: string, txRef: string, transactionId: string) {
    if (!txRef || !transactionId) throw new Error("The NaijaOne wallet funding reference is incomplete.");
    const { data: deposit, error } = await db.from("naijaone_wallet_deposits")
        .select("id,user_id,amount,currency,tx_ref,status,provider_transaction_id")
        .eq("user_id", userId).eq("tx_ref", txRef).maybeSingle();
    if (error || !deposit) throw new Error("The NaijaOne wallet funding record could not be found.");
    if (String(deposit.status).toLowerCase() === "successful") {
        const { data: wallet } = await db.from("naijaone_wallets").select("balance").eq("user_id", userId).maybeSingle();
        return { success: true, status: "successful", already_credited: true, balance: Number(wallet?.balance || 0) };
    }
    if (String(deposit.status).toLowerCase() !== "pending") return { success: false, status: deposit.status };
    const response = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify", {
        headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" }
    });
    let result: any;
    try { result = await response.json(); } catch { throw new Error("Flutterwave returned an unreadable verification response."); }
    const tx = result?.data;
    if (!response.ok || result?.status !== "success" || !tx) throw new Error("Flutterwave could not verify this wallet funding yet. Please try again.");
    const verifiedId = String(tx.id || ""), verifiedRef = String(tx.tx_ref || ""), status = String(tx.status || "").toLowerCase();
    if (verifiedId !== transactionId || verifiedRef !== txRef) throw new Error("The Flutterwave transaction does not match this NaijaOne wallet funding record.");
    if (status !== "successful") {
        if (["failed","cancelled","canceled","expired","declined"].includes(status)) {
            await db.from("naijaone_wallet_deposits").update({ status: "failed", provider_status: status, updated_at: new Date().toISOString() })
                .eq("id", deposit.id).eq("status", "pending");
            return { success: false, status: "failed" };
        }
        await db.from("naijaone_wallet_deposits").update({ provider_status: status || "pending", updated_at: new Date().toISOString() })
            .eq("id", deposit.id).eq("status", "pending");
        return { success: false, status: "pending" };
    }
    const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(deposit.amount) * 100);
    const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
    if (!amountMatches || !currencyMatches) {
        await db.from("naijaone_wallet_deposits").update({ status: "review_required", provider_status: "review_required", provider_transaction_id: verifiedId, updated_at: new Date().toISOString() })
            .eq("id", deposit.id).eq("status", "pending");
        throw new Error("The payment amount or currency does not match. The NaijaOne wallet was not credited; Admin review is required.");
    }
    const ledger = {
        transaction_id: verifiedId, payment_table: "naijaone_wallet_deposits", payment_record_id: String(deposit.id),
        tx_ref: txRef, user_id: userId, amount: Number(deposit.amount), currency: "NGN"
    };
    const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert(ledger);
    if (ledgerError) {
        const { data: old } = await db.from("flutterwave_transaction_ledger").select("*").eq("transaction_id", verifiedId).maybeSingle();
        if (!old || old.payment_table !== ledger.payment_table || String(old.payment_record_id) !== String(deposit.id) ||
            old.tx_ref !== txRef || old.user_id !== userId ||
            Math.round(Number(old.amount) * 100) !== Math.round(Number(deposit.amount) * 100) || old.currency !== "NGN") {
            throw new Error("This Flutterwave transaction is already linked to another payment. The NaijaOne wallet was not credited.");
        }
    }
    const { data: credited, error: creditError } = await db.rpc("credit_naijaone_wallet_deposit", {
        p_deposit_id: deposit.id, p_tx_ref: txRef, p_transaction_id: verifiedId
    });
    if (creditError || !credited?.success) throw new Error("Payment was verified, but NaijaOne wallet crediting is still processing. Do not pay again; refresh the wallet shortly.");
    return { success: true, status: "successful", ...credited };
}

async function verifyPosterWalletDeposit(userId: string, txRef: string, transactionId: string) {
    if (!txRef || !transactionId) throw new Error("The deposit payment reference is incomplete.");
    const { data: deposit, error } = await db.from("deposits").select("id,user_id,amount,payment_method,reference,status,currency,provider_transaction_id").eq("user_id", userId).eq("reference", txRef).maybeSingle();
    if (error || !deposit) throw new Error("The Poster Wallet deposit could not be found.");
    if (String(deposit.payment_method || "").toLowerCase() !== "flutterwave") throw new Error("This deposit was not created through Flutterwave.");
    if (["successful","success","verified","paid","completed"].includes(String(deposit.status || "").toLowerCase())) {
        const { data: wallet } = await db.from("poster_wallets").select("balance").eq("user_id", userId).maybeSingle();
        return { success: true, status: "successful", already_credited: true, balance: Number(wallet?.balance || 0) };
    }
    const response = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify", { headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } });
    let result: any; try { result = await response.json(); } catch { throw new Error("Flutterwave returned an unreadable verification response."); }
    const tx = result?.data;
    if (!response.ok || result?.status !== "success" || !tx) throw new Error("Flutterwave could not verify this deposit yet. Please try again.");
    const verifiedId = String(tx.id || ""), verifiedRef = String(tx.tx_ref || ""), status = String(tx.status || "").toLowerCase();
    if (verifiedId !== transactionId || verifiedRef !== txRef) throw new Error("The provider transaction does not match this deposit.");
    if (status !== "successful") {
        if (["failed","cancelled","canceled","expired","declined"].includes(status)) {
            await db.from("deposits").update({ status: "failed", provider_status: status, updated_at: new Date().toISOString() }).eq("id", deposit.id).eq("status", "pending");
            return { success: false, status: "failed" };
        }
        await db.from("deposits").update({ provider_status: status || "pending", updated_at: new Date().toISOString() }).eq("id", deposit.id).eq("status", "pending");
        return { success: false, status: "pending" };
    }
    const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(deposit.amount) * 100);
    const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
    if (!amountMatches || !currencyMatches) {
        await db.from("deposits").update({ provider_status: "review_required", updated_at: new Date().toISOString() }).eq("id", deposit.id);
        throw new Error("The payment amount or currency does not match. Your wallet has not been credited; Admin review is required.");
    }
    const ledger = { transaction_id: verifiedId, payment_table: "deposits", payment_record_id: String(deposit.id), tx_ref: txRef, user_id: userId, amount: Number(deposit.amount), currency: "NGN" };
    const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert(ledger);
    if (ledgerError) {
        const { data: old } = await db.from("flutterwave_transaction_ledger").select("*").eq("transaction_id", verifiedId).maybeSingle();
        if (!old || old.payment_table !== "deposits" || String(old.payment_record_id) !== String(deposit.id) || old.tx_ref !== txRef || old.user_id !== userId || Math.round(Number(old.amount)*100) !== Math.round(Number(deposit.amount)*100) || old.currency !== "NGN") throw new Error("This provider transaction is already linked to another payment. The wallet was not credited.");
    }
    const { data: credited, error: creditError } = await db.rpc("credit_verified_poster_deposit", { p_deposit_id: Number(deposit.id), p_tx_ref: txRef, p_transaction_id: verifiedId });
    if (creditError || !credited?.success) throw new Error("Payment was verified, but wallet crediting is still processing. Do not pay again; refresh the wallet shortly.");
    return { success: true, status: "successful", ...credited };
}

/* =========================================================
MAIN EDGE FUNCTION
========================================================= */
Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", {
            headers: cors(req),
        });
    }
    if (req.method !== "POST") {
        return errorResponse(req, "Use POST.", 405);
    }
    if (!SUPABASE_URL || !SERVICE_KEY || !FLW_SECRET_KEY) {
        return errorResponse(req, "Payment secrets are not configured in Supabase.", 500);
    }
    try {
        const origin = req.headers.get("Origin") || "";
        if (origin && !ALLOWED_ORIGINS.has(origin)) {
            return errorResponse(req, "This website is not permitted to use NAIJA TASK payments.", 403);
        }
        const authHeader = req.headers.get("Authorization") || "";
        if (!authHeader.startsWith("Bearer ")) {
            return errorResponse(req, "Please sign in first.", 401);
        }
        const token = authHeader.slice(7);
        const userClient = createClient(SUPABASE_URL, SERVICE_KEY, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
            global: {
                headers: {
                    Authorization: "Bearer " + token,
                },
            },
        });
        const { data: auth, error: authError } = await userClient.auth.getUser(token);
        if (authError || !auth.user) {
            return errorResponse(req, "Your session has expired. Sign in again.", 401);
        }
        const user = auth.user;
        let body: Record<string, unknown>;
        try {
            body = await req.json();
        }
        catch {
            return errorResponse(req, "Invalid JSON request.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return errorResponse(req, "Invalid payment request.");
        }
        const action = String(body.action || "");
        const purpose = String(body.purpose || "");
        const metadata = body.metadata && typeof body.metadata === "object" &&
            !Array.isArray(body.metadata)
            ? body.metadata as Record<string, unknown>
            : {};
        const redirectUrl = action === "initiate"
            ? safeUrl(body.redirect_url)
            : "";
        if (action === "banks") {
            return response(req, { success: true, banks: await getNigerianBanks() });
        }
        if (action === "resolve_account") {
            const resolved = await resolveNigerianAccount(String(body.bank_code || ""), String(body.account_number || ""));
            return response(req, { success: true, ...resolved });
        }
        if (action === "save_marketplace_seller_bank_account") {
            return response(req, await saveMarketplaceSellerBankAccount(user.id, String(body.bank_code || ""), String(body.account_number || "")));
        }
        if (action === "request_withdrawal") {
            return response(req, await createVerifiedWithdrawal(user.id, body));
        }
        if (action === "admin_send_or_check_withdrawal_transfer") {
            return response(req, await adminSendOrCheckWithdrawalTransfer(user.id, Number(body.withdrawal_id), userClient));
        }
        if (action === "admin_process_marketplace_refund") {
            return response(req, await adminProcessMarketplaceRefund(user.id, String(body.refund_id || ""), userClient));
        }
        if (action === "admin_reconcile_pending_membership") {
            return response(req, await adminReconcilePendingMembershipPayments(user.id));
        }
        if (action === "reconcile_membership") {
            return response(req, await reconcileMembershipForUser(
                user.id, purpose, String(body.tx_ref || "")
            ));
        }
        if (action === "initiate") {
            if (purpose === "activation" || purpose === "vip") {
                return response(req, await initiateMembership(user, purpose, redirectUrl));
            }
            if (purpose === "poster_task") {
                return response(req, await initiatePosterPayment(user, String(metadata.task_id || ""), redirectUrl, userClient));
            }
            if (purpose === "naijaone_wallet_deposit") {
                return response(req, await initiateNaijaOneWalletDeposit(user, body.amount, redirectUrl));
            }
            if (purpose === "naijaone_bill_order") {
                return response(req, await initiateNaijaOneBillOrderPayment(user, metadata, redirectUrl));
            }
            if (purpose === "poster_wallet_deposit") {
                return response(req, await initiatePosterWalletDeposit(user, body.amount, redirectUrl));
            }
            if (purpose === "marketplace") {
                return response(req, await initiateMarketplacePayment(user, String(metadata.order_id || ""), redirectUrl));
            }
            if (purpose === "advertisement") {
                return response(req, await initiateAdCampaign(user, body, redirectUrl));
            }
            if (purpose === "airtime" ||
                purpose === "data" ||
                purpose === "electricity" ||
                purpose === "cable_tv" ||
                purpose === "internet_bill") {
                return errorResponse(req, "This service needs a configured airtime and bill-payment provider before it can be sold.");
            }
            return errorResponse(req, "Unsupported payment purpose.");
        }
        if (action === "reconcile_naijaone_wallet_deposit") {
            return response(req, await reconcileNaijaOneWalletDeposit(user.id, String(body.tx_ref || "")));
        }
        if (action === "reconcile_naijaone_bill_order") {
            return response(req, await reconcileNaijaOneBillOrderPayment(user.id, String(body.tx_ref || ""), String(metadata.order_id || ""), authHeader));
        }
        if (action === "verify") {
            const txRef = String(body.tx_ref || "");
            const transactionId = String(body.transaction_id || "");
            if (purpose === "activation" || purpose === "vip") {
                return response(req, await verifyMembership(user.id, purpose, txRef, transactionId));
            }
            if (purpose === "poster_task") {
                return response(req, await verifyPosterPayment(user.id, txRef, transactionId, String(metadata.payment_id || ""), userClient));
            }
            if (purpose === "naijaone_wallet_deposit") {
                return response(req, await verifyNaijaOneWalletDeposit(user.id, txRef, transactionId));
            }
            if (purpose === "naijaone_bill_order") {
                return response(req, await verifyNaijaOneBillOrderPayment(user.id, txRef, transactionId, String(metadata.order_id || ""), authHeader));
            }
            if (purpose === "poster_wallet_deposit") {
                return response(req, await verifyPosterWalletDeposit(user.id, txRef, transactionId));
            }
            if (purpose === "marketplace") {
                return response(req, await verifyMarketplacePayment(user.id, txRef, transactionId, String(metadata.order_id || "")));
            }
            if (purpose === "advertisement") {
                return response(req, await verifyAdPayment(user.id, txRef, transactionId));
            }
            return errorResponse(req, "Unsupported verification purpose.");
        }
        return errorResponse(req, "Unknown payment action.");
    }
    catch (err) {
        console.error("flutterwave-payments:", err);
        return errorResponse(req, err instanceof Error
            ? err.message
            : "Payment request failed.");
    }
});