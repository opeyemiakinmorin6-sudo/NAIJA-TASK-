import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const FLW_SECRET_KEY = Deno.env.get("FLUTTERWAVE_SECRET_KEY") || Deno.env.get("FLW_SECRET_KEY") || "";
const WEBHOOK_SECRET = Deno.env.get("FLW_WEBHOOK_SECRET_HASH") || "";

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

async function verifyWithFlutterwave(transactionId: string) {
  if (!FLW_SECRET_KEY) throw new Error("Flutterwave API secret is not configured.");
  const response = await fetch(
    "https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify",
    { headers: { Authorization: "Bearer " + FLW_SECRET_KEY, "Content-Type": "application/json" } },
  );
  let result: any;
  try { result = await response.json(); } catch { throw new Error("Flutterwave returned an unreadable verification response."); }
  if (!response.ok || result?.status !== "success" || !result?.data) {
    throw new Error("Flutterwave transaction verification is temporarily unavailable.");
  }
  return result.data;
}

async function handleMembershipTransaction(transactionId: string, webhookRef: string) {
  const { data: payment, error } = await db.from("membership_payments")
    .select("id,user_id,purpose,amount,currency,tx_ref,status,flw_transaction_id")
    .eq("tx_ref", webhookRef)
    .maybeSingle();

  if (error) throw new Error("Could not locate the membership payment.");
  if (!payment) return { ignored: true, reason: "No membership payment uses this reference." };
  if (!["activation", "vip"].includes(String(payment.purpose))) {
    return { ignored: true, reason: "Unsupported membership purpose." };
  }

  const tx = await verifyWithFlutterwave(transactionId);
  const verifiedId = String(tx.id || "");
  const verifiedRef = String(tx.tx_ref || "");
  const providerStatus = String(tx.status || "").toLowerCase();
  const now = new Date().toISOString();

  if (verifiedId !== transactionId || verifiedRef !== String(payment.tx_ref)) {
    throw new Error("Flutterwave transaction identity did not match the pending payment.");
  }

  if (providerStatus !== "successful") {
    if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
      const { error: failedError } = await db.from("membership_payments")
        .update({ status: "failed", provider_status: providerStatus, provider_transaction_id: verifiedId, provider_checked_at: now })
        .eq("id", payment.id).eq("status", "pending").is("flw_transaction_id", null);
      if (failedError) throw new Error("Could not save the provider-confirmed failed payment.");
      return { status: "failed" };
    }
    await db.from("membership_payments")
      .update({ provider_status: providerStatus || "pending", provider_transaction_id: verifiedId, provider_checked_at: now })
      .eq("id", payment.id).eq("status", "pending");
    return { status: "pending" };
  }

  const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(payment.amount) * 100);
  const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
  if (!amountMatches || !currencyMatches || !verifiedId) {
    await db.from("membership_payments")
      .update({ provider_status: "review_required", provider_transaction_id: verifiedId || null, provider_checked_at: now })
      .eq("id", payment.id).eq("status", "pending");
    return { status: "review_required" };
  }

  const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert({
    transaction_id: verifiedId,
    payment_table: "membership_payments",
    payment_record_id: String(payment.id),
    tx_ref: String(payment.tx_ref),
    user_id: payment.user_id,
    amount: Number(payment.amount),
    currency: "NGN",
  });

  if (ledgerError && ledgerError.code !== "23505") {
    throw new Error("Could not securely record the Flutterwave transaction.");
  }
  if (ledgerError?.code === "23505") {
    const { data: existing, error: existingError } = await db.from("flutterwave_transaction_ledger")
      .select("transaction_id,payment_table,payment_record_id,tx_ref,user_id,amount")
      .eq("transaction_id", verifiedId).maybeSingle();
    if (existingError || !existing ||
        existing.payment_table !== "membership_payments" ||
        String(existing.payment_record_id) !== String(payment.id) ||
        existing.tx_ref !== payment.tx_ref ||
        existing.user_id !== payment.user_id ||
        Math.round(Number(existing.amount) * 100) !== Math.round(Number(payment.amount) * 100)) {
      await db.from("membership_payments")
        .update({ provider_status: "review_required", provider_transaction_id: verifiedId, provider_checked_at: now })
        .eq("id", payment.id).eq("status", "pending");
      return { status: "review_required", reason: "Transaction already claimed by another payment." };
    }
  }

  const alreadyPaid = ["successful", "verified"].includes(String(payment.status).toLowerCase());
  if (!alreadyPaid) {
    const { data: prior, error: priorError } = payment.purpose === "activation"
      ? await db.from("membership_payments")
          .select("id").eq("user_id", payment.user_id).eq("purpose", "activation")
          .in("status", ["successful", "verified"]).neq("id", payment.id).limit(1).maybeSingle()
      : { data: null, error: null };
    if (priorError) throw new Error("Could not check for an earlier successful membership payment.");

    if (prior) {
      const { error: duplicateError } = await db.from("membership_payments")
        .update({
          status: "duplicate_success_review",
          flw_transaction_id: verifiedId,
          verified_at: now,
          provider_status: "successful",
          provider_transaction_id: verifiedId,
          provider_checked_at: now,
        }).eq("id", payment.id).eq("status", "pending").is("flw_transaction_id", null);
      if (duplicateError) throw new Error("Could not flag the second successful payment for review.");
      return { status: "duplicate_success_review" };
    }

    const { error: updateError } = await db.from("membership_payments")
      .update({
        status: "successful",
        flw_transaction_id: verifiedId,
        verified_at: now,
        provider_status: "successful",
        provider_transaction_id: verifiedId,
        provider_checked_at: now,
      }).eq("id", payment.id).eq("status", "pending").is("flw_transaction_id", null);
    if (updateError) throw new Error("Could not save the verified membership payment.");
  }

  if (payment.purpose === "activation") {
    const { data: activationProfile, error: activationProfileError } = await db.from("profiles")
      .select("role").eq("id", payment.user_id).maybeSingle();
    if (activationProfileError || !activationProfile) throw new Error("Could not confirm the account type for this verified activation payment.");
    if (activationProfile.role !== "tasker") throw new Error("Tasker activation payment is linked to a non-Tasker account; manual review is required.");
    const { error: profileError } = await db.from("profiles")
      .update({ is_activated: true }).eq("id", payment.user_id).eq("role", "tasker");
    if (profileError) throw new Error("Payment was verified, but the membership profile update failed.");
  } else {
    const { data: vipProfile, error: vipProfileError } = await db.from("profiles")
      .select("vip_expires_at").eq("id", payment.user_id).maybeSingle();
    if (vipProfileError || !vipProfile) throw new Error("Could not load VIP expiry before applying the membership.");
    if (!alreadyPaid) {
      const currentExpiry = vipProfile.vip_expires_at ? new Date(vipProfile.vip_expires_at).getTime() : 0;
      const baseTime = Math.max(Date.now(), Number.isFinite(currentExpiry) ? currentExpiry : 0);
      const nextExpiry = new Date(baseTime + 365 * 24 * 60 * 60 * 1000).toISOString();
      const { error: profileError } = await db.from("profiles")
        .update({ is_vip: true, vip_expires_at: nextExpiry }).eq("id", payment.user_id);
      if (profileError) throw new Error("Payment was verified, but the VIP expiry update failed.");
    } else if (!vipProfile.vip_expires_at) {
      const { error: profileError } = await db.from("profiles")
        .update({ is_vip: true, vip_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() })
        .eq("id", payment.user_id);
      if (profileError) throw new Error("Payment was verified, but the VIP expiry update failed.");
    } else {
      const { error: profileError } = await db.from("profiles").update({ is_vip: true }).eq("id", payment.user_id);
      if (profileError) throw new Error("Payment was verified, but the VIP profile update failed.");
    }
  }
  return { status: "successful" };
}

async function notifyPosterPaymentIssue(payment: any, title: string, message: string, eventKey: string) {
  const { data: admins, error: adminError } = await db.from("admin_users")
    .select("user_id").eq("active", true);
  if (adminError) throw new Error("Could not load administrators for payment review notification.");
  const { data: existing, error: existingError } = await db.from("admin_notifications")
    .select("user_id").eq("event_key", eventKey);
  if (existingError) throw new Error("Could not check existing payment review notifications.");
  const seen = new Set((existing || []).map((row: any) => String(row.user_id)));
  const rows = (admins || []).filter((admin: any) => !seen.has(String(admin.user_id))).map((admin: any) => ({
    user_id: admin.user_id,
    type: "poster_payment_review_required",
    title,
    message: String(message).slice(0, 1000),
    severity: "important",
    action_url: "/admin.html#tasks",
    event_key: eventKey,
  }));
  if (rows.length) {
    const { error } = await db.from("admin_notifications").insert(rows);
    if (error) throw new Error("Could not save the payment review notification.");
  }
}

async function handlePosterTaskTransaction(transactionId: string, webhookRef: string) {
  const { data: payment, error } = await db.from("poster_payments")
    .select("id,poster_id,task_id,amount,payment_method,tx_ref,payment_status,flw_transaction_id,status")
    .eq("tx_ref", webhookRef)
    .maybeSingle();

  if (error) throw new Error("Could not locate the Poster task payment.");
  if (!payment) return { ignored: true, reason: "No Poster task payment uses this reference." };
  if (String(payment.payment_method || "").toLowerCase() !== "flutterwave") {
    return { ignored: true, reason: "This reference is not a Flutterwave Poster payment." };
  }

  const tx = await verifyWithFlutterwave(transactionId);
  const verifiedId = String(tx.id || "");
  const verifiedRef = String(tx.tx_ref || "");
  const providerStatus = String(tx.status || "").toLowerCase();
  const now = new Date().toISOString();

  if (!verifiedId || verifiedId !== transactionId || verifiedRef !== String(payment.tx_ref)) {
    throw new Error("Flutterwave transaction identity did not match the Poster payment.");
  }

  if (providerStatus !== "successful") {
    if (["failed", "cancelled", "canceled", "expired", "declined"].includes(providerStatus)) {
      if (String(payment.payment_status || "").toLowerCase() !== "paid") {
        const { error: failedError } = await db.from("poster_payments")
          .update({
            status: "REJECTED",
            payment_status: "failed",
            rejection_reason: "Flutterwave confirmed that this payment did not succeed (" + providerStatus + ").",
          })
          .eq("id", payment.id)
          .eq("payment_status", "pending")
          .is("flw_transaction_id", null);
        if (failedError) throw new Error("Could not save the provider-confirmed failed Poster payment.");
      }
      return { status: "failed", payment_id: payment.id, task_id: payment.task_id };
    }
    return { status: "pending", payment_id: payment.id, task_id: payment.task_id };
  }

  const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(payment.amount) * 100);
  const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
  if (!amountMatches || !currencyMatches) {
    await notifyPosterPaymentIssue(
      payment,
      "Poster payment needs investigation",
      "Flutterwave reports a successful transaction for Poster payment #" + payment.id +
        " / task #" + payment.task_id + ", but the amount or currency does not match the payment record. Do not publish this task.",
      "poster-payment-mismatch:" + payment.id + ":" + verifiedId
    );
    return { status: "review_required", payment_id: payment.id, task_id: payment.task_id };
  }

  const { data: task, error: taskError } = await db.from("tasks")
    .select("id,created_by,total_funding_required")
    .eq("id", payment.task_id)
    .maybeSingle();
  if (taskError || !task || String(task.created_by) !== String(payment.poster_id)) {
    await notifyPosterPaymentIssue(
      payment,
      "Poster payment needs task verification",
      "Flutterwave reports a successful transaction for Poster payment #" + payment.id +
        ", but the linked task or Poster ownership could not be verified. Do not publish this task.",
      "poster-payment-task-check:" + payment.id + ":" + verifiedId
    );
    return { status: "review_required", payment_id: payment.id, task_id: payment.task_id };
  }

  if (!Number.isFinite(Number(task.total_funding_required)) ||
      Math.round(Number(task.total_funding_required) * 100) !== Math.round(Number(payment.amount) * 100)) {
    await notifyPosterPaymentIssue(
      payment,
      "Poster task funding mismatch",
      "Flutterwave reports a successful payment for task #" + payment.task_id +
        ", but the payment does not match the task's current funding requirement. Admin review is required.",
      "poster-payment-funding-check:" + payment.id + ":" + verifiedId
    );
    return { status: "review_required", payment_id: payment.id, task_id: payment.task_id };
  }

  if (payment.flw_transaction_id && String(payment.flw_transaction_id) !== verifiedId) {
    await notifyPosterPaymentIssue(
      payment,
      "Conflicting Flutterwave transaction",
      "Poster payment #" + payment.id + " is already linked to a different Flutterwave transaction. Do not publish task #" + payment.task_id + ".",
      "poster-payment-conflict:" + payment.id + ":" + verifiedId
    );
    return { status: "review_required", payment_id: payment.id, task_id: payment.task_id };
  }

  const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert({
    transaction_id: verifiedId,
    payment_table: "poster_payments",
    payment_record_id: String(payment.id),
    tx_ref: String(payment.tx_ref),
    user_id: payment.poster_id,
    amount: Number(payment.amount),
    currency: "NGN",
  });

  if (ledgerError && ledgerError.code !== "23505") {
    throw new Error("Could not securely record the verified Poster payment transaction.");
  }
  if (ledgerError?.code === "23505") {
    const { data: existingLedger, error: existingLedgerError } = await db.from("flutterwave_transaction_ledger")
      .select("transaction_id,payment_table,payment_record_id,tx_ref,user_id,amount,currency")
      .eq("transaction_id", verifiedId)
      .maybeSingle();
    if (existingLedgerError || !existingLedger ||
        existingLedger.payment_table !== "poster_payments" ||
        String(existingLedger.payment_record_id) !== String(payment.id) ||
        existingLedger.tx_ref !== payment.tx_ref ||
        String(existingLedger.user_id) !== String(payment.poster_id) ||
        Math.round(Number(existingLedger.amount) * 100) !== Math.round(Number(payment.amount) * 100) ||
        String(existingLedger.currency).toUpperCase() !== "NGN") {
      await notifyPosterPaymentIssue(
        payment,
        "Flutterwave transaction already claimed",
        "Flutterwave transaction " + verifiedId + " is already linked to another payment record. Poster payment #" + payment.id + " requires investigation.",
        "poster-payment-ledger-conflict:" + payment.id + ":" + verifiedId
      );
      return { status: "review_required", payment_id: payment.id, task_id: payment.task_id };
    }
  }

  const { data: finalized, error: finalizeError } = await db.rpc("finalize_verified_poster_payment", {
    p_payment_id: Number(payment.id),
    p_tx_ref: String(payment.tx_ref),
    p_transaction_id: verifiedId,
  });
  if (finalizeError || !finalized || finalized.success !== true) {
    console.error("Verified Poster payment could not be finalized:", finalizeError);
    throw new Error("Flutterwave verified the Poster payment, but NAIJA TASK could not finalize its payment and task records. Flutterwave should retry this webhook.");
  }

  return {
    status: "successful",
    payment_approved: true,
    payment_id: payment.id,
    task_id: payment.task_id,
    task_status: finalized.task_status,
    task_moderation_status: finalized.task_moderation_status,
    task_published: finalized.task_published === true,
  };
}


async function handlePosterWalletDepositTransaction(transactionId: string, webhookRef: string) {
  const { data: deposit, error } = await db.from("deposits")
    .select("id,user_id,amount,payment_method,reference,status,currency")
    .eq("reference", webhookRef).maybeSingle();
  if (error) throw new Error("Could not locate the Poster Wallet deposit.");
  if (!deposit) return { ignored: true, reason: "No Poster Wallet deposit uses this reference." };
  if (String(deposit.payment_method || "").toLowerCase() !== "flutterwave") return { ignored: true, reason: "This is not a Flutterwave Poster Wallet deposit." };

  const tx = await verifyWithFlutterwave(transactionId);
  const verifiedId = String(tx.id || ""), verifiedRef = String(tx.tx_ref || ""), providerStatus = String(tx.status || "").toLowerCase();
  if (verifiedId !== transactionId || verifiedRef !== String(deposit.reference)) throw new Error("Flutterwave transaction identity did not match the Poster Wallet deposit.");

  if (providerStatus !== "successful") {
    if (["failed","cancelled","canceled","expired","declined"].includes(providerStatus)) {
      await db.from("deposits").update({ status: "failed", provider_status: providerStatus, updated_at: new Date().toISOString() })
        .eq("id", deposit.id).eq("status", "pending");
      return { status: "failed", deposit_id: deposit.id };
    }
    await db.from("deposits").update({ provider_status: providerStatus || "pending", updated_at: new Date().toISOString() })
      .eq("id", deposit.id).eq("status", "pending");
    return { status: "pending", deposit_id: deposit.id };
  }

  const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(deposit.amount) * 100);
  const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN";
  if (!amountMatches || !currencyMatches) {
    await db.from("deposits").update({ provider_status: "review_required", updated_at: new Date().toISOString() }).eq("id", deposit.id);
    const { data: admins } = await db.from("admin_users").select("user_id").eq("active", true);
    const eventKey = "poster-wallet-deposit-mismatch:" + deposit.id + ":" + verifiedId;
    if (admins?.length) await db.from("admin_notifications").insert(admins.map((a: any) => ({
      user_id: a.user_id, type: "poster_wallet_deposit_review", title: "Poster deposit needs review",
      message: "Flutterwave reports a successful payment for deposit #" + deposit.id + ", but its amount or currency does not match. The Poster Wallet was not credited.",
      severity: "important", action_url: "/admin.html", event_key: eventKey
    })));
    return { status: "review_required", deposit_id: deposit.id };
  }

  const ledger = { transaction_id: verifiedId, payment_table: "deposits", payment_record_id: String(deposit.id),
    tx_ref: String(deposit.reference), user_id: deposit.user_id, amount: Number(deposit.amount), currency: "NGN" };
  const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert(ledger);
  if (ledgerError) {
    const { data: old } = await db.from("flutterwave_transaction_ledger").select("*").eq("transaction_id", verifiedId).maybeSingle();
    if (!old || old.payment_table !== "deposits" || String(old.payment_record_id) !== String(deposit.id) ||
      old.tx_ref !== deposit.reference || old.user_id !== deposit.user_id ||
      Math.round(Number(old.amount) * 100) !== Math.round(Number(deposit.amount) * 100) || old.currency !== "NGN") {
      throw new Error("Flutterwave transaction is already linked to a different payment.");
    }
  }
  const { data: credited, error: creditError } = await db.rpc("credit_verified_poster_deposit", {
    p_deposit_id: Number(deposit.id), p_tx_ref: String(deposit.reference), p_transaction_id: verifiedId
  });
  if (creditError || !credited?.success) throw new Error("Verified Poster Wallet deposit could not be credited; webhook retry is required.");
  return { status: "successful", deposit_id: deposit.id, wallet_credited: true, balance: credited.balance };
}


async function handleNaijaOneBillDirectPaymentTransaction(transactionId: string, webhookRef: string) {
  const { data: payment, error } = await db.from("naijaone_bill_direct_payments")
    .select("id,order_id,user_id,amount,currency,tx_ref,status,provider_transaction_id")
    .eq("tx_ref", webhookRef).maybeSingle();
  if (error) throw new Error("Could not locate the NaijaOne direct bill payment.");
  if (!payment) return { ignored: true, reason: "No NaijaOne direct bill payment uses this reference." };
  const tx = await verifyWithFlutterwave(transactionId);
  const verifiedId = String(tx.id || ""), verifiedRef = String(tx.tx_ref || ""), providerStatus = String(tx.status || "").toLowerCase();
  if (verifiedId !== transactionId || verifiedRef !== webhookRef) throw new Error("Flutterwave transaction identity did not match the direct bill payment.");
  if (providerStatus !== "successful") {
    if (["failed","cancelled","canceled","expired","declined"].includes(providerStatus)) {
      await db.from("naijaone_bill_direct_payments").update({status:"failed",provider_status:providerStatus,updated_at:new Date().toISOString()}).eq("id",payment.id).eq("status","pending");
      return { status:"failed", bill_order_id:payment.order_id };
    }
    await db.from("naijaone_bill_direct_payments").update({provider_status:providerStatus||"pending",updated_at:new Date().toISOString()}).eq("id",payment.id).eq("status","pending");
    return { status:"pending", bill_order_id:payment.order_id };
  }
  const amountMatches = Math.round(Number(tx.amount)*100) === Math.round(Number(payment.amount)*100);
  const currencyMatches = String(tx.currency||"").toUpperCase()==="NGN" && payment.currency==="NGN";
  if (!amountMatches || !currencyMatches) {
    await db.from("naijaone_bill_direct_payments").update({status:"review_required",provider_status:"amount_currency_mismatch",provider_transaction_id:verifiedId,updated_at:new Date().toISOString()}).eq("id",payment.id);
    const {data:admins}=await db.from("admin_users").select("user_id").eq("active",true);
    if(admins?.length) await db.from("admin_notifications").insert(admins.map((a:any)=>({user_id:a.user_id,type:"naijaone_bill_payment_review",title:"NaijaOne direct bill payment needs review",message:"Flutterwave reported a payment that does not match the bill order total. Supplier fulfillment was not started.",severity:"important",action_url:"/admin.html",event_key:"naijaone-bill-direct-mismatch:"+payment.id+":"+verifiedId})));
    return {status:"review_required",bill_order_id:payment.order_id};
  }
  const ledger={transaction_id:verifiedId,payment_table:"naijaone_bill_direct_payments",payment_record_id:String(payment.id),tx_ref:webhookRef,user_id:payment.user_id,amount:Number(payment.amount),currency:"NGN"};
  const {error:ledgerError}=await db.from("flutterwave_transaction_ledger").insert(ledger);
  if(ledgerError){
    const {data:old}=await db.from("flutterwave_transaction_ledger").select("*").eq("transaction_id",verifiedId).maybeSingle();
    if(!old||old.payment_table!==ledger.payment_table||String(old.payment_record_id)!==String(payment.id)||old.tx_ref!==webhookRef||old.user_id!==payment.user_id||Math.round(Number(old.amount)*100)!==Math.round(Number(payment.amount)*100)||old.currency!=="NGN") throw new Error("Flutterwave transaction is already linked to another payment.");
  }
  const {error:updateError}=await db.from("naijaone_bill_direct_payments").update({status:"successful",provider_status:"flutterwave_verified",provider_transaction_id:verifiedId,updated_at:new Date().toISOString()}).eq("id",payment.id);
  if(updateError) throw new Error("Verified direct bill payment could not be recorded.");
  const {data:order,error:orderError}=await db.from("naijaone_bill_orders").select("id,user_id,customer_phone,provider_amount,delivery_data").eq("id",payment.order_id).single();
  if(orderError||!order) throw new Error("The verified bill order could not be loaded.");
  const response=await fetch(SUPABASE_URL+"/functions/v1/naijaone-bill-payments",{
    method:"POST",headers:{"Authorization":"Bearer "+SERVICE_KEY,"apikey":SERVICE_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({action:"purchase",payment_method:"flutterwave",flutterwave_tx_ref:webhookRef,order_id:order.id,user_id:order.user_id,product_id:String(order.delivery_data?.product_id||""),phone:String(order.customer_phone||""),amount:Number(order.provider_amount||0),quantity:Number(order.delivery_data?.quantity||1)})
  });
  let result:any=null;try{result=await response.json();}catch{}
  if(!response.ok&&response.status!==202) throw new Error(result?.message||"Direct bill fulfillment did not complete; webhook retry is required.");
  return {status:result?.status||"processing",bill_order_id:order.id,provider_message:result?.message||null};
}

async function handleNaijaOneWalletDepositTransaction(transactionId: string, webhookRef: string) {
  const { data: deposit, error } = await db.from("naijaone_wallet_deposits")
    .select("id,user_id,amount,currency,tx_ref,status")
    .eq("tx_ref", webhookRef).maybeSingle();
  if (error) throw new Error("Could not locate the NaijaOne wallet funding record.");
  if (!deposit) return { ignored: true, reason: "No NaijaOne wallet funding uses this reference." };
  if (String(deposit.status).toLowerCase() === "successful") {
    const { data: wallet } = await db.from("naijaone_wallets").select("balance").eq("user_id", deposit.user_id).maybeSingle();
    return { status: "successful", already_credited: true, balance: Number(wallet?.balance || 0) };
  }

  const tx = await verifyWithFlutterwave(transactionId);
  const verifiedId = String(tx.id || ""), verifiedRef = String(tx.tx_ref || ""), providerStatus = String(tx.status || "").toLowerCase();
  if (verifiedId !== transactionId || verifiedRef !== webhookRef) {
    throw new Error("Flutterwave transaction identity did not match the NaijaOne wallet funding record.");
  }

  if (providerStatus !== "successful") {
    if (["failed","cancelled","canceled","expired","declined"].includes(providerStatus)) {
      await db.from("naijaone_wallet_deposits").update({
        status: "failed", provider_status: providerStatus, provider_transaction_id: verifiedId, updated_at: new Date().toISOString()
      }).eq("id", deposit.id).eq("status", "pending");
      return { status: "failed", deposit_id: deposit.id };
    }
    await db.from("naijaone_wallet_deposits").update({
      provider_status: providerStatus || "pending", updated_at: new Date().toISOString()
    }).eq("id", deposit.id).eq("status", "pending");
    return { status: "pending", deposit_id: deposit.id };
  }

  const amountMatches = Math.round(Number(tx.amount) * 100) === Math.round(Number(deposit.amount) * 100);
  const currencyMatches = String(tx.currency || "").toUpperCase() === "NGN" && deposit.currency === "NGN";
  if (!amountMatches || !currencyMatches) {
    await db.from("naijaone_wallet_deposits").update({
      status: "review_required", provider_status: "review_required", provider_transaction_id: verifiedId, updated_at: new Date().toISOString()
    }).eq("id", deposit.id);
    const { data: admins } = await db.from("admin_users").select("user_id").eq("active", true);
    const eventKey = "naijaone-wallet-deposit-mismatch:" + deposit.id + ":" + verifiedId;
    if (admins?.length) await db.from("admin_notifications").insert(admins.map((a: any) => ({
      user_id: a.user_id, type: "naijaone_wallet_deposit_review", title: "NaijaOne wallet funding needs review",
      message: "Flutterwave reports a successful payment for NaijaOne wallet funding, but the amount or currency does not match. The wallet was not credited.",
      severity: "important", action_url: "/admin.html", event_key: eventKey
    })));
    return { status: "review_required", deposit_id: deposit.id };
  }

  const ledger = {
    transaction_id: verifiedId, payment_table: "naijaone_wallet_deposits", payment_record_id: String(deposit.id),
    tx_ref: webhookRef, user_id: deposit.user_id, amount: Number(deposit.amount), currency: "NGN"
  };
  const { error: ledgerError } = await db.from("flutterwave_transaction_ledger").insert(ledger);
  if (ledgerError) {
    const { data: old } = await db.from("flutterwave_transaction_ledger").select("*").eq("transaction_id", verifiedId).maybeSingle();
    if (!old || old.payment_table !== ledger.payment_table || String(old.payment_record_id) !== String(deposit.id) ||
      old.tx_ref !== webhookRef || old.user_id !== deposit.user_id ||
      Math.round(Number(old.amount) * 100) !== Math.round(Number(deposit.amount) * 100) || old.currency !== "NGN") {
      throw new Error("Flutterwave transaction is already linked to another payment record.");
    }
  }

  const { data: credited, error: creditError } = await db.rpc("credit_naijaone_wallet_deposit", {
    p_deposit_id: deposit.id, p_tx_ref: webhookRef, p_transaction_id: verifiedId
  });
  if (creditError || !credited?.success) throw new Error("Verified NaijaOne wallet funding could not be credited; webhook retry is required.");
  return { status: "successful", deposit_id: deposit.id, wallet_credited: true, balance: credited.balance };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ success: false, error: "Use POST." }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY || !FLW_SECRET_KEY) {
    return json({ success: false, error: "Payment webhook server configuration is incomplete." }, 503);
  }
  if (!WEBHOOK_SECRET) {
    return json({ success: false, error: "Flutterwave webhook secret hash is not configured." }, 503);
  }
  const signature = req.headers.get("verif-hash") || "";
  if (!signature || !safeEqual(signature, WEBHOOK_SECRET)) {
    return json({ success: false, error: "Invalid webhook signature." }, 401);
  }

  let payload: any;
  try { payload = await req.json(); } catch { return json({ success: false, error: "Invalid JSON." }, 400); }
  const event = String(payload?.event || "");
  const transactionId = String(payload?.data?.id || "");
  const webhookRef = String(payload?.data?.tx_ref || "");

  if (event !== "charge.completed" || !transactionId || !webhookRef) {
    return json({ success: true, ignored: true });
  }

  try {
    const naijaOneBillResult = await handleNaijaOneBillDirectPaymentTransaction(transactionId, webhookRef);
    if (!naijaOneBillResult.ignored) return json({ success: true, ...naijaOneBillResult });
    const naijaOneDepositResult = await handleNaijaOneWalletDepositTransaction(transactionId, webhookRef);
    if (!naijaOneDepositResult.ignored) {
      return json({ success: true, ...naijaOneDepositResult });
    }
    const depositResult = await handlePosterWalletDepositTransaction(transactionId, webhookRef);
    if (!depositResult.ignored) {
      return json({ success: true, ...depositResult });
    }
    const posterResult = await handlePosterTaskTransaction(transactionId, webhookRef);
    if (!posterResult.ignored) {
      return json({ success: true, ...posterResult });
    }
    const result = await handleMembershipTransaction(transactionId, webhookRef);
    return json({ success: true, ...result });
  } catch (error) {
    console.error("flutterwave-webhook:", error);
    return json({ success: false, error: "Webhook processing failed; Flutterwave should retry." }, 500);
  }
});
