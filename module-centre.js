(() => {
"use strict";
const url = "https://jwakveeiynpakunwjzkj.supabase.co";
const anon = "sb_publishable_iT-y7ZOr_7g_SOx6ZPzR2A_ZjjnLZ6D";
const moduleName = document.body.dataset.module || "more";
let notificationRealtimeChannel=null;
const titles = {
support:"Support Centre",notifications:"Notifications","notification-settings":"Notification Settings","applied-jobs":"My Task Activity",approved:"Approved Tasks",retry:"Needs Attention",cancelled:"Cancelled Tasks","airtime-data":"Airtime & Data",more:"More Services",promote:"Promote Your Business",announcements:"Platform Announcements",community:"Community","ai-assistant":"Help Assistant","ai-care":"Member Care Inbox",arena:"Games Arena",security:"Account Security",appeals:"Appeals Centre"
};
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = v => "₦" + Number(v || 0).toLocaleString("en-NG");
const date = v => v ? new Date(v).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"}) : "—";
const pill = s => /approved|complete|paid|success|answered|resolved|active|reopened/i.test(s||"") ? "good" : /reject|cancel|fail|upheld/i.test(s||"") ? "bad" : "wait";
const css = `:root{--g:#087f36;--d:#064d25;--bg:#f2f7f3;--ink:#173326;--muted:#708176;--line:#e0eae3}*{box-sizing:border-box}body{margin:0;background:linear-gradient(180deg,#eaf4ed,#f7f9f7 360px);color:var(--ink);font:15px/1.5 system-ui,Arial,sans-serif}.top{background:linear-gradient(110deg,#063f22,#087f36);color:white;padding:15px max(16px,calc((100vw - 900px)/2));display:flex;justify-content:space-between;align-items:center;position:sticky;top:0}.top b{font-weight:900}.back{color:white;text-decoration:none;background:#ffffff20;padding:9px 13px;border-radius:10px;font-size:12px;font-weight:800}main{max-width:980px;margin:auto;padding:22px 16px}.hero{padding:27px;border-radius:22px;background:linear-gradient(120deg,#063d25,#087f36 70%,#00a86b);color:white;margin-bottom:19px;box-shadow:0 12px 28px #064d2518}.hero small{font-size:10px;letter-spacing:1.5px;font-weight:900;color:#d9f5b9}.hero h1{margin:8px 0;font-size:clamp(26px,5vw,36px);font-weight:900;letter-spacing:-.8px}.hero p{margin:0;color:#e1f2e6;font-size:13px}.panel{background:white;border:1px solid var(--line);border-radius:20px;padding:21px;margin:16px 0;box-shadow:0 8px 24px #12351b0a}.panel h2{font-size:17px;margin:0 0 12px}.muted,small{color:var(--muted)}.muted{font-size:13px}.item{border:1px solid var(--line);border-radius:13px;padding:12px;margin:9px 0;display:flex;justify-content:space-between;gap:10px}.item strong{display:block;font-size:13px}.item small{display:block;font-size:11px;margin-top:5px}.pill{padding:5px 9px;border-radius:20px;font-size:10px;font-weight:900;background:#fff4dc;color:#805900;white-space:nowrap}.pill.good{background:#e5f7e9;color:#087f36}.pill.bad{background:#ffeded;color:#a12828}.empty{text-align:center;padding:24px 10px;color:var(--muted);font-size:13px}.note{padding:12px;border-radius:11px;background:#eef7f0;color:#365b40;font-size:12px;margin:10px 0}.error{background:#fff0f0;color:#9d2828}label{display:block;font-size:12px;font-weight:800;margin:12px 0 6px}input,textarea{width:100%;border:1px solid #d8e4db;border-radius:11px;padding:13px;font:inherit;font-size:14px}textarea{min-height:100px}.btn{display:inline-block;border:0;border-radius:11px;background:var(--g);color:white;padding:12px 16px;font-weight:850;font-size:13px;margin-top:12px;cursor:pointer}.btn.alt{background:#eaf5ec;color:var(--d)}.links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.link{padding:13px;border:1px solid var(--line);border-radius:13px;background:white;font-size:12px;font-weight:850;text-decoration:none;color:var(--ink)}@media(max-width:430px){main{padding:15px 12px}.links{grid-template-columns:1fr}}
\n/* Show every bundle category together on mobile; keep ALL and NIGHT easy to find. */\n.vt-category-row{display:flex!important;flex-wrap:wrap!important;overflow:visible!important;align-items:center;gap:8px!important;min-height:46px}\n.vt-category{flex:none;white-space:nowrap}\n.vt-category[data-category="all"]{position:static;z-index:3;background:#087f36!important;color:#fff!important;border:2px solid #075f2b!important;font-weight:950!important;min-width:68px;text-align:center}\n.vt-category[data-category="night"]{background:#fff4dc!important;color:#805400!important;border:1px solid #e8c66f!important;font-weight:950!important}\n.vt-category[data-category="night"].active{background:#087f36!important;color:#fff!important;border-color:#087f36!important}\n/* Live bundle category tabs and selectable plan cards */
.vt-category-row{display:flex;gap:7px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:thin}
.vt-category{flex:none;border:1px solid #dce8df;background:#fff;color:#355642;border-radius:20px;padding:9px 13px;font-size:11px;font-weight:850;cursor:pointer}
.vt-category.active{background:#087f36;border-color:#087f36;color:#fff}
.vt-plan-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:5px 0 14px}
.vt-plan-card{display:flex;min-width:0;min-height:94px;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:9px;text-align:left;width:100%;border:1px solid #e0eae3;background:#fff;border-radius:13px;padding:12px;cursor:pointer}
.vt-plan-card.selected{border:2px solid #087f36;background:#f0faf2;box-shadow:0 4px 12px #087f3612}
.vt-saved-numbers{margin:7px 0 4px}\n#vtRecipientMode{margin-bottom:4px}\n#vtChooseContact{white-space:nowrap;flex:none}.vt-saved-numbers>small{font-size:10px;color:#708176}.vt-saved-list{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}.vt-saved-number{border:1px solid #d8e8dc;background:#f4faf5;color:#075c35;border-radius:20px;padding:7px 11px;font-size:11px;font-weight:850;cursor:pointer}
.vt-plan-card strong{display:block;font-size:12px;line-height:1.35;color:#173326;overflow-wrap:anywhere}
.vt-plan-card small{display:block;font-size:10px;color:#728276;margin-top:4px}
.vt-plan-card b{display:block;flex:none;color:#087f36;font-size:15px}
.vt-category-row{gap:8px;padding:4px 1px 12px;scrollbar-width:none}
.vt-category-row::-webkit-scrollbar{display:none}
.vt-category{padding:9px 14px;white-space:nowrap}
@media(max-width:360px){.vt-plan-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.vt-plan-card{padding:9px;min-height:82px}}
/* OPay-inspired NaijaOne data and airtime presentation */
.vt-data-plans-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:15px 0 8px}.vt-data-plans-head h3,.vt-airtime-topup h3{margin:0;font-size:18px;font-weight:900;color:#253b2d}
.vt-view-toggle{display:flex;gap:6px}.vt-view-btn{border:0;background:#eef3ef;color:#829087;border-radius:8px;width:34px;height:32px;font-size:20px;font-weight:900;cursor:pointer}.vt-view-btn.active{background:#dff7e9;color:#079b69}
.vt-plan-list-detailed{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}
.vt-plan-list-detailed .vt-plan-card{min-height:170px;padding:13px;background:linear-gradient(#f7f8f8 0 66%,#dcfaef 66%);border:0;border-radius:14px}
.vt-plan-list-detailed .vt-plan-card strong{font-size:19px}.vt-plan-list-detailed .vt-plan-meta{display:flex;width:100%;justify-content:space-between;gap:8px;border-top:1px solid #bdebd9;padding-top:9px}.vt-plan-list-detailed .vt-plan-meta b{font-size:13px;color:#173326}
.vt-airtime-topup{background:#fff;border-radius:16px;padding:15px 0;margin:14px 0}.vt-airtime-amount-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:12px}
.vt-airtime-pick{display:flex;flex-direction:column;gap:9px;align-items:flex-start;text-align:left;border:1px solid #edf0ed;background:#f7f8f7;border-radius:13px;padding:16px 12px;cursor:pointer;color:#202820}
.vt-airtime-pick strong{font-size:18px}.vt-airtime-pick small{font-size:11px;color:#079b69;font-weight:800}
@media(max-width:380px){.vt-plan-list-detailed .vt-plan-card{padding:9px;min-height:158px}.vt-plan-list-detailed .vt-plan-card strong{font-size:16px}}
\n/* Airtime & Data visual refresh */
.network-mark.network-logo-circle{width:44px;height:44px;border-radius:50%;background:#fff!important;border:1px solid #e7eee9;box-shadow:0 2px 8px #143b2410;overflow:hidden}.network-logo-circle img{width:100%;height:100%;object-fit:contain;padding:5px}.network-logo-circle[data-fallback]:after{content:attr(data-fallback);display:grid;place-items:center;width:100%;height:100%;font-size:8px;font-weight:950;line-height:1.1;text-align:center;color:#164b35}.network-initial-mark{display:grid;place-items:center;color:#164b35;font-size:11px;font-weight:950}.vt-detected-network .network-logo-circle{width:32px;height:32px;min-width:32px;border-radius:50%}.vt-detected-network .network-logo-circle img{padding:3px}
/* Data value highlights: recommendations are calculated only from the live VTpass catalogue. */
.vt-recommend-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0 12px}
.vt-recommend{min-width:0;display:flex;flex-direction:column;gap:5px;text-align:left;border:1px solid #dcebdd;border-radius:12px;background:#f7fbf7;padding:10px;cursor:pointer}
.vt-recommend small{font-size:9px;color:#627b68;font-weight:800}.vt-recommend strong{font-size:11px;line-height:1.3;overflow-wrap:anywhere}.vt-recommend b{font-size:13px;color:#087f36}
.vt-xtratime-note{border:1px solid #f0dfb3;background:#fff9e9;color:#70541c;border-radius:12px;padding:12px;margin-top:12px;font-size:11px;line-height:1.5}
@media(max-width:390px){.vt-recommend-grid{gap:5px}.vt-recommend{padding:8px 6px}.vt-recommend strong{font-size:10px}}
.vt-intro{display:flex;align-items:center;gap:13px;padding:15px;border-radius:16px;background:linear-gradient(120deg,#063f22,#087f36 68%,#159b49);color:#fff;margin-bottom:16px;overflow:hidden;position:relative}
.vt-intro:after{content:"";position:absolute;width:150px;height:150px;border:1px solid #ffffff24;border-radius:50%;right:-45px;top:-75px;box-shadow:0 0 0 18px #ffffff0b,0 0 0 38px #ffffff08}
.vt-phone{width:48px;height:48px;border-radius:15px;display:grid;place-items:center;background:#ffffff1b;font-size:25px;box-shadow:inset 0 0 0 1px #ffffff30;animation:vtFloat 3.4s ease-in-out infinite}
.vt-intro strong{display:block;font-size:15px}.vt-intro small{color:#d9f5df;font-size:11px}
.vt-kicker{font-size:10px;letter-spacing:1.4px;color:#668274;font-weight:900;margin:15px 0 9px}
.network-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:8px 0 14px}
.network-card{min-width:0;border:1px solid #e0eae3;background:#fff;border-radius:14px;padding:10px 5px 9px;text-align:center;cursor:pointer;transition:transform .2s,border-color .2s,box-shadow .2s;position:relative;overflow:hidden}
.network-card:active{transform:scale(.96)}.network-card.selected{border:2px solid #087f36;background:linear-gradient(180deg,#f0faef,#fff);box-shadow:0 7px 18px #087f361c}
.network-card.selected:after{content:"✓";position:absolute;right:5px;top:4px;font-size:10px;font-weight:900;color:#087f36}
.network-mark{height:42px;width:42px;margin:0 auto 7px;border-radius:13px;display:grid;place-items:center;font-size:13px;font-weight:1000;letter-spacing:-.8px;box-shadow:inset 0 0 0 1px #0000000a;text-transform:lowercase}
.network-mark img{width:100%;height:100%;object-fit:contain;padding:4px;background:#fff}
.network-mark.network-logo-circle{border-radius:50%;background:#fff!important;border:1px solid #e7eee9;overflow:hidden}
.network-mark.network-logo-circle img{padding:4px}.network-mark.network-logo-circle[data-fallback]:after{content:attr(data-fallback);display:grid;place-items:center;width:100%;height:100%;font-size:8px;font-weight:950;line-height:1.1;text-align:center;color:#164b35}
.network-initial-mark{display:none!important}
.network-card b{font-size:11px;display:block}.network-card small{font-size:9px;color:#75877b}
.vt-detected-network{display:flex;align-items:center;gap:9px;min-height:0;margin:6px 0 8px;color:#145b34;font-size:12px;font-weight:800}
.vt-detected-network:empty{display:none}
.vt-detected-network .network-mark{width:30px;height:30px;min-width:30px;margin:0;border-radius:9px;font-size:11px}
.vt-detected-network small{display:block;color:#718276;font-size:10px;font-weight:500}
.vt-select{appearance:none;background:#fbfdfb url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23087f36' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 13px center;padding-right:36px}
.vt-plan-preview{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px;border-radius:13px;background:linear-gradient(120deg,#eff8ef,#f8fbf8);border:1px solid #dcebdd;margin:10px 0;animation:vtIn .3s ease both}
.vt-plan-preview strong{font-size:14px}.vt-plan-preview span{font-size:17px;font-weight:950;color:#087f36}
.vt-buy{width:100%;padding:15px;border-radius:13px;font-size:14px;box-shadow:0 7px 16px #087f3626;transition:transform .2s,box-shadow .2s}
.vt-buy:not(:disabled):active{transform:translateY(1px) scale(.99)}.vt-buy:disabled{opacity:.65;box-shadow:none}
.vt-pulse{display:inline-block;width:7px;height:7px;border-radius:50%;background:#b7ef43;margin-right:7px;box-shadow:0 0 0 0 #b7ef4380;animation:vtPulse 1.8s infinite}
.vt-status{font-size:11px;color:#6c8172;margin:9px 0}
#vtCatalog label{margin-top:14px}#vtCatalog input:focus,#vtCatalog select:focus{outline:0;border-color:#087f36;box-shadow:0 0 0 3px #087f3615}
#vtCatalog .panel{box-shadow:none}
@keyframes vtFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes vtPulse{70%{box-shadow:0 0 0 7px #b7ef4300}100%{box-shadow:0 0 0 0 #b7ef4300}}
@keyframes vtIn{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:390px){.network-grid{gap:6px}.network-card{padding:9px 2px}.network-mark{width:38px;height:38px}}
@media(prefers-reduced-motion:reduce){.vt-phone,.vt-pulse,.vt-plan-preview{animation:none!important}.network-card{transition:none}}`;
const style=document.createElement("style");style.textContent=css+"\\n/* Saved recipient book: searchable by browsing, scrollable and supports 100+ saved lines. */\\n.vt-saved-numbers{margin:12px 0!important;padding:11px!important;border:1px solid #e9efeb!important;border-radius:13px!important;background:#fbfcfb!important}\\n.vt-saved-head{display:flex;justify-content:space-between;align-items:center;gap:8px}.vt-saved-head b{font-size:10px;color:#079b70}.vt-saved-list{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;gap:8px!important;max-height:104px;overflow-y:auto!important;padding:8px 1px 3px!important;scrollbar-width:thin}\\n.vt-saved-number{display:flex!important;flex:0 0 auto!important;flex-direction:column;align-items:center;gap:3px!important;min-width:84px!important;padding:8px!important;border:1px solid #e7eee9!important;border-radius:11px!important;background:#fff!important;color:#26342c!important}.vt-saved-number img{width:24px;height:24px;object-fit:contain}.vt-saved-number span{font-size:11px;font-weight:850}.vt-saved-number small{font-size:9px;color:#7b8980}\\n"+"\n/* OPay-inspired, understated mobile-data catalogue. Keep provider taxonomy out of customer view. */\n.vt-category-row{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;gap:22px!important;padding:3px 2px 12px!important;border-bottom:1px solid #edf1ee;scrollbar-width:none}\n.vt-category{border:0!important;border-radius:0!important;background:transparent!important;color:#7b8580!important;padding:9px 2px!important;font-size:13px!important;font-weight:650!important;position:relative}\n.vt-category.active{color:#079b70!important;background:transparent!important;font-weight:900!important}\n.vt-category.active:after{content:\"\";position:absolute;left:15%;right:15%;bottom:1px;height:3px;border-radius:4px;background:#08a879}\n.vt-category[data-category=\"all\"]{min-width:0!important;border:0!important}\n.vt-category[data-category=\"night\"]{background:transparent!important;color:#7b8580!important;border:0!important}\n.vt-category[data-category=\"night\"].active{color:#079b70!important;background:transparent!important}\n.vt-plan-list{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important;margin-top:12px!important}\n.vt-plan-card{min-height:174px!important;padding:14px!important;border:1px solid #edf0ee!important;border-radius:15px!important;background:#f8f9f8!important;justify-content:space-between!important;gap:12px!important}\n.vt-plan-card.selected{border:2px solid #09a879!important;background:#f2fcf8!important;box-shadow:none!important}\n.vt-plan-copy strong{font-size:20px!important;line-height:1.25!important;color:#242a27!important;font-weight:900!important}\n.vt-plan-copy small{font-size:11px!important;color:#747f79!important;margin-top:8px!important}\n.vt-plan-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;padding:10px 0 0;border-top:1px solid #e8eeea}\n.vt-plan-meta>span{display:flex;flex-direction:column;gap:3px;min-width:0}\n.vt-plan-meta small{font-size:10px!important;color:#849089!important;margin:0!important}\n.vt-plan-meta b{font-size:14px!important;color:#202923!important;white-space:normal!important;overflow-wrap:anywhere}\n@media(max-width:360px){.vt-category-row{gap:17px!important}.vt-plan-list{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}.vt-plan-card{min-height:158px!important;padding:10px!important}.vt-plan-copy strong{font-size:17px!important}.vt-plan-meta b{font-size:12px!important}}\n"+"\n/* Airtime & data trending cards */\n.vt-hotnow{background:linear-gradient(135deg,#fff,#f3faf5);border-color:#d7e9dc}\n.vt-hothead strong{color:#075c3b}\n.vt-hotpick{transition:transform .15s ease,border-color .15s ease}\n.vt-hotpick:active{transform:scale(.98)}\n.vt-hotpick b{font-size:13px}\n.vt-airtime-pick b{font-size:12px}\n"+"\n/* NaijaOne Hot Now + main funded balance */\n.vt-wallet-strip{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 15px;margin:0 0 14px;border-radius:14px;background:linear-gradient(110deg,#063f2b,#087f55);color:#fff}\n.vt-wallet-strip small{display:block;color:#d5eee2;font-size:10px;font-weight:750;letter-spacing:.3px}\n.vt-wallet-strip strong{display:block;font-size:20px;line-height:1.25;margin-top:3px}\n.vt-wallet-strip a{flex:none;text-decoration:none;border:1px solid #ffffff55;border-radius:10px;padding:9px 11px;color:#fff;font-size:11px;font-weight:850}\n.vt-hotnow{margin:0 0 15px;padding:14px;border:1px solid #e0eae3;border-radius:14px;background:#fff}\n.vt-hothead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}\n.vt-hothead strong{font-size:14px}.vt-hothead small{font-size:10px;color:#74877a}\n.vt-hotgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}\n.vt-hotpick{min-width:0;text-align:left;padding:11px 9px;border:1px solid #dcebdd;border-radius:12px;background:#f7fbf7;cursor:pointer}\n.vt-hotpick small{display:block;color:#62806a;font-size:9px;font-weight:850;margin-bottom:5px}\n.vt-hotpick strong{display:block;font-size:11px;line-height:1.3;overflow-wrap:anywhere}\n.vt-hotpick b{display:block;color:#087f36;font-size:14px;margin-top:6px}\n.vt-coming-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:10px}\n.vt-coming{padding:9px 7px;border-radius:10px;background:#f5f7f5;border:1px dashed #d5dfd7;text-align:center}\n.vt-coming b{display:block;font-size:10px}.vt-coming small{font-size:9px;color:#7b887e}\n@media(max-width:390px){.vt-hotgrid{gap:5px}.vt-hotpick{padding:9px 6px}.vt-coming-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}}\n"+`.top{min-height:68px!important;z-index:60!important;padding:12px max(16px,calc((100vw - 1080px)/2))!important;gap:14px!important;background:linear-gradient(110deg,#063d25,#087f36)!important;box-shadow:0 3px 14px rgba(5,48,27,.13)!important}.top b{font-size:16px!important;font-weight:900!important;letter-spacing:.7px!important}.back{display:inline-flex!important;align-items:center!important;min-height:38px!important;padding:8px 12px!important;border:1px solid #ffffff35!important;border-radius:9px!important;background:#ffffff12!important;font-size:12px!important;font-weight:800!important}.hero{border-radius:14px!important;padding:22px!important;box-shadow:none!important;background:linear-gradient(115deg,#063d25,#087f36)!important}.hero h1{font-size:clamp(24px,4vw,30px)!important;font-weight:900!important;letter-spacing:-.5px!important}.panel{border-radius:12px!important;box-shadow:0 3px 12px rgba(8,54,29,.035)!important}.item{border-radius:10px!important;padding:14px!important}.link{border-radius:10px!important;font-weight:800!important}@media(max-width:420px){.top{min-height:62px!important;padding:10px 12px!important}.top b{font-size:14px!important}.back{padding:7px 9px!important;font-size:11px!important}.hero{padding:17px!important}}
`;document.head.appendChild(style);
const naijaOneModernStyle=document.createElement("style");naijaOneModernStyle.textContent="\n\n/* Separate Airtime and Data pages: remove combined service and recipient toggles. */\n.vt-mode-switch,.vt-recipient-switch,#vtPlanSearch{display:none!important}\n.vt-plan-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}\n.vt-plan-card{min-width:0!important;padding:11px 8px!important}\n.vt-plan-card strong{font-weight:950!important;font-size:12px!important}\n.vt-plan-card b{font-weight:950!important;font-size:15px!important}\n@media(max-width:390px){.vt-plan-list{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}.vt-plan-card{padding:8px 5px!important;min-height:82px!important}.vt-plan-card strong{font-size:10px!important}.vt-plan-card b{font-size:12px!important}.vt-plan-card small{font-size:9px!important}}\n/* NaijaOne 2027 purchase-screen design system */\nbody:has(.vt-intro){background:radial-gradient(ellipse at 50% -12%,#e4f5ea 0,transparent 43%),#f4f8f5}\nbody:has(.vt-intro) main{max-width:760px;padding-top:20px}\nbody:has(.vt-intro) .top{background:rgba(5,66,43,.97)!important;backdrop-filter:blur(14px);box-shadow:0 5px 18px #063d251c!important}\nbody:has(.vt-intro) .hero{border-radius:19px!important;padding:22px!important;background:linear-gradient(118deg,#063b2a,#087d52 68%,#0ba36b)!important;box-shadow:0 12px 26px #064b3820!important}\nbody:has(.vt-intro) .hero h1{font-size:clamp(24px,5vw,30px)!important;letter-spacing:-.7px!important}\nbody:has(.vt-intro) .panel{border:1px solid #e3ece6!important;border-radius:19px!important;padding:17px!important;background:#fff!important;box-shadow:0 7px 22px #123c2509!important}\n.vt-intro{min-height:84px;padding:16px 17px!important;border-radius:16px!important;background:linear-gradient(115deg,#063d2b,#087d53 72%,#0aa36b)!important;box-shadow:0 8px 20px #064b381c}\n.vt-phone{width:49px!important;height:49px!important;border-radius:15px!important;background:#ffffff20!important}\n.vt-intro strong{font-size:16px!important;letter-spacing:-.25px}\n.vt-intro small{font-size:10px!important}\n.vt-wallet-strip{padding:15px 16px!important;border-radius:15px!important;background:linear-gradient(112deg,#063d2b,#087f55 78%,#0b9868)!important;box-shadow:0 7px 18px #064b381c}\n.vt-wallet-strip strong{font-size:23px!important;letter-spacing:-.5px}\n.vt-wallet-strip a{background:#ffffff18;border-color:#ffffff55!important;border-radius:10px!important}\n.vt-hotnow{border:1px solid #e2ece5!important;border-radius:16px!important;background:#fff!important;box-shadow:0 5px 16px #123c2508}\n.vt-hothead strong{font-size:14px!important;letter-spacing:-.2px}\n.vt-hotpick{min-height:94px;border:1px solid #e0ebe3!important;border-radius:13px!important;background:linear-gradient(145deg,#fbfefc,#f3f9f5)!important;padding:11px!important}\n.vt-hotpick:focus-visible,.vt-plan-card:focus-visible,.network-card:focus-visible,.vt-category:focus-visible{outline:3px solid #0a966155;outline-offset:2px}\n.network-grid{gap:9px!important}\n.network-card{border:1px solid #e3ece6!important;border-radius:15px!important;background:#fff!important;padding:12px 6px 10px!important;box-shadow:0 3px 10px #123c2507}\n.network-card.selected{border:2px solid #078653!important;background:linear-gradient(180deg,#eaf8ef,#fff)!important;box-shadow:0 7px 17px #0786531b!important}\n.network-card b{font-size:11px!important;font-weight:900}\n.network-card small{font-size:9px!important}\n.network-mark{border-radius:13px!important}\n.vt-detected-network{padding:8px 10px;border-radius:12px;background:#eff8f2}\n.vt-kicker{font-size:9px!important;letter-spacing:1.5px!important;color:#668276!important;margin:18px 0 10px!important}\n#vtCatalog label{font-size:11px!important;font-weight:900!important;color:#294b39!important;margin:15px 0 7px!important}\n#vtCatalog input,#vtCatalog select{width:100%;min-height:48px;border:1px solid #dce8e0!important;border-radius:12px!important;background:#fbfdfb!important;padding:12px 14px!important;color:#173326!important;font-size:14px!important;outline:none;transition:border-color .15s,box-shadow .15s}\n#vtCatalog input:focus,#vtCatalog select:focus{border-color:#078653!important;box-shadow:0 0 0 4px #07865314!important;background:#fff!important}\n#vtCatalog input::placeholder{color:#9ba9a0}\n.vt-saved-numbers{padding:10px 11px;border:1px solid #e5eee8;border-radius:13px;background:#f9fcfa}\n.vt-saved-number{border:1px solid #cfe5d7!important;background:#fff!important;border-radius:22px!important;padding:8px 12px!important;color:#07633f!important}\n.vt-category-row{gap:7px!important;margin:3px 0 8px;scroll-snap-type:x proximity}\n.vt-category{border:1px solid #e0eae3!important;background:#f8fbf9!important;color:#51675b!important;border-radius:22px!important;padding:9px 13px!important;font-size:10px!important;font-weight:900!important;scroll-snap-align:start}\n.vt-category.active{background:#087f55!important;border-color:#087f55!important;color:#fff!important;box-shadow:0 4px 10px #087f5526}\n.vt-plan-list{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important}\n.vt-plan-card{min-height:100px!important;border:1px solid #e2ece5!important;border-radius:14px!important;background:#fff!important;padding:12px!important;box-shadow:0 3px 10px #123c2506}\n.vt-plan-card.selected{border:2px solid #078653!important;background:linear-gradient(145deg,#effaf3,#fff)!important;box-shadow:0 6px 16px #07865316!important}\n.vt-plan-card strong{font-size:12px!important;font-weight:850!important;line-height:1.4!important}\n.vt-plan-card small{font-size:10px!important;color:#77877d!important;line-height:1.4}\n.vt-plan-card b{font-size:15px!important;color:#087b51!important;letter-spacing:-.2px}\n.vt-plan-preview{border:1px solid #d8ebdf!important;border-radius:15px!important;background:linear-gradient(110deg,#edf8f1,#f8fcf9)!important;padding:14px!important}\n.vt-plan-preview>div>small:first-child{font-size:9px!important;font-weight:900!important;letter-spacing:.65px;text-transform:uppercase;color:#648071}\n.vt-plan-preview strong{font-size:14px!important}\n.vt-plan-preview span{font-size:18px!important;color:#087c52!important}\n.vt-buy{min-height:51px!important;border-radius:13px!important;background:linear-gradient(110deg,#087b51,#0aa66b)!important;box-shadow:0 8px 18px #087b5128!important;font-size:13px!important;font-weight:900!important;letter-spacing:.1px}\n.vt-buy:disabled{background:#9aada2!important;opacity:.72!important;box-shadow:none!important}\n.vt-status{padding:10px 12px;border-radius:12px;background:#f5f8f6;color:#6b7c72!important;line-height:1.6}\n#vtResult{margin-top:12px;line-height:1.65;overflow-wrap:anywhere}\n#vtOrders .item{align-items:center;border:1px solid #e4ede7!important;border-radius:13px!important;background:#fff;margin:9px 0!important;padding:13px!important}\n#vtOrders .item strong{font-size:12px!important}\n#vtOrders .item small{font-size:10px!important;line-height:1.5}\n#vtOrders .pill{border-radius:20px!important;padding:6px 9px!important;font-size:9px!important}\n#vtOrders .btn{border-radius:9px!important;padding:8px 10px!important;font-size:10px!important}\n.note{border:1px solid #e3ece6;border-radius:12px!important;padding:12px 13px!important;line-height:1.6!important}\n.note.error{border-color:#f3d8d8!important}\n@media(max-width:390px){body:has(.vt-intro) main{padding:14px 11px}.vt-plan-list{gap:7px!important}.vt-plan-card{min-height:92px!important;padding:10px!important}.vt-plan-card b{font-size:14px!important}.vt-hotgrid{gap:6px!important}.vt-hotpick{padding:9px 7px!important}.vt-wallet-strip{align-items:flex-start!important}.vt-wallet-strip strong{font-size:20px!important}}\n@media(prefers-reduced-motion:reduce){.vt-phone,.vt-pulse,.vt-plan-preview{animation:none!important}}\n\n/* Clear, ordered Airtime & Data checkout */\n.vt-flow-step{display:flex;align-items:center;gap:11px;margin:18px 0 10px}.vt-flow-step>span{width:29px;height:29px;min-width:29px;border-radius:50%;display:grid;place-items:center;background:#e6f5eb;color:#087b51;font-size:11px;font-weight:950}.vt-flow-step b{display:block;font-size:13px;color:#173326}.vt-flow-step small{display:block;margin-top:2px;font-size:10px;color:#75877b}.vt-mode-switch,.vt-recipient-switch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:9px 0 14px}.vt-mode-switch button,.vt-recipient-switch button{min-height:43px;border:1px solid #dce8e0;border-radius:11px;background:#f8fbf9;color:#476052;font-size:12px;font-weight:900}.vt-mode-switch button.active,.vt-recipient-switch button.active{border:2px solid #087f55;background:#edf8f1;color:#07633f}.vt-plan-list{grid-template-columns:1fr!important;gap:7px!important}.vt-plan-card{min-height:0!important;flex-direction:row!important;align-items:center!important;text-align:left!important;padding:12px 13px!important}.vt-plan-card>span{min-width:0;flex:1}.vt-plan-card b{white-space:nowrap;font-size:15px!important}.vt-plan-card[hidden]{display:none!important}#vtPlanSearch{margin:7px 0 10px}.vt-kicker{display:none!important}.vt-hotnow{margin-top:12px}.vt-hotgrid{grid-template-columns:repeat(2,minmax(0,1fr))!important}\n";naijaOneModernStyle.textContent+="\n/* Compact wallet-style Airtime & Data layout */\nbody:has(.vt-intro) main{max-width:680px!important;padding:14px 12px 28px!important}\nbody:has(.vt-intro) main>.panel:first-child{padding:13px!important;border-radius:16px!important}\nbody:has(.vt-intro) .vt-intro{min-height:65px!important;margin:0 0 12px!important;padding:11px 13px!important;border-radius:13px!important;box-shadow:none!important}\nbody:has(.vt-intro) .vt-phone{width:39px!important;height:39px!important;border-radius:12px!important;font-size:20px!important}\nbody:has(.vt-intro) .vt-intro strong{font-size:14px!important}\nbody:has(.vt-intro) .vt-intro small{font-size:9px!important}\nbody:has(.vt-intro) #vtCatalog> .vt-hotnow{display:none!important}\nbody:has(.vt-intro) #vtCatalog .vt-flow-step{display:none!important}\nbody:has(.vt-intro) #vtCatalog .vt-mode-switch,\nbody:has(.vt-intro) #vtCatalog .vt-recipient-switch{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px!important;margin:8px 0 13px!important;padding:4px!important;background:#f0f5f1!important;border:1px solid #e2ebe4!important;border-radius:12px!important}\nbody:has(.vt-intro) #vtCatalog .vt-mode-switch button,\nbody:has(.vt-intro) #vtCatalog .vt-recipient-switch button{min-height:40px!important;border:0!important;border-radius:9px!important;background:transparent!important;color:#51675b!important;font-size:12px!important;font-weight:850!important}\nbody:has(.vt-intro) #vtCatalog .vt-mode-switch button.active,\nbody:has(.vt-intro) #vtCatalog .vt-recipient-switch button.active{background:#087f55!important;color:#fff!important;box-shadow:0 2px 7px #087f5526!important}\nbody:has(.vt-intro) #vtCatalog label{margin:10px 0 5px!important;font-size:11px!important}\nbody:has(.vt-intro) #vtCatalog input:not([type=hidden]),\nbody:has(.vt-intro) #vtCatalog select{min-height:45px!important;border-radius:11px!important}\nbody:has(.vt-intro) #vtCatalog .vt-saved-numbers{margin:7px 0 10px!important;padding:8px 9px!important}\nbody:has(.vt-intro) #vtCatalog .vt-network-heading{font-size:12px;font-weight:900;margin:12px 0 7px}\nbody:has(.vt-intro) #vtCatalog .network-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:7px!important;margin:7px 0 12px!important}\nbody:has(.vt-intro) #vtCatalog .network-card{padding:8px 3px!important;border-radius:12px!important;box-shadow:none!important}\nbody:has(.vt-intro) #vtCatalog .network-mark{width:35px!important;height:35px!important;margin-bottom:5px!important}\nbody:has(.vt-intro) #vtCatalog .network-card b{font-size:10px!important}\nbody:has(.vt-intro) #vtCatalog .network-card small{display:none!important}\nbody:has(.vt-intro) #vtCatalog .vt-category-row{margin:5px 0 7px!important}\nbody:has(.vt-intro) #vtCatalog .vt-plan-list{grid-template-columns:1fr!important;gap:7px!important}\nbody:has(.vt-intro) #vtCatalog .vt-plan-card{min-height:65px!important;flex-direction:row!important;align-items:center!important;padding:11px 12px!important;border-radius:11px!important;box-shadow:none!important}\nbody:has(.vt-intro) #vtCatalog .vt-plan-card strong{font-size:12px!important}\nbody:has(.vt-intro) #vtCatalog .vt-plan-card b{font-size:14px!important;white-space:nowrap}\nbody:has(.vt-intro) #vtCatalog .vt-plan-preview{position:sticky;bottom:8px;z-index:5;margin:12px 0 8px!important;padding:11px 12px!important;border-radius:12px!important;background:#fff!important;box-shadow:0 4px 18px #123c2520!important}\nbody:has(.vt-intro) #vtCatalog .vt-buy{min-height:49px!important;margin-top:8px!important;border-radius:12px!important;background:#087f55!important;box-shadow:none!important}\nbody:has(.vt-intro) #vtCatalog .vt-xtratime-note{margin-top:8px!important}\n@media(max-width:360px){body:has(.vt-intro) #vtCatalog .network-grid{gap:4px!important}body:has(.vt-intro) #vtCatalog .network-card b{font-size:9px!important}}\n";
document.head.appendChild(naijaOneModernStyle);
const naijaOneBundleGridStyle=document.createElement("style");
naijaOneBundleGridStyle.textContent="/* Customer bundle catalogue: bold three-column plan cards with full category browsing. */\n#vtPurchase:has(#vtPlan) #vtBuy{display:none!important}\n#vtCatalog .vt-plan-list{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}\n#vtCatalog .vt-plan-card{display:flex!important;min-width:0!important;min-height:112px!important;flex-direction:column!important;align-items:flex-start!important;justify-content:space-between!important;gap:8px!important;padding:10px 8px!important;text-align:left!important;border:1px solid #e1ebe4!important;border-radius:13px!important;background:#fff!important}\n#vtCatalog .vt-plan-card.selected{border:2px solid #087f55!important;background:#eff9f3!important}\n#vtCatalog .vt-plan-copy{width:100%;min-width:0}\n#vtCatalog .vt-plan-copy strong{display:block;font-size:12px!important;font-weight:950!important;line-height:1.35!important;overflow-wrap:anywhere;color:#173326!important}\n#vtCatalog .vt-plan-copy small{display:block;font-size:9px!important;margin-top:4px!important}\n#vtCatalog .vt-plan-meta{display:flex!important;justify-content:space-between!important;gap:5px!important;width:100%!important;padding-top:7px!important;border-top:1px solid #e8eee9!important}\n#vtCatalog .vt-plan-meta>span{display:flex;flex-direction:column;gap:2px;min-width:0}\n#vtCatalog .vt-plan-meta small{font-size:8px!important;margin:0!important}\n#vtCatalog .vt-plan-meta b{font-size:11px!important;font-weight:950!important;overflow-wrap:anywhere}\n#vtCatalog .vt-category-row{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;gap:15px!important;scrollbar-width:none!important}\n#vtCatalog .vt-category{flex:none!important;white-space:nowrap!important;font-weight:850!important}\n@media(max-width:350px){#vtCatalog .vt-plan-list{gap:5px!important}#vtCatalog .vt-plan-card{padding:8px 5px!important;min-height:104px!important}#vtCatalog .vt-plan-copy strong{font-size:10px!important}#vtCatalog .vt-plan-meta b{font-size:10px!important}}";
document.head.appendChild(naijaOneBundleGridStyle);
const names={};
const descriptions={"applied-jobs":"Track every task you have submitted and its review status.","airtime-data":"Buy airtime and data from supported Nigerian networks, track delivery and check pending transactions.","ai-care":"Start a care conversation. Messages are stored for review; automated AI replies are not enabled here.","security":"Protect your account and change your password securely."};
const isNaijaOneRequest=new URLSearchParams(location.search).get("workspace")==="naijaone";
document.title=(titles[moduleName]||titles.more)+" — "+(isNaijaOneRequest?"NaijaOne":"NAIJA TASK");
const memberCentreAd=document.getElementById("ntMemberCentreAd");
document.body.innerHTML='<header class="top"><b>'+(isNaijaOneRequest?'NaijaOne':'NAIJA TASK')+'</b><a class="back" href="'+(isNaijaOneRequest?'main-dashboard.html?workspace=naijaone':'dashboard.html')+'">'+(isNaijaOneRequest?'← NaijaOne Home':'← Dashboard')+'</a></header><main><section class="hero"><small>'+(isNaijaOneRequest?'NAIJAONE · DIGITAL SERVICES':'MEMBER CENTRE')+'</small><h1>'+(names[moduleName]||"")+' '+esc(titles[moduleName]||titles.more)+'</h1><p>'+esc(descriptions[moduleName]||"Your account services and updates in one place.")+'</p></section><div id="app"><section class="panel muted">Loading secure service catalogue…</section></div></main>';
if(memberCentreAd && ["more","announcements","community","arena","ai-assistant"].includes(moduleName)){document.querySelector("main").appendChild(memberCentreAd);}
const app=document.getElementById("app");
let workspaceHome=isNaijaOneRequest?"main-dashboard.html":"dashboard.html";
const note=(s,bad)=>'<div class="note '+(bad?"error":"")+'">'+esc(s)+'</div>';
if(!window.supabase||typeof window.supabase.createClient!=="function"){
 app.innerHTML='<section class="panel"><h2>'+esc(titles[moduleName]||"This service")+' could not load</h2>'+note(isNaijaOneRequest?"NaijaOne could not load this service. Your wallet has not been charged. Please check your connection and try again.":"The secure account library did not load. Check your internet connection, then try again. No wallet transaction has been made.",true)+'<button class="btn" id="retryPageLoad" type="button">Try again</button><a class="btn alt" href="'+workspaceHome+'">← '+(isNaijaOneRequest?'Back to NaijaOne':'Back to Home')+'</a></section>';
 const retry=document.getElementById("retryPageLoad");if(retry)retry.addEventListener("click",()=>location.reload());
 return;
}
const sb=window.supabase.createClient(url,anon);
const list=(rows,fn,empty)=>rows&&rows.length?rows.map(fn).join(""):'<div class="empty">'+esc(empty||"Nothing here yet.")+'</div>';
const row=(title,sub,status,tail)=>'<article class="item"><div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></div><div><span class="pill '+pill(status)+'">'+esc(status||"Info")+'</span><small>'+esc(tail||"")+'</small></div></article>';
const linkList=items=>'<div class="links">'+items.map(x=>'<a class="link" href="'+x[1]+'">'+x[0]+' '+esc(x[0]&&x[2]||"")+'</a>').join("")+'</div>';
async function start(){
 const auth=await sb.auth.getUser();
 if(auth.error)throw auth.error;
 const user=auth.data&&auth.data.user;
 if(!user){location.replace(isNaijaOneRequest?"platform-login.html":"login.html");return}
 const ntPresenceChannel=sb.channel("nt-global-online",{config:{presence:{key:user.id+":"+Math.random().toString(36).slice(2,8)}}});
 const ntPresencePref=await sb.from("member_presence_settings").select("show_online").eq("user_id",user.id).maybeSingle();
 const ntShowOnline=!ntPresencePref.error&&ntPresencePref.data?.show_online!==false;
 const ntPresenceProfile=await sb.from("profiles").select("full_name").eq("id",user.id).maybeSingle();
 ntPresenceChannel.subscribe(async state=>{
   if(state==="SUBSCRIBED"){
     if(ntShowOnline)await ntPresenceChannel.track({user_id:user.id,name:ntPresenceProfile.data?.full_name||user.user_metadata?.full_name||"NAIJA TASK member",active_area:moduleName,active_room:null,online_at:new Date().toISOString()});
   }
 });
 document.addEventListener("visibilitychange",async()=>{
   if(document.hidden)await ntPresenceChannel.untrack();
   else if(ntShowOnline&&ntPresenceChannel.state==="joined")await ntPresenceChannel.track({user_id:user.id,name:ntPresenceProfile.data?.full_name||user.user_metadata?.full_name||"NAIJA TASK member",active_area:moduleName,active_room:null,online_at:new Date().toISOString()});
 });
 window.addEventListener("beforeunload",()=>ntPresenceChannel.untrack());
 // Use the database profile as the authoritative account role. Auth metadata may be empty or stale.
 const roleResult=await sb.from("profiles").select("role").eq("id",user.id).maybeSingle();
 const roleMeta=user.user_metadata||{};
 const memberRole=String(roleResult.data?.role||roleMeta.role||roleMeta.user_type||roleMeta.account_type||"").trim().toLowerCase();
 workspaceHome=memberRole==="user"?"main-dashboard.html?workspace=naijaone":(["poster","task_poster","task poster"].includes(memberRole)?"poster-dashboard.html":"dashboard.html");
 if(isNaijaOneRequest&&memberRole!=="user"){location.replace(memberRole==="poster"||memberRole==="task_poster"?"poster-dashboard.html":memberRole==="tasker"?"dashboard.html":"platform-login.html");return;}
 // Keep the header Back link inside the verified account workspace.
 if(memberRole==="user"){const brand=document.querySelector(".top b");if(brand)brand.textContent="NaijaOne";}
 const workspaceBack=document.querySelector(".top .back");
 if(workspaceBack){
  if(["task_poster","poster","task poster"].includes(memberRole)){
   workspaceBack.href="poster-dashboard.html";workspaceBack.textContent="← Poster Dashboard";
  }else if(memberRole==="user"){
   workspaceBack.href="main-dashboard.html?workspace=naijaone";workspaceBack.textContent="← NaijaOne Home";
  }else if(memberRole==="tasker"){
   workspaceBack.href="dashboard.html";workspaceBack.textContent="← Tasker Dashboard";
  }else if(memberRole==="admin"){
   workspaceBack.href="admin.html";workspaceBack.textContent="← Admin";
  }else{
   workspaceBack.removeAttribute("href");workspaceBack.textContent="← Workspace unavailable";
   workspaceBack.addEventListener("click",event=>event.preventDefault());
  }
 }
 // Fail closed when the account role cannot be verified. Never guess a role or expose the default Tasker feed.
 if(roleResult.error||!memberRole){
  app.innerHTML='<section class="panel"><h2>Verifying your account</h2><p class="muted">We could not confirm your account type right now. Your account and data are safe. Please try again.</p><button class="btn" type="button" onclick="location.reload()">Try again</button></section>';
  return;
 }
 const naijaOneAllowedModules=["airtime-data","support","notifications","notification-settings"];
 if(memberRole==="user"&&!naijaOneAllowedModules.includes(moduleName)){location.replace("main-dashboard.html");return;}
 const taskerOnlyModules=["more","applied-jobs","approved","retry","cancelled","arena","ai-care","appeals","community","ai-assistant"];
 if(taskerOnlyModules.includes(moduleName)&&["task_poster","poster","task poster"].includes(memberRole)){app.innerHTML='<section class="panel"><h2>Tasker section</h2><p class="muted">This section is available only to Tasker accounts. Your Poster account, workspace, payments and records remain separate and unchanged.</p></section>';return}

 if(moduleName==="appeals"){
   const [submissionsResult,taskAppealsResult,generalAppealsResult,withdrawalsResult]=await Promise.all([
     sb.from("task_submissions").select("id,task_id,status,created_at,rejection_reason").eq("user_id",user.id).eq("status","REJECTED").order("created_at",{ascending:false}).limit(100),
     sb.from("task_submission_appeals").select("id,submission_id,task_id,reason_code,explanation,evidence,original_rejection_reason,original_rejected_at,status,admin_response,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100),
     sb.from("appeals").select("id,subject,message,status,admin_response,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(40),
     sb.from("withdrawals").select("id,amount,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(60)
   ]);
   const submissions=submissionsResult.data||[], taskAppeals=taskAppealsResult.data||[];
   const existing=new Set(taskAppeals.map(x=>String(x.submission_id)));
   const eligible=submissions.filter(x=>!existing.has(String(x.id)));
   const taskIds=[...new Set(submissions.map(x=>x.task_id))];
   const tasksResult=taskIds.length?await sb.from("tasks").select("id,title").in("id",taskIds):{data:[],error:null};
   const taskNames=Object.fromEntries((tasksResult.data||[]).map(x=>[String(x.id),x.title]));
   const appealOptions=eligible.map(x=>'<option value="'+esc(x.id)+'">Submission #'+esc(x.id)+' · '+esc(taskNames[String(x.task_id)]||("Task #"+x.task_id))+' · '+esc(x.rejection_reason||"Rejected")+'</option>').join("");
   const securityEventsResult=await sb.rpc("get_my_security_appealable_events");
   const securityEvents=securityEventsResult.data||[];
   const securityEventOptions=securityEvents.map(x=>'<option value="'+esc(x.id)+'">Decision #'+esc(x.id)+' · '+esc(String(x.event_type||"").replaceAll("_"," "))+' · '+esc(date(x.created_at))+'</option>').join("");
   const generalRows=generalAppealsResult.data||[];
   const withdrawalOptions=(withdrawalsResult.data||[]).map(x=>'<option value="withdrawal:'+esc(x.id)+'">Withdrawal #'+esc(x.id)+' · '+money(x.amount)+' · '+esc(x.status||"Pending")+'</option>').join("");
   const taskAppealList=taskAppeals.map(x=>row("Task submission #"+x.submission_id,
     "Original rejection: "+(x.original_rejection_reason||"Not recorded")+" · Appeal reason: "+String(x.reason_code||"").replaceAll("_"," ")+" · "+(x.explanation||"")+" · "+((x.evidence||[]).length)+" evidence image(s) · Original decision: "+date(x.original_rejected_at)+" · Appeal sent: "+date(x.created_at),
     x.status,x.admin_response||"Awaiting admin review")).join("")||'<div class="empty">You have not submitted a task rejection appeal.</div>';
   app.innerHTML=
    '<section class="panel"><h2>§ Appeal a rejected task</h2><p class="muted">If you completed the task honestly and believe the rejection was wrong, explain the facts and upload clear supporting evidence. You can submit one appeal per rejected submission. False claims or altered evidence may lead to account restrictions.</p>'+
    (submissionsResult.error||taskAppealsResult.error||tasksResult.error?note("Some task appeal records could not be loaded. Refresh and try again.",true):"")+
    (eligible.length?
      '<form id="taskAppealForm"><label>Rejected submission</label><select name="submission" required><option value="">Choose the rejected task</option>'+appealOptions+'</select>'+
      '<label>Why are you appealing?</label><select name="reason" required><option value="">Choose a reason</option><option value="PROOF_WAS_MISUNDERSTOOD">My proof may have been misunderstood</option><option value="TASK_REQUIREMENT_MET">I completed the stated requirement</option><option value="WRONG_REJECTION_REASON">The rejection reason is incorrect</option><option value="TECHNICAL_OR_UPLOAD_ISSUE">There was a technical or upload issue</option><option value="OTHER">Other genuine reason</option></select>'+
      '<label>Explain what happened</label><textarea name="explanation" minlength="30" maxlength="3000" required placeholder="Explain the task, what you completed, and why the rejection should be reviewed."></textarea>'+
      '<label>Supporting screenshots or photos (1–5)</label><input name="evidence" type="file" accept="image/*" multiple required><small class="muted">Use genuine, unedited evidence. Maximum 5 images, 5 MB each. Do not upload passwords, OTPs or private account details.</small>'+
      '<button class="btn" type="submit">Submit task appeal</button></form>'
      :'<div class="note">No rejected submissions are currently eligible for a new appeal. A submission can only be appealed once.</div>')+
    '<div id="taskAppealResult"></div></section>'+
    '<section class="panel"><h2>Your task appeals</h2>'+taskAppealList+'</section>'+
    '<section class="panel"><h2>Other account or withdrawal appeal</h2><p class="muted">Use this for account or withdrawal matters, not rejected task submissions.</p>'+
    '<form id="sendForm"><label>Related withdrawal (optional)</label><select name="reference"><option value="">General account appeal</option>'+withdrawalOptions+'</select><label>Subject</label><input name="subject" required maxlength="120"><label>Message</label><textarea name="message" required maxlength="3000"></textarea><button class="btn">Submit general appeal</button></form><div id="result"></div>'+
    (generalAppealsResult.error?note(generalAppealsResult.error.message,true):list(generalRows,x=>row(x.subject,x.message+" · "+date(x.created_at),x.status,x.admin_response||"")))+'</section>'+
    '<section class="panel"><h2>▣ Appeal an account safety decision</h2><p class="muted">Choose a reviewed Trust & Safety decision if you believe it was incorrect. Explain the facts clearly. One pending appeal is allowed per decision; submitting an appeal does not automatically remove a restriction.</p>'+
    (securityEventsResult.error?note("Account safety decisions could not be loaded: "+securityEventsResult.error.message,true):securityEventOptions?'<form id="securityAppealForm"><label>Decision to appeal</label><select name="event_id" required><option value="">Choose a reviewed decision</option>'+securityEventOptions+'</select><label>Explain why the decision is incorrect (30–2,000 characters)</label><textarea name="explanation" minlength="30" maxlength="2000" required></textarea><button class="btn">Submit security appeal</button></form><div id="securityAppealResult"></div>':'<div class="note">There are no reviewed security decisions currently eligible for appeal.</div>')+'</section>';
   const taskForm=document.getElementById("taskAppealForm");
   if(taskForm)taskForm.onsubmit=async e=>{
     e.preventDefault();
     const fd=new FormData(taskForm),button=taskForm.querySelector("button"),submissionId=String(fd.get("submission")||"");
     const files=[...(taskForm.querySelector('[name="evidence"]').files||[])];
     if(files.length<1||files.length>5){document.getElementById("taskAppealResult").innerHTML=note("Upload between 1 and 5 supporting images.",true);return;}
     if(files.some(file=>!file.type.startsWith("image/")||file.size>5*1024*1024)){document.getElementById("taskAppealResult").innerHTML=note("Every file must be an image no larger than 5 MB.",true);return;}
     const explanation=String(fd.get("explanation")||"").trim();
     if(explanation.length<30){document.getElementById("taskAppealResult").innerHTML=note("Please provide at least 30 characters explaining your genuine reason.",true);return;}
     button.disabled=true;button.textContent="Uploading evidence…";
     const uploaded=[];
     try{
       for(let index=0;index<files.length;index++){
         const file=files[index],ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
         const path=user.id+"/appeals/"+submissionId+"/"+Date.now()+"-"+index+"-"+Math.random().toString(36).slice(2,8)+"."+ext;
         const {error:uploadError}=await sb.storage.from("task-proofs").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
         if(uploadError)throw uploadError;
         uploaded.push({path,name:file.name,mime:file.type,size:file.size});
       }
       button.textContent="Submitting appeal…";
       const {error:insertError}=await sb.from("task_submission_appeals").insert({
         submission_id:Number(submissionId),
         task_id:Number(submissions.find(x=>String(x.id)===submissionId)?.task_id),
         user_id:user.id,
         reason_code:String(fd.get("reason")||""),
         explanation,
         evidence:uploaded
       });
       if(insertError)throw insertError;
       document.getElementById("taskAppealResult").innerHTML=note("Your appeal and supporting evidence have been submitted. The admin will review the evidence and send a decision here.");
       start();
     }catch(error){
       if(uploaded.length)await sb.storage.from("task-proofs").remove(uploaded.map(x=>x.path));
       document.getElementById("taskAppealResult").innerHTML=note(error.message||"Could not submit the appeal. Please try again.",true);
       button.disabled=false;button.textContent="Submit task appeal";
     }
   };
   const generalForm=document.getElementById("sendForm");
   if(generalForm)generalForm.onsubmit=async e=>{
     e.preventDefault();const fd=new FormData(generalForm),button=generalForm.querySelector("button");button.disabled=true;
     const payload={user_id:user.id,subject:String(fd.get("subject")).trim(),message:String(fd.get("message")).trim()};
     const ref=String(fd.get("reference")||"");if(ref.startsWith("withdrawal:"))payload.message="Related record: Withdrawal #"+ref.slice(11)+"\n\n"+payload.message;
     const {error}=await sb.from("appeals").insert(payload);
     document.getElementById("result").innerHTML=error?note(error.message,true):note("Your general appeal has been submitted.");
     if(!error){generalForm.reset();start()}else button.disabled=false;
   };
   const securityAppealForm=document.getElementById("securityAppealForm");
   if(securityAppealForm)securityAppealForm.onsubmit=async e=>{
     e.preventDefault();const fd=new FormData(securityAppealForm),button=securityAppealForm.querySelector("button"),explanation=String(fd.get("explanation")||"").trim();
     if(explanation.length<30||explanation.length>2000){document.getElementById("securityAppealResult").innerHTML=note("Your explanation must be between 30 and 2,000 characters.",true);return;}
     button.disabled=true;button.textContent="Submitting…";
     const {data,error}=await sb.rpc("submit_account_security_appeal",{p_security_event_id:Number(fd.get("event_id")),p_explanation:explanation,p_evidence:{}});
     document.getElementById("securityAppealResult").innerHTML=error?note(error.message,true):note("Your security appeal has been submitted. Reference: "+esc(data)+". It is awaiting review.");
     if(!error){securityAppealForm.reset();button.textContent="Appeal submitted";}else{button.disabled=false;button.textContent="Submit security appeal";}
   };
   return;
 }
 if(moduleName==="support"){
   const q=await sb.from("support_tickets").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).limit(40);
   const presetTaskId=new URLSearchParams(location.search).get("task_id")||"";
   const supportProfile=await sb.from("profiles").select("role").eq("id",user.id).maybeSingle();
   const canReportTask=["tasker","user"].includes(String(supportProfile.data?.role||"").toLowerCase());
   const reportSection=canReportTask?'<section class="panel"><h2>Report a task or Poster</h2><p class="muted">Taskers can report a specific concern about a task they have opened or submitted. Your report goes to Trust &amp; Safety for review. A report alone does not automatically penalise anyone.</p><form id="taskReportForm"><label>Task reference number</label><input name="task_id" type="number" min="1" step="1" required placeholder="Enter the task reference" value="'+esc(presetTaskId)+'"><label>What happened?</label><textarea name="reason" minlength="20" maxlength="1200" required placeholder="Explain the specific concern (20–1,200 characters)."></textarea><button class="btn">Send report to Trust &amp; Safety</button></form><div id="taskReportResult"></div></section>':"";
   app.innerHTML='<section class="panel"><h2>Contact support</h2><p class="muted">Describe the issue clearly. Never include your password, PIN, OTP or full bank details.</p><form id="sendForm"><label>Subject</label><input name="subject" required maxlength="120"><label>Message</label><textarea name="message" required maxlength="3000"></textarea><button class="btn">Submit</button></form><div id="result"></div></section>'+reportSection+'<section class="panel"><h2>Your requests</h2>'+(q.error?note(q.error.message,true):list(q.data,x=>row(x.subject,x.message+" · "+date(x.created_at),x.status,x.admin_reply||"")))+'</section>';
   document.getElementById("sendForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),button=e.currentTarget.querySelector("button");button.disabled=true;const {data:{user:current}}=await sb.auth.getUser();const {error}=await sb.from("support_tickets").insert({user_id:current.id,subject:String(fd.get("subject")).trim(),message:String(fd.get("message")).trim()});document.getElementById("result").innerHTML=error?note(error.message,true):note("Your support request has been submitted.");if(!error){e.currentTarget.reset();start()}else button.disabled=false;};
   const taskReportForm=document.getElementById("taskReportForm");
   if(taskReportForm)taskReportForm.onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector("button"),fd=new FormData(form),taskId=Number(fd.get("task_id")),reason=String(fd.get("reason")||"").trim();if(!Number.isSafeInteger(taskId)||taskId<1||reason.length<20||reason.length>1200){document.getElementById("taskReportResult").innerHTML=note("Enter a valid task reference and a clear reason of 20–1,200 characters.",true);return;}button.disabled=true;button.textContent="Sending report…";const {data,error}=await sb.rpc("submit_tasker_task_report",{p_task_id:taskId,p_reason:reason});document.getElementById("taskReportResult").innerHTML=error?note(error.message,true):note("Your report has been sent to NAIJA TASK Trust & Safety. Reference #"+String(data)+". Keep any genuine supporting evidence.");if(!error)form.reset();button.disabled=false;button.textContent="Send report to Trust & Safety";};
   return;
 }
if(["applied-jobs","approved","retry","cancelled"].includes(moduleName)){
 const q=await sb.from("task_submissions").select("id,task_id,status,created_at,rejection_reason").eq("user_id",user.id).order("created_at",{ascending:false}).limit(250);
 if(q.error){app.innerHTML='<section class="panel">'+note(q.error.message,true)+'</section>';return}
 let rows=q.data||[];if(moduleName==="approved")rows=rows.filter(x=>/approved|complete|paid/i.test(x.status||""));if(moduleName==="retry")rows=rows.filter(x=>/reject|retry|revision/i.test(x.status||""));if(moduleName==="cancelled")rows=rows.filter(x=>/cancel/i.test(x.status||""));
 const ids=[...new Set(rows.map(x=>x.task_id))], tq=ids.length?await sb.from("tasks").select("id,title,reward,reward_per_worker").in("id",ids):{data:[]};const tasks={};(tq.data||[]).forEach(x=>tasks[x.id]=x);
 app.innerHTML='<section class="panel"><h2>'+esc(titles[moduleName])+'</h2><p class="muted">'+(q.data||[]).length+' total submissions in your account.</p>'+list(rows,x=>row((tasks[x.task_id]||{}).title||("Task #"+x.task_id),date(x.created_at)+(x.rejection_reason?" · "+x.rejection_reason:""),x.status,money((tasks[x.task_id]||{}).reward_per_worker||(tasks[x.task_id]||{}).reward)),moduleName==="approved"?"No approved submissions yet.":moduleName==="retry"?"No submissions need attention.":moduleName==="cancelled"?"No cancelled submissions.":"You have not submitted a task yet.")+'</section>';return;
 }
 if(moduleName==="notifications"){
  // Poster notification feed stays empty until Poster-specific messages are implemented.
  // Do not expose Tasker activation, username, social-verification or tasker tutorial notices to Posters.
  if(["task_poster","poster","task poster"].includes(memberRole)){
   app.innerHTML='<section class="panel"><h2>Your notifications</h2><div class="empty">You have no Poster notifications yet. Poster updates will appear here when they are introduced.</div></section>';
   return;
  }
  const q=await sb.from("notifications").select("id,title,message,type,is_read,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(60);
  const rows=q.data||[],unread=rows.filter(x=>!x.is_read).length;
  app.innerHTML='<section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>Your notifications</h2><button class="btn alt" id="markAllRead" '+(unread?'':'disabled')+'>Mark all as read</button></div><p class="muted">'+unread+' unread · '+rows.length+' total</p>'+(q.error?note(q.error.message,true):list(rows,x=>{const taskMatch=String(x.message||"").match(/Task #(\d+)/i);const type=String(x.type||"");const contactLink=type==="task_cancelled"?'<a class="btn alt" href="support-centre.html'+(taskMatch?'?task_id='+encodeURIComponent(taskMatch[1]):'')+'">Contact Support</a>':'';const actionLink=type==="marketplace_message"?'<a class="btn alt" href="marketplace-chat.html">Open Marketplace Messages</a>':type==="chat_message"?'<a class="btn alt" href="private-chat.html">Open Private Chat</a>':type==="marketplace_new_listing"?'<a class="btn alt" href="marketplace.html">Open Marketplace</a>':type==="games_update"?'<a class="btn alt" href="naija-games.html">Open NAIJA Games</a>':type==="available_task"?'<a class="btn alt" href="task.html">Find Tasks</a>':type==="community_message"||type==="community_join_request"?'<a class="btn alt" href="community.html">Open Community</a>':'';return '<article class="item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.message)+' · '+date(x.created_at)+'</small>'+contactLink+actionLink+'</div><div><span class="pill '+(x.is_read?'good':'wait')+'">'+(x.is_read?'Read':'New')+'</span>'+(x.is_read?'':'<button class="btn alt mark-read" data-id="'+esc(x.id)+'">Mark read</button>')+'</div></article>'}))+ '</section>';
  document.getElementById("markAllRead").addEventListener("click",async b=>{const button=b.currentTarget;button.disabled=true;const {error}=await sb.from("notifications").update({is_read:true}).eq("user_id",user.id).eq("is_read",false);if(error){button.disabled=false;alert("Could not update notifications: "+error.message)}else start()});
  document.querySelectorAll(".mark-read").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;const {error}=await sb.from("notifications").update({is_read:true}).eq("id",b.dataset.id).eq("user_id",user.id);if(error){b.disabled=false;alert("Could not mark as read: "+error.message)}else start()}));
  app.querySelector(".panel h2")?.insertAdjacentHTML("afterend", '<a class="btn alt" href="notification-settings.html'+(memberRole==="user"?"?workspace=naijaone":"")+'">⚙ Notification settings</a>');
  if(notificationRealtimeChannel)await sb.removeChannel(notificationRealtimeChannel);
  notificationRealtimeChannel=sb.channel("nt-notification-centre-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},()=>start()).subscribe();
  return;
 }
 if(moduleName==="notification-settings"){
  const q=await sb.from("notification_settings").select("task_notifications,withdrawal_notifications,announcement_notifications").eq("user_id",user.id).maybeSingle();
  if(q.error){app.innerHTML='<section class="panel"><h2>Notification settings</h2>'+note(q.error.message,true)+'</section>';return;}
  const enabled=!!(q.data&&q.data.task_notifications===true);
  const presencePref=await sb.from("member_presence_settings").select("show_online").eq("user_id",user.id).maybeSingle();
  const showOnline=!presencePref.error&&presencePref.data?.show_online!==false;
  app.innerHTML='<section class="panel"><h2>Available task alerts</h2><p class="muted">Choose whether NAIJA TASK should notify you when a new task becomes available. This is optional and is off until you turn it on.</p><label style="display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--line);border-radius:13px"><input id="taskAlertToggle" type="checkbox" style="width:22px;height:22px;accent-color:#087f36" '+(enabled?'checked':'')+'><span><strong>Notify me about available tasks</strong><small style="display:block;font-weight:400">Only alerts for tasks that become available after you enable this setting.</small></span></label><div id="taskAlertSaveResult"></div><button class="btn" id="saveTaskAlert">Save settings</button></section><section class="panel"><h2>Online visibility</h2><p class="muted">Choose whether other signed-in members can see you as online while you are actively using NAIJA TASK. Turning this off does not stop you from seeing other online members.</p><label style="display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--line);border-radius:13px"><input id="onlineVisibilityToggle" type="checkbox" style="width:22px;height:22px;accent-color:#087f36" '+(showOnline?'checked':'')+'><span><strong>Show my online status</strong><small style="display:block;font-weight:400">You can change this at any time.</small></span></label><div id="onlineVisibilityResult"></div><button class="btn" id="saveOnlineVisibility">Save online visibility</button></section><section class="panel"><h2>Platform-wide updates</h2><p class="muted">New approved Marketplace listings and important NAIJA Games announcements are sent to all registered members. These platform-wide notices are not controlled by the task-alert switch.</p></section>';
  document.getElementById("saveTaskAlert").addEventListener("click",async b=>{const button=b.currentTarget;button.disabled=true;button.textContent="Saving…";const taskValue=document.getElementById("taskAlertToggle").checked;const {error}=await sb.from("notification_settings").upsert({user_id:user.id,task_notifications:taskValue,withdrawal_notifications:q.data?.withdrawal_notifications??true,announcement_notifications:q.data?.announcement_notifications??true},{onConflict:"user_id"});const result=document.getElementById("taskAlertSaveResult");result.innerHTML=error?note("Could not save your setting: "+error.message,true):note(taskValue?"Available-task alerts are now ON.":"Available-task alerts are now OFF.");button.disabled=false;button.textContent="Save settings";});
  document.getElementById("saveOnlineVisibility").addEventListener("click",async b=>{
    const button=b.currentTarget;button.disabled=true;button.textContent="Saving…";
    const value=document.getElementById("onlineVisibilityToggle").checked;
    const {error}=await sb.from("member_presence_settings").upsert({user_id:user.id,show_online:value,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    const result=document.getElementById("onlineVisibilityResult");
    if(error){result.innerHTML=note("Could not save online visibility: "+error.message,true);button.disabled=false;button.textContent="Save online visibility";return;}
    result.innerHTML=note(value?"Your online status will be visible while you are active.":"Your online status is now hidden from other members.");
    button.textContent="Saved";setTimeout(()=>location.reload(),700);
  });
  return;
 }
if(moduleName==="announcements"){
 const q=await sb.from("announcements").select("id,title,message,created_at").eq("is_published",true).order("created_at",{ascending:false}).limit(50);
 app.innerHTML='<section class="panel"><h2>Latest updates</h2>'+(q.error?note(q.error.message,true):list(q.data,x=>'<article class="item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.message)+'</small><small>'+date(x.created_at)+'</small></div></article>'))+'</section>';return;
 }
 if(moduleName==="community"){
 const feature=await sb.from("platform_settings").select("community_chat_enabled,private_chat_enabled").eq("id",1).maybeSingle();
 if(feature.error){app.innerHTML='<section class="panel">'+note(feature.error.message,true)+'</section>';return}
 if(!feature.data||feature.data.community_chat_enabled!==true){
   app.innerHTML='<section class="panel"><h2>Community is currently unavailable</h2>'+note("Community access is temporarily disabled by NAIJA TASK administrators.")+((feature.data && feature.data.private_chat_enabled)===true?'<a class="btn" href="private-chat.html">Open Private Chat</a>':"")+'</section>';
   return;
 }
 const groups=await sb.from("community_groups").select("id,name,description,created_at").eq("active",true).order("created_at",{ascending:false}).limit(60);
 const memberships=await sb.from("community_group_members").select("group_id,role").eq("user_id",user.id);
 const mine=new Map((memberships.data||[]).map(x=>[x.group_id,x.role]));
 app.innerHTML='<section class="panel"><h2>Active community groups</h2><p class="muted">Browse groups and check your membership. Group joining is currently managed by the platform team.</p>'+(groups.error?note(groups.error.message,true):list(groups.data,x=>row(x.name,x.description||"NAIJA TASK member group",mine.has(x.id)?"Member":"Available",mine.has(x.id)?(mine.get(x.id)||"Member"):"Membership managed by admins")))+'</section><section class="panel"><h2>Connect with members</h2><a class="btn" href="private-chat.html">Open Private Chat</a></section>';return;
 }
 if(moduleName==="airtime-data"){
   const initialKind=new URLSearchParams(window.location.search).get("kind")==="airtime"?"airtime":"data";
   app.innerHTML='<section class="panel"><div class="vt-intro"><div class="vt-phone">▣</div><div><strong>Stay connected, anytime</strong><small><span class="vt-pulse"></span>Live network catalogue · Pay securely with Flutterwave</small></div></div><h2>'+(initialKind==="airtime"?"Airtime recharge":"Mobile Data") +'</h2><p class="muted">Enter the mobile number, confirm the network, then choose from the available options.</p><div id="vtCatalog">'+note("Loading live VTpass catalogue…")+'</div></section><section class="panel"><h2>Your recent orders</h2><div id="vtOrders">'+note("Loading order history…")+'</div></section>';
   const catalogBox=document.getElementById("vtCatalog"),ordersBox=document.getElementById("vtOrders");const outerServicePanel=catalogBox?.closest(".panel");if(outerServicePanel){const outerHeading=outerServicePanel.querySelector("h2"),outerDescription=outerServicePanel.querySelector("p.muted");if(outerHeading)outerHeading.hidden=true;if(outerDescription)outerDescription.hidden=true;}
   let products=[];
   let purchasesEnabled=false;
   let purchaseDisabledMessage="Purchases are paused until the live provider checks are complete.";
   let networkManuallySelected=false;
   let phoneDigitsLastSeen="";
   let pendingPhoneCheckout=false;
   let pendingPlanCheckout=false;
   let savedRecipients=[];
   let activePlanCategory="all";
    let planViewMode="grid";
   const invoke=async payload=>sb.functions.invoke("vtpass-services",{body:payload});
   const functionErrorMessage=async error=>{
     const fallback=String(error?.message||"The service could not complete the request. Please try again.");
     const context=error?.context;
     if(context&&typeof context.clone==="function"){
       try{
         const payload=await context.clone().json();
         const detail=payload?.message||payload?.error||payload?.details;
         if(detail)return String(detail);
       }catch(_){}
     }
     return fallback;
   };
   let naijaOneWalletBalance=null;
   const loadNaijaOneWallet=async()=>{
     if(memberRole!=="user")return;
     const wallet=await sb.from("naijaone_wallets").select("balance").eq("user_id",user.id).maybeSingle();
     naijaOneWalletBalance=!wallet.error&&wallet.data?Number(wallet.data.balance||0):null;
   };
   const walletStrip=()=>'<div class="vt-wallet-strip"><div><small>NAIJAONE MAIN WALLET</small><strong class="vt-wallet-balance">'+(naijaOneWalletBalance===null?'Balance unavailable':money(naijaOneWalletBalance))+'</strong><small>Purchases use this dedicated NaijaOne wallet. Your Tasker and Poster balance stays separate.</small></div><a href="naijaone-wallet.html">Add money</a></div>';

   const refreshSavedRecipients=async()=>{
     let rows=[];
     for(let from=0;;from+=1000){
       const page=await sb.from("airtime_data_saved_numbers").select("phone_number,network").eq("user_id",user.id).order("last_used_at",{ascending:false}).range(from,from+999);
       if(page.error)break;
       const batch=page.data||[];rows.push(...batch);
       if(batch.length<1000)break;
     }
     const uniqueSaved=new Map();
     rows.forEach(x=>{const phone=String(x.phone_number||"");if(/^0[789]\d{9}$/.test(phone)&&!uniqueSaved.has(phone))uniqueSaved.set(phone,{phone,network:x.network||""});});
     savedRecipients=[...uniqueSaved.values()];
     const savedBox=document.getElementById("vtSavedNumbers");
     if(savedBox){
       const logoForSaved=n=>{const k=String(n||"").toLowerCase();if(k.includes("mtn"))return ["MTN","https://upload.wikimedia.org/wikipedia/commons/2/29/MTN-Logo.png"];if(k.includes("airtel"))return ["Airtel","https://commons.wikimedia.org/wiki/Special:FilePath/Airtel_logo.svg"];if(k.includes("glo"))return ["Glo","https://digitalnigeria.gov.ng/public/digital/assets/img/sponsor/glo.png"];return ["9mobile","https://pmexpressng.com/wp-content/uploads/2025/08/T2-Mobilr.jpg"];};
       savedBox.innerHTML=savedRecipients.length?'<div class="vt-saved-head"><small>Saved numbers</small><b>'+savedRecipients.length+' saved</b></div><div class="vt-saved-list">'+savedRecipients.map(item=>{const logo=logoForSaved(item.network);return '<button type="button" class="vt-saved-number" data-phone="'+esc(item.phone)+'"><img src="'+logo[1]+'" alt="" onerror="this.hidden=true"><span>'+esc(item.phone)+'</span><small>'+esc(item.network||"Mobile")+'</small></button>';}).join("")+'</div>':'<small>Numbers you successfully buy for will be saved here.</small>';
       savedBox.querySelectorAll(".vt-saved-number").forEach(saved=>saved.addEventListener("click",()=>{const input=document.getElementById("vtPhone");if(input){input.value=saved.dataset.phone;input.dispatchEvent(new Event("input",{bubbles:true}));}}));
     }
   };

   const loadOrders=async()=>{
     let orderRows=[];
     for(let from=0;;from+=1000){
       const page=await sb.from("airtime_data_orders").select("id,phone_number,network,amount,status,created_at,order_type,product_name,request_id,wallet_refunded_at").eq("user_id",user.id).order("created_at",{ascending:false}).range(from,from+999);
       if(page.error){ordersBox.innerHTML=note(page.error.message,true);return}
       const batch=page.data||[];orderRows.push(...batch);if(batch.length<1000)break;
     }
     const q={data:orderRows};
     const completedByPhone=new Map();
     (q.data||[]).filter(x=>/^(successful|success|complete|completed|delivered|paid)$/i.test(String(x.status||""))).forEach(x=>{
       const phone=String(x.phone_number||"").replace(/\D/g,"");
       if(/^0[789]\d{9}$/.test(phone))completedByPhone.set(phone,{user_id:user.id,phone_number:phone,network:x.network||null,last_used_at:new Date().toISOString()});
     });
     if(completedByPhone.size)await sb.from("airtime_data_saved_numbers").upsert([...completedByPhone.values()],{onConflict:"user_id,phone_number"});
     await refreshSavedRecipients();
     ordersBox.innerHTML=list(q.data,x=>{
       const pending=/pending|processing/i.test(x.status||"")&&!x.wallet_refunded_at;
       return '<article class="item"><div><strong>'+esc(x.network||"Service")+' '+esc(x.order_type||"")+' · '+esc(x.phone_number)+'</strong><small>'+esc(x.product_name||"Airtime/Data")+' · '+date(x.created_at)+'</small></div><div><span class="pill '+pill(x.status)+'">'+esc(x.status)+'</span><small>'+money(x.amount)+'</small>'+(pending?'<button class="btn alt vt-requery" data-id="'+esc(x.id)+'">Check status</button>':x.wallet_refunded_at?'<small>Refunded</small>':"")+'</div></article>';
     },"No airtime or data orders yet.");
     ordersBox.querySelectorAll(".vt-requery").forEach(button=>button.addEventListener("click",async()=>{
       button.disabled=true;button.textContent="Checking…";
       const {data,error}=await invoke({action:"requery",order_id:button.dataset.id});
       if(error){button.disabled=false;button.textContent="Try again";alert(await functionErrorMessage(error));return}
       alert((data && data.message)||"Status updated.");loadOrders();
     }));
   };
   const dataGb=value=>{const s=String(value||"").toUpperCase();const match=s.match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/);if(!match)return 0;const n=Number(match[1]);return match[2]==="GB"?n:n/1024;};
   const dataRank=rows=>{const usable=rows.filter(p=>dataGb(p.data_size||p.name)>0&&Number(p.selling_price)>0&&!/(NIGHT|YOUTUBE|TIKTOK|TELEGRAM|INSTAGRAM|OPERA|WHATSAPP|SOCIAL|VOICE|TV VOD)/i.test(String(p.name||"")));return {cheapest:usable.slice().sort((a,b)=>Number(a.selling_price)-Number(b.selling_price))[0]?.id||null,best:usable.slice().sort((a,b)=>(dataGb(b.data_size||b.name)/Number(b.selling_price))-(dataGb(a.data_size||a.name)/Number(a.selling_price)))[0]?.id||null,biggest:usable.slice().sort((a,b)=>dataGb(b.data_size||b.name)-dataGb(a.data_size||a.name))[0]?.id||null};};
   const planCategory=p=>{
    const name=String(p.name||p.data_size||"").toLowerCase();
    const service=String(p.service_id||"").toLowerCase();
    // Night takes priority so all supplier-listed night and midnight bundles are grouped together.
    if(/night|midnight|11pm|12am|4am|5am|6am/.test(name))return "night";
    if(/xtra.?value|value.?plus/.test(name))return "xtravalue";
    if(/always.?on/.test(name))return "alwayson";
    if(/broadband|router|spectranet|smile/.test(name)||/spectranet/.test(service))return "broadband";
    if(/sme/.test(name)||service.includes("sme"))return "sme";
    if(/voice|call bundle|\\bminutes?\\b|\\bmins?\\b|\\bsecs?\\b/.test(name))return "combo";
    if(/social|whatsapp|instagram|tiktok|youtube|telegram|opera/.test(name))return "social";
    if(/daily|1 day|24 hour/.test(name))return "daily";
    if(/weekly|7 day|14 day/.test(name))return "weekly";
    if(/monthly|30 day|month/.test(name))return "monthly";
    if(/bonus|extra|xtra|double|special/.test(name))return "extra";
    return "other";
   };
const customerPlanPrice=p=>Math.round(Number(p && (p.provider_amount||p.selling_price)||0)*1.12*100)/100;
   const airtimeCustomerPrice=v=>Math.round(Number(v||0)*1.12*100)/100;
   // Customer-facing bundle names omit the provider's base price; the single displayed price is the all-in 12%-included amount.
   const customerPlanName=p=>String(p && (p.name||p.data_size)||"Available data bundle").replace(/\s*[-–—]?\s*(?:₦|N)\s*[\d,]+(?:\.\d+)?\s*(?:naira)?/gi,"").replace(/\s*[-–—]?\s*[\d,]+(?:\.\d+)?\s*naira/gi,"").replace(/\s{2,}/g," ").replace(/\s*[-–—]\s*$/g,"").trim();
   const planValidity=p=>{
     const name=String(p.name||p.data_size||"");
     const match=name.match(/(\d+\s*(?:hours?|hrs?|days?|weeks?|months?))/i);
     return match?match[1].replace(/\s+/g," "):"Validity as listed by provider";
   };
   const renderForm=()=>{
     const previousPhone=String(document.getElementById("vtPhone")?.value||"");
     const previousRecipientMode=String(document.getElementById("vtRecipientMode")?.value||"self");
     const kind=(document.getElementById("vtKind") || {}).value||initialKind;
     const introTitle=document.querySelector("#vtCatalog")?.closest(".panel")?.querySelector("h2");
     const introText=document.querySelector("#vtCatalog")?.closest(".panel")?.querySelector("p.muted");
     if(introTitle)introTitle.textContent=kind==="airtime"?"Airtime recharge":"Mobile data bundles";
     if(introText)introText.textContent=kind==="airtime"?"Choose your network, enter the amount and recharge your mobile line.":"Choose your network and data bundle, check the validity and continue to payment.";
     const networks=[...new Set(products.filter(p=>p.product_type===kind).map(p=>p.network))];
     const network=(document.getElementById("vtNetwork") || {}).value||networks[0]||"";
     const matching=products.filter(p=>p.product_type===kind&&p.network===network);
     const selected=(document.getElementById("vtPlan") || {}).value||"";
     const selectedProduct=selected?matching.find(p=>String(p.id)===String(selected))||null:null;
     const networkOptions=networks.map(n=>'<option value="'+esc(n)+'" '+(n===network?'selected':'')+'>'+esc(n)+'</option>').join("");
     const logoFor=n=>{const k=String(n||"").toLowerCase();if(k.includes("mtn"))return ["MTN","https://upload.wikimedia.org/wikipedia/commons/2/29/MTN-Logo.png","MTN Nigeria"];if(k.includes("airtel"))return ["Airtel","https://commons.wikimedia.org/wiki/Special:FilePath/Airtel_logo.svg","Airtel Nigeria"];if(k.includes("glo"))return ["Glo","https://digitalnigeria.gov.ng/public/digital/assets/img/sponsor/glo.png","Glo Nigeria"];if(k.includes("spectranet"))return ["Spectranet","https://cdn.brandfetch.io/idkbtEZDBJ/w/1395/h/569/theme/dark/logo.png?c=1bxid64Mup7aczewSAYMX&t=1764975037763","Spectranet"];if(k.includes("smile"))return ["Smile","https://global.ariseplay.com/amg/www.thisdaylive.com/uploads/Smile-1.png","Smile Communications"];return ["T2mobile","https://pmexpressng.com/wp-content/uploads/2025/08/T2-Mobilr.jpg","T2mobile (formerly 9mobile)"];};
     const networkCards=networks.map(n=>{const logo=logoFor(n);return '<button type="button" class="network-card '+(n===network?'selected':'')+'" data-network="'+esc(n)+'"><span class="network-mark network-logo-circle" aria-hidden="true"><img loading="lazy" decoding="async" src="'+logo[1]+'" alt="'+esc(logo[0])+' logo" onerror="this.hidden=true;this.parentElement.dataset.fallback=this.alt"></span><b>'+esc(n.toLowerCase().includes("9mobile")?"T2mobile (formerly 9mobile)":n)+'</b><small>'+logo[2]+'</small></button>'}).join("");
     const availablePlans=matching.filter(p=>kind==="data").slice().sort((a,b)=>Number(a.selling_price)-Number(b.selling_price));
     const planRanks=kind==="data"?dataRank(availablePlans):{cheapest:null,best:null,biggest:null};
     const planBadge=p=>p.id===planRanks.best?"BEST VALUE":p.id===planRanks.cheapest?"LOWEST PRICE":p.id===planRanks.biggest?"MOST DATA":"";

     const hotEligible=availablePlans.filter(p=>dataGb(p.data_size||p.name)>0&&!/(NIGHT|YOUTUBE|TIKTOK|TELEGRAM|INSTAGRAM|OPERA|WHATSAPP|SOCIAL|VOICE|TV VOD|ROUTER)/i.test(String(p.name||"")));
     const hotLow=hotEligible.slice().sort((a,b)=>Number(a.selling_price)-Number(b.selling_price))[0];
     const hotValue=hotEligible.slice().sort((a,b)=>(dataGb(b.data_size||b.name)/Number(b.selling_price))-(dataGb(a.data_size||a.name)/Number(a.selling_price)))[0];
     const hotPopular=hotEligible.filter(p=>/(1\s*GB|2\s*GB|3\s*GB|5\s*GB|10\s*GB)/i.test(String(p.data_size||p.name||""))).sort((a,b)=>dataGb(b.data_size||b.name)-dataGb(a.data_size||a.name))[0];
     const nightPick=availablePlans.filter(p=>planCategory(p)==="night").slice().sort((a,b)=>Number(a.selling_price)-Number(b.selling_price))[0];
     const hotPicks=[{p:hotLow,label:"LOW-COST DATA"},{p:hotValue,label:"BEST DATA VALUE"},{p:hotPopular,label:"POPULAR BUNDLE"},{p:nightPick,label:"NIGHT BUNDLE"}].filter((x,i,a)=>x.p&&a.findIndex(y=>String(y.p.id)===String(x.p.id))===i);
     const hotAirtime=[50,100,200,500,1000,2000];
     const hotNowHtml=kind==="data"&&hotPicks.length?'<section class="vt-hotnow"><div class="vt-hothead"><strong>🔥 Hot Now · Trending Data</strong><small>Popular live bundles</small></div><div class="vt-hotgrid">'+hotPicks.map(x=>'<button type="button" class="vt-hotpick" data-plan-id="'+esc(x.p.id)+'"><small>'+x.label+'</small><strong>'+esc(x.p.name)+'</strong><b>'+money(customerPlanPrice(x.p))+'</b></button>').join("")+'</div></section>':kind==="airtime"?'<section class="vt-airtime-topup"><h3>Top up</h3><div class="vt-airtime-amount-grid">'+hotAirtime.map(amount=>'<button type="button" class="vt-airtime-pick" data-amount="'+amount+'"><strong>'+money(amount)+'</strong><small>Pay '+money(airtimeCustomerPrice(amount))+'</small></button>').join("")+'</div></section>':'';
     const planOptions=availablePlans.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===(selectedProduct && selectedProduct.id)?'selected':'')+'>'+esc(customerPlanName(p))+' — '+money(customerPlanPrice(p))+(planBadge(p)?" · "+planBadge(p):"")+'</option>').join("");
     // Customer-facing categories stay simple; supplier-specific groups remain available under All and More.
     const hotPlanIds=new Set(hotPicks.map(x=>String(x.p.id)));
     const categories=[["all","All"],["hot","Hot"],["night","Extra Night"],["daily","Daily"],["weekly","Weekly"],["monthly","Monthly"],["xtravalue","XtraValue"],["social","Social"],["sme","SME"],["broadband","Broadband"],["alwayson","Always ON"],["combo","Combo"],["extra","More"]].filter(([key])=>key==="all"||(key==="hot"?hotPlanIds.size>0:key==="extra"?availablePlans.some(p=>!["night","daily","weekly","monthly","xtravalue","social","sme","broadband","alwayson","combo"].includes(planCategory(p))):availablePlans.some(p=>planCategory(p)===key)));
     if(!categories.some(([key])=>key===activePlanCategory))activePlanCategory="all";
     const visiblePlans=availablePlans.filter(p=>activePlanCategory==="all"||(activePlanCategory==="hot"&&hotPlanIds.has(String(p.id)))||(activePlanCategory==="extra"&&!["night","daily","weekly","monthly"].includes(planCategory(p)))||(planCategory(p)===activePlanCategory));
     const planCards=visiblePlans.map(p=>'<button type="button" class="vt-plan-card '+(String(p.id)===String(selectedProduct&&selectedProduct.id)?'selected':'')+'" data-plan-id="'+esc(p.id)+'"><span class="vt-plan-copy"><strong>'+esc(customerPlanName(p))+'</strong><small>'+esc(planCategory(p)==="night"?"Night data":/social|youtube|whatsapp|instagram|tiktok/i.test(String(p.name||""))?"Special-use data":"All-time data")+'</small></span><span class="vt-plan-meta"><span><small>Price</small><b>'+money(customerPlanPrice(p))+'</b></span><span><small>Validity</small><b>'+esc(planValidity(p))+'</b></span></span></button>').join("")||'<div class="empty">No bundles in this category for this network. Choose another category.</div>';
     const categoryTabs=categories.map(([key,label])=>'<button type="button" class="vt-category '+(activePlanCategory===key?'active':'')+'" data-category="'+key+'">'+label+'</button>').join("");
     const recommendedPlans=[{id:planRanks.cheapest,label:"Lowest price"},{id:planRanks.best,label:"Best data value"},{id:planRanks.biggest,label:"Most data"}].filter((x,i,a)=>x.id&&a.findIndex(y=>String(y.id)===String(x.id))===i).map(x=>{const p=availablePlans.find(z=>String(z.id)===String(x.id));return '<button type="button" class="vt-recommend" data-plan-id="'+esc(p.id)+'"><small>'+x.label+'</small><strong>'+esc(customerPlanName(p))+'</strong><b>'+money(customerPlanPrice(p))+'</b></button>'}).join("");
     catalogBox.innerHTML='<style>.vt-opay-head{display:flex;align-items:center;gap:12px;padding:2px 0 16px;border-bottom:1px solid #edf0ed;margin-bottom:14px}.vt-opay-back{width:38px;height:38px;border:1px solid #e5e9e5;border-radius:50%;display:grid;place-items:center;color:#17251b;text-decoration:none;font-size:22px;background:#fff}.vt-opay-head-main{flex:1}.vt-opay-head-main strong{display:block;font-size:19px;color:#17251b}.vt-opay-head a:last-child{font-size:13px;font-weight:700;color:#087b3b;text-decoration:none}.vt-opay-phone-label{display:flex;align-items:center;justify-content:space-between;margin:16px 0 7px}.vt-opay-phone-label label{font-weight:700;font-size:14px}.vt-contact-icon{border:0;background:transparent;color:#087b3b;font-size:20px;padding:5px 8px}.vt-opay-phone-row{display:flex;align-items:center;gap:9px;border:1px solid #dfe5df;border-radius:12px;padding:7px 10px;background:#fff;min-height:54px}.vt-inline-network-mark{width:34px;height:34px;flex:0 0 34px;border-radius:50%;background:#f4f7f4;display:grid;place-items:center;overflow:hidden}.vt-inline-network-mark img{width:100%;height:100%;object-fit:contain}.vt-inline-network-select{max-width:104px;border:0;background:transparent;font-weight:700;font-size:12px;padding:5px 0;color:#18231b;outline:none}.vt-phone-divider{height:28px;width:1px;background:#e4e8e4}.vt-opay-phone-row input{border:0!important;box-shadow:none!important;outline:none!important;min-width:0;flex:1;padding:8px 2px!important;margin:0!important}.vt-opay-phone-row:focus-within{border-color:#07863d;box-shadow:0 0 0 3px #07863d14}.vt-flow-step{display:none}.vt-data-plans-head{display:flex;align-items:center;justify-content:space-between;margin:22px 0 10px}.vt-data-plans-head h3{font-size:17px;margin:0}.vt-category-row{display:flex;gap:8px;overflow-x:auto;padding:3px 0 12px;scrollbar-width:none}.vt-category{white-space:nowrap;border:1px solid #e4e9e4;border-radius:22px;background:#f7f9f7;padding:9px 15px;font-weight:700;font-size:12px;color:#526056}.vt-category.active{background:#087b3b;color:#fff;border-color:#087b3b}.vt-plan-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.vt-plan-card{display:flex;flex-direction:column;align-items:stretch;text-align:left;gap:10px;padding:13px 11px;border:1px solid #e5eae5;border-radius:12px;background:#fff;color:#1b281f;min-width:0}.vt-plan-card.selected{border:2px solid #07863d;background:#f5fbf6;padding:12px 10px}.vt-plan-copy strong{font-size:15px;display:block;line-height:1.25}.vt-plan-copy small{display:block;color:#748077;margin-top:5px;font-size:11px}.vt-plan-meta{display:flex;flex-direction:column;gap:5px}.vt-plan-meta span{display:flex;justify-content:space-between;gap:5px;align-items:baseline}.vt-plan-meta small{font-size:10px;color:#7b867d}.vt-plan-meta b{font-size:13px}.vt-plan-list-detailed{grid-template-columns:repeat(2,minmax(0,1fr))}.vt-plan-list-detailed .vt-plan-card{padding:14px;gap:12px}.vt-plan-list-detailed .vt-plan-meta{flex-direction:row;justify-content:space-between}.vt-plan-preview{margin-top:14px;padding:13px;border-radius:12px;background:#f5f8f5;display:flex;justify-content:space-between;gap:10px}.vt-airtime-topup{margin:20px 0}.vt-airtime-topup h3{font-size:17px}.vt-airtime-amount-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.vt-airtime-pick{padding:14px 8px;border:1px solid #e5eae5;border-radius:12px;background:#fff;display:flex;flex-direction:column;gap:5px}.vt-airtime-pick strong{font-size:16px}.vt-airtime-pick small{font-size:10px;color:#758078}.vt-promo-strip{border-radius:13px;margin-bottom:16px}.vt-saved-list{display:flex;gap:8px;overflow-x:auto;padding:8px 0}@media(max-width:430px){.vt-plan-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.vt-plan-list-detailed{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.vt-inline-network-select{max-width:90px;font-size:11px}.vt-plan-card{padding:10px 7px;gap:7px}.vt-plan-copy strong{font-size:13px}.vt-plan-copy small{font-size:10px}.vt-plan-meta small{font-size:9px}.vt-plan-meta b{font-size:12px}.vt-plan-list-detailed .vt-plan-card{padding:11px 9px}}</style><div class="vt-opay-head"><a class="vt-opay-back" href="naijaone.html" aria-label="Back">‹</a><div class="vt-opay-head-main"><strong>'+(kind==="airtime"?"Airtime":"Mobile Data")+'</strong></div><a href="transactions.html">History</a></div><div class="vt-promo-strip"><div><strong>'+(kind==="airtime"?"Top up anytime, anywhere":"Find the data plan that fits you")+'</strong><small>NaijaOne · Fast, simple mobile services</small></div><span class="vt-promo-symbol">N₦</span></div><form id="vtPurchase"><input type="hidden" id="vtKind" name="kind" value="'+kind+'"><div class="vt-flow-step"><span>01</span><div><b>Mobile number</b><small>Enter the number you want to recharge</small></div></div><input type="hidden" id="vtRecipientMode" name="recipient_mode" value="other"><div class="vt-opay-phone-label"><label for="vtPhone">Mobile number</label><button type="button" class="vt-contact-icon" id="vtChooseContact" aria-label="Choose contact">▣</button></div><div class="vt-opay-phone-row"><span class="vt-inline-network-mark" id="vtInlineNetworkMark"></span><select class="vt-inline-network-select" id="vtNetwork" name="network" aria-label="Mobile network">'+networkOptions+'</select><span class="vt-phone-divider"></span><input id="vtPhone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" pattern="[0-9]{10,13}" minlength="10" maxlength="13" required placeholder="Enter mobile number"></div>'+(kind==="airtime"?hotNowHtml:"")+'<div id="vtSavedNumbers" class="vt-saved-numbers">'+(savedRecipients.length?'<small>Saved numbers</small><div class="vt-saved-list">'+savedRecipients.map(item=>'<button type="button" class="vt-saved-number" data-phone="'+esc(item.phone)+'"><span>'+esc(item.phone)+'</span><small>'+esc(item.network||"Mobile")+'</small></button>').join("")+'</div>':'<small>Numbers you successfully buy for will be saved here.</small>')+'</div><div id="vtNetworkHint" class="note">Enter a mobile number. We’ll suggest its network automatically; you can change it if the number has been ported.</div><div id="vtDetectedNetwork" class="vt-detected-network" aria-live="polite"></div><div class="vt-flow-step"><span>02</span><div><b>Network</b><small>We detect it from the number; change it if the line was ported</small></div></div>'+(kind==="data"?'<div class="vt-data-plans-head"><h3>Data Plans</h3><div class="vt-view-toggle"><button type="button" class="vt-view-btn '+(planViewMode==="grid"?"active":"")+'" data-view="grid" aria-label="Grid view">▦</button><button type="button" class="vt-view-btn '+(planViewMode==="list"?"active":"")+'" data-view="list" aria-label="Detailed view">▤</button></div></div><div class="vt-category-row">'+categoryTabs+'</div><div class="vt-plan-list '+(planViewMode==="list"?"vt-plan-list-detailed":"")+'">'+planCards+'</div><select class="vt-select" id="vtPlan" name="product_id" style="display:none">'+planOptions+'</select><div class="vt-plan-preview"><div><small>'+(selectedProduct?"Selected bundle":"No bundle selected")+'</small><br><strong>'+esc(selectedProduct?customerPlanName(selectedProduct):"Choose a data bundle") +'</strong><small>'+esc(selectedProduct?planValidity(selectedProduct):"Choose a provider-listed plan") +'</small></div><span><small>Total payable</small><br>'+money(selectedProduct?customerPlanPrice(selectedProduct):0)+'</span></div>':'<label>Airtime amount (₦50 – ₦50,000)</label><input id="vtAirtimeAmount" name="amount" type="number" min="50" max="50000" step="1" required placeholder="Enter amount"><div id="vtAirtimePrice" class="note">Enter an airtime amount to see the total payable. The recipient receives the full airtime amount.</div>')+'<button class="btn vt-buy" id="vtBuy" style="'+(kind==="data"?"display:none":"")+'" '+(purchasesEnabled?'':'disabled')+'>'+(purchasesEnabled?'Continue to payment':'Purchases temporarily disabled')+'</button>'+(purchasesEnabled?'':'<div class="vt-status">'+esc(purchaseDisabledMessage)+'</div>'+(memberRole==="user"&&naijaOneWalletBalance!==null&&naijaOneWalletBalance<=0?'<a class="btn alt" href="naijaone-wallet.html">Fund NaijaOne wallet</a>':''))+'<div id="vtResult"></div></form>';
     // Final OPay-reference layout overrides. These must come after the older legacy styles above.
     const naijaOneOpayExactStyle=document.createElement("style");
     naijaOneOpayExactStyle.textContent=`
       /* OPay-style Mobile Data screen: inline recipient row, tabs, compact bundle grid. */
       body:has(.vt-intro){background:#fff!important;color:#242a27!important}
       body:has(.vt-intro) .top,
       body:has(.vt-intro) main>.hero,
       body:has(.vt-intro) main .panel:has(#vtOrders){display:none!important}
       body:has(.vt-intro) main{max-width:560px!important;margin:0 auto!important;padding:12px 14px 26px!important;background:#fff!important}
       body:has(.vt-intro) main .panel:has(#vtCatalog){border:0!important;border-radius:0!important;padding:0!important;margin:0!important;box-shadow:none!important}
       body:has(.vt-intro) .vt-intro,
       body:has(.vt-intro) #vtCatalog .vt-flow-step,
       body:has(.vt-intro) #vtCatalog .vt-detected-network,
       body:has(.vt-intro) #vtCatalog .vt-network-heading,
       body:has(.vt-intro) #vtCatalog .network-grid,
       body:has(.vt-intro) #vtCatalog .vt-hotnow,
       body:has(.vt-intro) #vtCatalog .vt-plan-preview {display:none!important}
       body:has(.vt-intro) #vtCatalog .vt-promo-strip{margin:0 0 14px!important;min-height:78px!important;border-radius:13px!important}
       body:has(.vt-intro) #vtCatalog .vt-opay-head{padding:2px 0 12px!important;margin-bottom:12px!important}
       body:has(.vt-intro) #vtCatalog .vt-opay-phone-label{margin:12px 0 6px!important}
       body:has(.vt-intro) #vtCatalog .vt-opay-phone-row{min-height:54px!important;border:1px solid #e5e9e6!important;border-radius:12px!important;background:#fff!important}
       body:has(.vt-intro) #vtCatalog .vt-saved-numbers:has(.vt-saved-list:empty){display:none!important}
       body:has(.vt-intro) #vtCatalog .vt-data-plans-head{margin:18px 0 7px!important}
       body:has(.vt-intro) #vtCatalog .vt-category-row{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;gap:20px!important;padding:2px 1px 10px!important;border-bottom:1px solid #edf0ed!important;scrollbar-width:none!important}
       body:has(.vt-intro) #vtCatalog .vt-category{flex:none!important;border:0!important;border-radius:0!important;background:transparent!important;color:#858d88!important;padding:9px 2px!important;font-size:13px!important;font-weight:650!important;position:relative!important}
       body:has(.vt-intro) #vtCatalog .vt-category.active{color:#079b70!important;background:transparent!important;font-weight:900!important;box-shadow:none!important}
       body:has(.vt-intro) #vtCatalog .vt-category.active:after{content:""!important;position:absolute!important;left:15%!important;right:15%!important;bottom:1px!important;height:3px!important;border-radius:4px!important;background:#08a879!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-list:not(.vt-plan-list-detailed){display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;margin:10px 0 14px!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-list-detailed{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-card{display:flex!important;min-width:0!important;min-height:104px!important;flex-direction:column!important;align-items:flex-start!important;justify-content:space-between!important;gap:8px!important;padding:11px 9px!important;border:1px solid #edf0ee!important;border-radius:13px!important;background:#f8f9f8!important;box-shadow:none!important;text-align:left!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-card.selected{border:2px solid #09a879!important;background:#f2fcf8!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-copy{width:100%!important;min-width:0!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-copy strong{font-size:14px!important;line-height:1.3!important;font-weight:900!important;color:#252b27!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-copy small{font-size:10px!important;color:#747f79!important;margin-top:5px!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-meta{display:flex!important;width:100%!important;justify-content:space-between!important;gap:6px!important;padding-top:8px!important;border-top:1px solid #e8eeea!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-meta>span{display:flex!important;flex-direction:column!important;gap:2px!important;min-width:0!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-meta small{font-size:9px!important;color:#849089!important;margin:0!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-meta b{font-size:12px!important;color:#202923!important;white-space:normal!important;overflow-wrap:anywhere!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-list-detailed .vt-plan-card{min-height:158px!important;padding:12px!important;background:linear-gradient(#f7f8f8 0 65%,#dcfaef 65%)!important;border:0!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-list-detailed .vt-plan-copy strong{font-size:18px!important}
       body:has(.vt-intro) #vtCatalog .vt-plan-list-detailed .vt-plan-meta{border-top:1px solid #bdebd9!important}
       @media(max-width:360px){
         body:has(.vt-intro) #vtCatalog .vt-plan-list:not(.vt-plan-list-detailed){grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}
         body:has(.vt-intro) #vtCatalog .vt-plan-card{min-height:96px!important;padding:8px 6px!important}
         body:has(.vt-intro) #vtCatalog .vt-plan-copy strong{font-size:11px!important}
         body:has(.vt-intro) #vtCatalog .vt-plan-meta b{font-size:10px!important}
       }
     `;
     document.head.appendChild(naijaOneOpayExactStyle);
     const recipientMode=document.getElementById("vtRecipientMode");
     if(recipientMode)recipientMode.value=previousRecipientMode;
     const inlineMark=document.getElementById("vtInlineNetworkMark");if(inlineMark){const selectedLogo=logoFor(network);inlineMark.innerHTML='<img src="'+selectedLogo[1]+'" alt="'+esc(selectedLogo[0])+'" onerror="this.hidden=true">';}const chooseContact=document.getElementById("vtChooseContact");
     if(chooseContact)chooseContact.addEventListener("click",async()=>{
       if(!("contacts" in navigator)||typeof navigator.contacts.select!=="function"){
         const hint=document.getElementById("vtNetworkHint");if(hint)hint.textContent="Contact selection is not supported by this browser. Type the mobile number or choose a saved number.";return;
       }
       try{const contacts=await navigator.contacts.select(["name","tel"],{multiple:false});const number=contacts&&contacts[0]&&Array.isArray(contacts[0].tel)?contacts[0].tel[0]:"";if(number){const input=document.getElementById("vtPhone");if(input){input.value=String(number).replace(/[^0-9]/g,"").replace(/^234/,"0");input.dispatchEvent(new Event("input",{bubbles:true}));}}}
       catch(error){if(error&&error.name!=="AbortError"){const hint=document.getElementById("vtNetworkHint");if(hint)hint.textContent="Could not open contacts. Enter the mobile number manually.";}}
     });
     const newPhoneInput=document.getElementById("vtPhone");
     if(newPhoneInput&&previousPhone)newPhoneInput.value=previousPhone;
     catalogBox.querySelectorAll(".vt-saved-number").forEach(saved=>saved.addEventListener("click",()=>{const input=document.getElementById("vtPhone");if(input){input.value=saved.dataset.phone;input.dispatchEvent(new Event("input",{bubbles:true}));}}));
     const airtimeAmountInput=document.getElementById("vtAirtimeAmount");
     if(airtimeAmountInput)airtimeAmountInput.addEventListener("input",()=>{const face=Number(airtimeAmountInput.value||0),price=airtimeCustomerPrice(face),node=document.getElementById("vtAirtimePrice");if(node)node.textContent=face>=50&&face<=50000?"Total price: "+money(price):"Enter an airtime amount to see the total payable. The recipient receives the full airtime amount.";});
     document.getElementById("vtKind").addEventListener("change",renderForm);catalogBox.querySelectorAll("[data-kind]").forEach(b=>b.addEventListener("click",()=>{document.getElementById("vtKind").value=b.dataset.kind;activePlanCategory="all";renderForm()}));catalogBox.querySelectorAll("[data-recipient-mode]").forEach(b=>b.addEventListener("click",()=>{document.getElementById("vtRecipientMode").value=b.dataset.recipientMode;renderForm()}));const planSearch=document.getElementById("vtPlanSearch");if(planSearch)planSearch.addEventListener("input",()=>{const q=planSearch.value.trim().toLowerCase();catalogBox.querySelectorAll(".vt-plan-card").forEach(card=>{card.hidden=q&&!card.textContent.toLowerCase().includes(q)});});
     document.getElementById("vtNetwork").addEventListener("change",()=>{networkManuallySelected=true;renderForm()});
     catalogBox.querySelectorAll(".network-card").forEach(card=>card.addEventListener("click",()=>{networkManuallySelected=true;document.getElementById("vtNetwork").value=card.dataset.network;renderForm();if(pendingPhoneCheckout)continueAfterSelection()}));
     if(document.getElementById("vtPlan"))document.getElementById("vtPlan").addEventListener("change",renderForm);
     catalogBox.querySelectorAll(".vt-category").forEach(tab=>tab.addEventListener("click",()=>{activePlanCategory=tab.dataset.category;renderForm()}));
      catalogBox.querySelectorAll(".vt-view-btn").forEach(btn=>btn.addEventListener("click",()=>{planViewMode=btn.dataset.view==="list"?"list":"grid";renderForm()}));
     const continueAfterSelection=()=>{
       const phone=document.getElementById("vtPhone");
       const digits=String(phone?.value||"").replace(/\D/g,"");
       const normalized=digits.startsWith("234")?"0"+digits.slice(3):(digits.length===10?"0"+digits:digits);
       if(!/^0[789]\d{9}$/.test(normalized)){
         const hint=document.getElementById("vtNetworkHint");
         if(hint)hint.textContent="Enter a valid phone number first. Then tap your bundle to continue.";
         pendingPhoneCheckout=true;
         return;
       }
       pendingPhoneCheckout=false;
       const form=document.getElementById("vtPurchase");
       if(form)form.requestSubmit();
     };
     catalogBox.querySelectorAll(".vt-plan-card,.vt-recommend,.vt-hotpick[data-plan-id]").forEach(card=>card.addEventListener("click",()=>{
       const plan=document.getElementById("vtPlan");if(plan)plan.value=card.dataset.planId;
       pendingPlanCheckout=true;
       const phone=document.getElementById("vtPhone");
       const digits=String(phone?.value||"").replace(/\D/g,"");
       const normalized=digits.startsWith("234")?"0"+digits.slice(3):(digits.length===10?"0"+digits:digits);
       if(/^0[789]\d{9}$/.test(normalized)){
         pendingPlanCheckout=false;
         document.getElementById("vtPurchase")?.requestSubmit();
       }else{
         renderForm();
         const restored=document.getElementById("vtPhone");
         const hint=document.getElementById("vtNetworkHint");
         if(hint)hint.textContent="Enter your mobile number to continue directly to payment.";
         restored?.focus();
       }
     }));
     catalogBox.querySelectorAll(".vt-airtime-pick").forEach(card=>card.addEventListener("click",()=>{const amount=document.querySelector('#vtPurchase [name="amount"]');if(amount){amount.value=card.dataset.amount;amount.dispatchEvent(new Event("input",{bubbles:true}));amount.focus()}}));
     const phoneInput=document.getElementById("vtPhone");
     if(phoneInput)phoneInput.addEventListener("input",()=>{
       const raw=phoneInput.value;
       const digits=raw.replace(/\D/g,"").slice(0,13);
       if(phoneInput.value!==digits)phoneInput.value=digits;
       if(digits!==phoneDigitsLastSeen){networkManuallySelected=false;phoneDigitsLastSeen=digits;}
       let national=digits;
       if(national.startsWith("234"))national="0"+national.slice(3);
       else if(national.length===10)national="0"+national;
       if(national.length!==11||!/^0[789]\d{9}$/.test(national)){
         const detectedBadge=document.getElementById("vtDetectedNetwork");if(detectedBadge)detectedBadge.innerHTML="";
         const hint=document.getElementById("vtNetworkHint");
         if(hint&&digits.length>=10)hint.textContent="Check the phone number. Enter 08012345678 or 2348012345678 using digits only.";
         return;
       }
       if(networkManuallySelected&&pendingPhoneCheckout){pendingPhoneCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();return;}
       const prefix=national.slice(0,4);
       const prefixMap={
         "mtn":["0703","0704","0706","0803","0806","0810","0813","0814","0816","0903","0906","0913","0916"],
         "airtel":["0701","0708","0802","0808","0812","0901","0902","0907","0912"],
         "glo":["0705","0805","0807","0811","0815","0905","0915"],
         "9mobile":["0809","0817","0818","0908","0909"]
       };
       const detectedKey=Object.keys(prefixMap).find(key=>prefixMap[key].includes(prefix));
       if(networkManuallySelected){
         const hint=document.getElementById("vtNetworkHint");
         if(hint)hint.textContent="Your selected network is "+(document.getElementById("vtNetwork")?.value||"")+"; prefix detection is only a suggestion for ported numbers.";
         if(pendingPlanCheckout){pendingPlanCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();}
         return;
       }
       const detectedBadge=document.getElementById("vtDetectedNetwork");
       const brandFor=key=>key==="mtn"?["MTN","https://upload.wikimedia.org/wikipedia/commons/2/29/MTN-Logo.png"]:key==="airtel"?["Airtel","https://commons.wikimedia.org/wiki/Special:FilePath/Airtel_logo.svg"]:key==="glo"?["Glo","https://digitalnigeria.gov.ng/public/digital/assets/img/sponsor/glo.png"]:["T2mobile","https://pmexpressng.com/wp-content/uploads/2025/08/T2-Mobilr.jpg"];
       if(detectedBadge)detectedBadge.innerHTML=detectedKey?'<span class="network-mark network-logo-circle"><img src="'+brandFor(detectedKey)[1]+'" alt="'+brandFor(detectedKey)[0]+' logo" onerror="this.hidden=true;this.parentElement.dataset.fallback=this.alt"></span><span>'+brandFor(detectedKey)[0]+' detected from number prefix</span>':'';
       if(!detectedKey){
         const hint=document.getElementById("vtNetworkHint");
         if(hint)hint.textContent="We could not identify this number's original network from its prefix. Please select the correct network manually; ported numbers may differ.";
         return;
       }
       const matchedNetwork=networks.find(n=>String(n).toLowerCase().includes(detectedKey));
       const selector=document.getElementById("vtNetwork");
       if(!matchedNetwork||!selector){if(pendingPlanCheckout){pendingPlanCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();}return;}
       if(selector.value===matchedNetwork){if(pendingPlanCheckout){pendingPlanCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();}return;}
       const currentPhone=phoneInput.value;
       selector.value=matchedNetwork;
       const hint=document.getElementById("vtNetworkHint");
       if(hint)hint.textContent="Network suggestion: "+matchedNetwork+". If this number has been moved to another network, choose the correct network below.";
       renderForm();
       const restored=document.getElementById("vtPhone");
       if(restored){restored.value=currentPhone;restored.focus();restored.setSelectionRange(currentPhone.length,currentPhone.length);}
       const refreshedBadge=document.getElementById("vtDetectedNetwork");
       const refreshedBrand=brandFor(detectedKey);
       if(refreshedBadge)refreshedBadge.innerHTML='<span class="network-mark network-logo-circle"><img src="'+refreshedBrand[1]+'" alt="'+refreshedBrand[0]+' logo" onerror="this.hidden=true;this.parentElement.dataset.fallback=this.alt"></span><span>'+refreshedBrand[0]+' detected from number prefix</span>';
       if(pendingPlanCheckout){pendingPlanCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();}
       else if(pendingPhoneCheckout){pendingPhoneCheckout=false;document.getElementById("vtPurchase")?.requestSubmit();}
     });
     let naijaOneDataReviewApproved=false;
     document.getElementById("vtPurchase").onsubmit=async e=>{
       e.preventDefault();
       const form=e.currentTarget,fd=new FormData(form),button=document.getElementById("vtBuy");
       const orderKind=String(fd.get("kind")),enteredPhone=String(fd.get("phone")).replace(/\D/g,"");
       const phone=enteredPhone.startsWith("234")?"0"+enteredPhone.slice(3):(enteredPhone.length===10?"0"+enteredPhone:enteredPhone);
       if(!/^0[789]\d{9}$/.test(phone)){document.getElementById("vtResult").innerHTML=note("Enter a valid Nigerian mobile number.",true);document.getElementById("vtPhone").focus();return;}
       const network=String(fd.get("network")||"");
       const chosen=orderKind==="data"?products.find(p=>String(p.id)===String(fd.get("product_id"))):products.find(p=>p.product_type==="airtime"&&p.network===network);
       if(!chosen){document.getElementById("vtResult").innerHTML=note("This network is not available for purchase right now.",true);return;}
       const face=Number(fd.get("amount")||0);
       if(orderKind==="airtime"&&(!Number.isFinite(face)||face<50||face>50000)){document.getElementById("vtResult").innerHTML=note("Enter an airtime amount between ₦50 and ₦50,000.",true);document.getElementById("vtAirtimeAmount").focus();return;}
       const displayedTotal=orderKind==="airtime"?airtimeCustomerPrice(face):customerPlanPrice(chosen);
       const deliveredLabel=orderKind==="airtime"?money(face)+" airtime":String(chosen.name||"selected data bundle");
       if(orderKind==="data"&&!naijaOneDataReviewApproved){
         const oldReview=document.getElementById("naijaOneDataReviewSheet");if(oldReview)oldReview.remove();
         const review=document.createElement("div");review.id="naijaOneDataReviewSheet";
         review.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(8,22,14,.56);display:flex;align-items:flex-end;justify-content:center;padding:0";
         review.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="naijaOneReviewTitle" style="width:min(100%,520px);max-height:88vh;overflow:auto;background:#fff;border-radius:22px 22px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -12px 40px #0003;color:#173326;font-family:system-ui,Arial,sans-serif"><div style="width:42px;height:4px;border-radius:8px;background:#dce6df;margin:0 auto 17px"></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 id="naijaOneReviewTitle" style="font-size:19px;margin:0;font-weight:900">Review data purchase</h2><button type="button" id="naijaOneReviewClose" aria-label="Close" style="border:0;background:#f0f4f1;border-radius:50%;width:35px;height:35px;font-size:21px">×</button></div><p style="font-size:12px;color:#718076;margin:7px 0 17px">Check the recipient and bundle before continuing to payment.</p><div style="padding:15px;border:1px solid #e3ece6;border-radius:15px;background:#f8fbf9"><div style="font-size:10px;color:#78877e;font-weight:800">NETWORK</div><div style="font-size:14px;font-weight:900;margin:3px 0 13px">'+esc(network)+'</div><div style="font-size:10px;color:#78877e;font-weight:800">RECIPIENT NUMBER</div><div style="font-size:16px;font-weight:900;letter-spacing:.3px;margin:3px 0 13px">'+esc(phone)+'</div><div style="font-size:10px;color:#78877e;font-weight:800">SELECTED BUNDLE</div><div style="font-size:14px;font-weight:850;line-height:1.4;margin:3px 0 13px">'+esc(deliveredLabel)+'</div><div style="border-top:1px solid #e2eae4;padding-top:12px;display:flex;justify-content:space-between;align-items:center"><span style="font-size:12px;color:#66776c;font-weight:800">Total to pay</span><strong style="font-size:21px;color:#087f55">'+esc(money(displayedTotal))+'</strong></div></div><p style="font-size:11px;color:#7b8980;line-height:1.5;margin:13px 2px">Your available NaijaOne wallet balance will be used when sufficient; otherwise the existing secure Flutterwave checkout will open.</p><p role="status" style="padding:10px 12px;border-radius:11px;background:#fff6df;color:#765300;font-size:12px;font-weight:800">Purchases only continue when the live VTpass catalogue is available. If it is paused, no payment will be taken.</p><button type="button" id="naijaOneReviewContinue" style="width:100%;min-height:50px;border:0;border-radius:13px;background:#078653;color:white;font-size:14px;font-weight:900">Continue to payment</button></section>';
         document.body.appendChild(review);
         const closeReview=()=>review.remove();
         review.addEventListener("click",ev=>{if(ev.target===review)closeReview()});
         review.querySelector("#naijaOneReviewClose").addEventListener("click",closeReview);
         review.querySelector("#naijaOneReviewContinue").addEventListener("click",()=>{if(!purchasesEnabled){const hint=document.getElementById("vtNetworkHint");if(hint)hint.textContent=purchaseDisabledMessage||"Purchases are temporarily unavailable.";return;}naijaOneDataReviewApproved=true;closeReview();form.requestSubmit()});
         return;
       }
       if(orderKind==="data")naijaOneDataReviewApproved=false;
       button.disabled=true;
       const useWallet=memberRole==="user"&&Number.isFinite(naijaOneWalletBalance)&&naijaOneWalletBalance>=displayedTotal;
       button.textContent=useWallet?"Processing wallet payment…":"Opening Flutterwave…";
       if(useWallet){
         const {data:paid,error:walletError}=await invoke({action:"purchase",order_type:orderKind,product_id:chosen.id,phone,...(orderKind==="airtime"?{amount:face}:{})});
         if(walletError||!paid?.ok){
           const detail=walletError?await functionErrorMessage(walletError):String(paid?.message||"Wallet payment could not be completed.");
           document.getElementById("vtResult").innerHTML=note(detail,true);
           button.disabled=false;button.textContent="Continue to payment";
           await loadNaijaOneWallet();return;
         }
         document.getElementById("vtResult").innerHTML=note(paid.message||"Wallet payment submitted. Your airtime/data delivery is being confirmed.");
         await loadNaijaOneWallet();await loadOrders();
         renderForm();
         button.disabled=false;button.textContent="Continue to payment";
         return;
       }
       const {data,error}=await sb.functions.invoke("airtime-data-payments",{body:{
         action:"initiate",order_type:orderKind,product_id:chosen.id,phone,
         ...(orderKind==="airtime"?{amount:face}:{}),redirect_url:window.location.href
       }});
       if(error||!data?.success||!data?.payment_url){
         const detail=error?await functionErrorMessage(error):String(data?.error||"Flutterwave could not start payment. Please try again.");
         document.getElementById("vtResult").innerHTML=note(detail,true);
         button.disabled=false;button.textContent="Continue to payment";
         return;
       }
       button.textContent="Redirecting to payment…";
       window.location.assign(data.payment_url);
     };
   };
   await loadNaijaOneWallet();
   await refreshSavedRecipients();
   const {data,error}=await invoke({action:"catalog"});
   if(error){const detail=await functionErrorMessage(error);catalogBox.innerHTML=note(memberRole==="user"?"Airtime and data are temporarily unavailable. Your wallet has not been charged. "+detail:"Could not load VTpass catalogue: "+detail,true);await loadOrders();return}
   if(!(data && data.ok)){catalogBox.innerHTML=note(memberRole==="user"?"Airtime and data are temporarily unavailable. Your wallet has not been charged. Please try again later.":((data && data.message)||"VTpass catalogue is not available."),true);await loadOrders();return}
   products=data.products||[];
   const kindSelect=document.getElementById("vtKind");
   if(kindSelect&&["airtime","data"].includes(initialKind))kindSelect.value=initialKind;
   // Cached plans are browse-only until a live provider refresh succeeds.
    purchasesEnabled=data.purchases_enabled===true && data.catalogue_stale!==true;
    if(data.purchases_enabled!==true || data.catalogue_stale===true)purchaseDisabledMessage="Purchases are paused until VTpass confirms a fresh production catalogue and all required networks.";
    else if(memberRole==="user" && !(Number(naijaOneWalletBalance)>0))purchaseDisabledMessage="Your NaijaOne wallet has no spendable balance. Fund your wallet to continue.";
   if(!products.length){catalogBox.innerHTML=note("No products are currently available from VTpass.",true)}
   else renderForm();
   if(data.catalogue_stale===true)catalogBox.insertAdjacentHTML("afterbegin",note("Showing saved plans because the live VTpass catalogue could not be refreshed. Purchases are paused until a fresh catalogue is available."));
   else if((data.warnings && data.warnings.length))catalogBox.insertAdjacentHTML("beforeend",note("Some network catalogues could not refresh: "+data.warnings.join(", ")));
   const returnParams=new URLSearchParams(window.location.search);
   const returnRef=returnParams.get("tx_ref")||"";
   if(returnRef.startsWith("NT-AD-")){
     const returnTx=returnParams.get("transaction_id")||"";
     catalogBox.insertAdjacentHTML("afterbegin",note("Verifying your Flutterwave payment and processing delivery…"));
     const {data:verified,error:verifyError}=await sb.functions.invoke("airtime-data-payments",{body:{action:"verify",tx_ref:returnRef,transaction_id:returnTx}});
     const message=verifyError?await functionErrorMessage(verifyError):String(verified?.message||verified?.error||"Payment status is being checked.");
     catalogBox.insertAdjacentHTML("afterbegin",note(message,!!verifyError||verified?.success===false));
     for(const key of ["tx_ref","transaction_id","status","flw_ref"])returnParams.delete(key);
     const cleanUrl=window.location.pathname+(returnParams.toString()?"?"+returnParams.toString():"")+window.location.hash;
     window.history.replaceState({},document.title,cleanUrl);
   }
   await loadOrders();
   return;
 }

 if(moduleName==="ai-care"){
 const feature=await sb.from("platform_settings").select("ai_care_enabled").eq("id",1).maybeSingle();
 if(feature.error){app.innerHTML='<section class="panel">'+note(feature.error.message,true)+'</section>';return}
 if(!feature.data||feature.data.ai_care_enabled!==true){
   app.innerHTML='<section class="panel"><h2>Care inbox unavailable</h2>'+note("The Care Inbox is currently disabled by NAIJA TASK administrators.")+'<a class="btn alt" href="support-centre.html">Contact Support</a></section>';
   return;
 }
 const q=await sb.from("ai_care_threads").select("id,title,status,created_at,updated_at").eq("user_id",user.id).order("updated_at",{ascending:false}).limit(30);
 if(q.error){app.innerHTML='<section class="panel">'+note(q.error.message,true)+'</section>';return}
 let activeThread=((q.data||[])[0] && (q.data||[])[0].id)||null;
 const threadRows=(q.data||[]).map(x=>'<button type="button" class="item care-thread" data-id="'+esc(x.id)+'" style="width:100%;text-align:left;background:white"><span><strong>'+esc(x.title||"Care request")+'</strong><small>'+date(x.updated_at||x.created_at)+'</small></span><span class="pill '+pill(x.status)+'">'+esc(x.status||"OPEN")+'</span></button>').join("")||'<div class="empty">No conversations yet. Start one when you need help.</div>';
 app.innerHTML='<section class="panel"><h2>NAIJA TASK Care Inbox</h2><p class="muted">Send a message to the support team and continue the conversation here. This is a human-reviewed inbox, not an automated AI diagnosis or emergency service.</p><form id="care"><label>Topic</label><input name="title" required maxlength="120" placeholder="What do you need help with?"><label>Message</label><textarea name="message" required maxlength="3000" placeholder="Explain what happened. Do not share passwords, PINs or OTPs."></textarea><button class="btn">Start conversation</button></form><div id="result"></div></section><section class="panel"><h2>Your conversations</h2><div id="careThreads">'+threadRows+'</div></section><section class="panel" id="careConversation"><h2 id="careTitle">Select a conversation</h2><div id="careMessages" class="muted">Your messages and support replies will appear here.</div><form id="careReply" hidden><label>Reply</label><textarea name="message" required maxlength="3000" placeholder="Write a follow-up message"></textarea><button class="btn">Send reply</button></form><div id="replyResult"></div></section>';
 const threadsBox=document.getElementById("careThreads");
 async function openThread(id){
   activeThread=id;
   const thread=(q.data||[]).find(x=>String(x.id)===String(id));
   document.getElementById("careTitle").textContent=(thread && thread.title)||"Care conversation";
   const box=document.getElementById("careMessages");
   box.textContent="Loading conversation…";
   const r=await sb.from("ai_care_messages").select("id,sender_type,message,created_at").eq("thread_id",id).order("created_at",{ascending:true}).limit(100);
   if(r.error){box.innerHTML=note(r.error.message,true);return}
   box.innerHTML=(r.data||[]).map(x=>'<article class="item"><div><strong>'+esc(String(x.sender_type||"support").toLowerCase()==="user"?"You":"NAIJA TASK Support")+'</strong><small>'+esc(x.message)+'</small><small>'+date(x.created_at)+'</small></div></article>').join("")||'<div class="empty">No messages in this conversation yet.</div>';
   const status=String((thread && thread.status)||"OPEN").toUpperCase();
   document.getElementById("careReply").hidden=/CLOSED|RESOLVED|REJECTED/.test(status);
   threadsBox.querySelectorAll(".care-thread").forEach(b=>b.classList.toggle("active",String(b.dataset.id)===String(id)));
 }
 threadsBox.addEventListener("click",e=>{
   const b=e.target.closest(".care-thread");
   if(b)openThread(b.dataset.id);
 });
 document.getElementById("care").onsubmit=async e=>{
   e.preventDefault();
   const form=e.currentTarget,fd=new FormData(form),button=form.querySelector("button");
   button.disabled=true;
   const title=String(fd.get("title")).trim(),message=String(fd.get("message")).trim();
   const a=await sb.from("ai_care_threads").insert({user_id:user.id,title}).select("id").single();
   if(a.error){document.getElementById("result").innerHTML=note(a.error.message,true);button.disabled=false;return}
   const z=await sb.from("ai_care_messages").insert({thread_id:a.data.id,user_id:user.id,sender_type:"user",message});
   if(z.error){document.getElementById("result").innerHTML=note(z.error.message,true);button.disabled=false;return}
   form.reset();document.getElementById("result").innerHTML=note("Conversation created. You can continue it below.");
   start();
 };
 document.getElementById("careReply").onsubmit=async e=>{
   e.preventDefault();
   if(!activeThread)return;
   const form=e.currentTarget,fd=new FormData(form),button=form.querySelector("button");
   button.disabled=true;
   const {error}=await sb.from("ai_care_messages").insert({thread_id:activeThread,user_id:user.id,sender_type:"user",message:String(fd.get("message")).trim()});
   if(error){document.getElementById("replyResult").innerHTML=note(error.message,true);button.disabled=false;return}
   form.reset();document.getElementById("replyResult").innerHTML=note("Reply sent.");button.disabled=false;openThread(activeThread);
 };
 if(activeThread)await openThread(activeThread);
 return;
 }
 if(moduleName==="security"){
 app.innerHTML=`<section class="panel"><h2>Account safety status</h2><div id="trustStatus" class="muted">Checking your account status…</div><div id="trustWarnings"></div><p class="muted" style="margin-top:10px">Temporary restrictions expire automatically. If you believe a decision is wrong, submit an appeal for review.</p><a class="btn alt" href="appeals.html">Open Appeals Centre</a> <a class="btn alt" href="support-centre.html">Contact Support</a></section><section class="panel"><h2>Change password</h2><p class="muted">Use a unique password with at least 8 characters. Never share it or your one-time code.</p><form id="pw"><label>New password</label><input type="password" name="p" minlength="8" required><label>Confirm password</label><input type="password" name="c" minlength="8" required><button class="btn">Update password</button></form><div id="result"></div></section><section class="panel"><h2>Safety checklist</h2><p>• Use a unique password.</p><p>• Sign out on shared devices.</p><p>• Never share OTPs or PINs.</p><a class="btn alt" href="profile.html">Open profile</a> <a class="btn alt" href="support-centre.html">Report a concern</a></section>`;
 const safety=await sb.rpc("get_my_trust_safety_status");
 const statusBox=document.getElementById("trustStatus"),warningsBox=document.getElementById("trustWarnings");
 if(safety.error){statusBox.innerHTML=note("Your safety status could not be loaded. Please refresh or contact support.",true)}
 else{
  const st=safety.data?.status||{},flags=[];
  if(st.is_banned)flags.push('<span class="pill bad">Banned</span> '+esc(st.ban_reason||"Account access restricted."));
  if(st.is_suspended)flags.push('<span class="pill bad">Suspended</span> '+esc(st.suspension_reason||"Temporary suspension.")+(st.suspended_until?' — until '+esc(date(st.suspended_until)):""));
  if(st.is_restricted)flags.push('<span class="pill">Restricted</span> '+esc(st.restriction_reason||"Some account actions are temporarily restricted.")+(st.restricted_until?' — until '+esc(date(st.restricted_until)):""));
  statusBox.innerHTML=flags.length?flags.map(x=>'<div class="note" style="margin:8px 0">'+x+'</div>').join(""):'<div class="note">Your account currently has no active safety restrictions.</div>';
  const ws=Array.isArray(safety.data?.warnings)?safety.data.warnings:[];
  warningsBox.innerHTML=ws.length?'<h3 style="font-size:14px;margin:16px 0 8px">Account notices</h3>'+ws.map(w=>'<div class="item"><div><strong>'+esc(w.warning_type||"Account notice")+'</strong><small>'+esc(w.message||"")+'</small><small>'+esc(date(w.created_at))+'</small></div><span class="pill '+(w.acknowledged?'good':'wait')+'">'+(w.acknowledged?'Seen':'Notice')+'</span></div>').join(""):'<p class="muted" style="margin-top:12px">No account notices at this time.</p>';
 }
 document.getElementById("pw").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),p=String(fd.get("p")),b=form.querySelector("button");if(p!==String(fd.get("c"))){document.getElementById("result").innerHTML=note("Passwords do not match.",true);return}b.disabled=true;const {error}=await sb.auth.updateUser({password:p});document.getElementById("result").innerHTML=error?note(error.message,true):note("Password updated successfully.");if(!error)form.reset();b.disabled=false};return;
 }
 const pages={
 more:[
  {title:"Earn & Manage Tasks",items:[["▤","Find Tasks","task.html"],["⌖","My Task Activity","applied-jobs.html"],["▧","My Submitted Proofs","proofs.html"],["✓","Approved Tasks","approved.html"],["↻","Needs Attention","retry.html"],["↗","My Referrals","referrals.html"]]},
  {title:"Wallet & Spending",items:[["▣","My Wallet","wallet.html"],["▣","Withdraw Money","withdrawal.html"],["▤","Transaction History","transactions.html"],["▣","Airtime & Data","airtime-data.html"],["▤","Marketplace","marketplace.html"]]},
  {title:"Community & Entertainment",items:[["▣","Naija Games","naija-games.html"],["◎","Brain Battle","arena.html"],["✦","Naija Star Life","starlife.html"],["◎","Naija Star Life 3D","starlife-3d.html"],["✉","Private Chat","private-chat.html"],["◎","Community","community.html"],["▤","Announcements","announcements.html"],["◉","Notifications","notifications.html"],["⚙","Notification Settings","notification-settings.html"]]},
  {title:"Account & Help",items:[["○","My Profile","profile.html"],["▣","Account Activation","activation.html"],["◆","VIP Membership","vip.html"],["▣","Security","security.html"],["§","Appeals","appeals.html"],["AI","Help Assistant","ai-assistant.html"],["●","AI Care","ai-care.html"],["◖","Support Centre","support-centre.html"],["?","How It Works","how-it-works.html"],["i","About NAIJA TASK","about-us.html"],["▤","FAQs","faq.html"]]}
 ],
 promote:[["↗","Advertising centre","ads.html"],["▤","Transactions","transactions.html"],["◖","Contact support","support-centre.html"]],
 arena:[["◎","Brain Battle","brain-battle.html"],["↗","Naija Dash / Match / Fighter","naija-games.html"]],
 community:[["✉","Private Chat","private-chat.html"],["▤","Announcements","announcements.html"],["◖","Community support","support-centre.html"]],
 "ai-assistant":[["●","AI Care inbox","ai-care.html"],["◖","Support Centre","support-centre.html"],["▤","My task activity","applied-jobs.html"]]
 };
 if(moduleName==="ai-assistant"){
 const faq=[
 ["How do I earn on NAIJA TASK?","Open Find Tasks, read the task instructions, complete the task and submit genuine proof."],
 ["When is a task reward credited?","A task reward is credited after the submission has been reviewed and approved."],
 ["How do I withdraw money?","Open Wallet, choose Withdraw, verify your bank account and submit an amount within your available balance."],
 ["Why did my withdrawal fail?","Check that your available balance covers the amount and that your bank account was verified. Contact Support if the dashboard balance looks incorrect."],
 ["How do I track submitted tasks?","Open My Task Activity to see submission status, review dates and any rejection reason."],
 ["How do I contact support?","Open Support Centre and submit a request. Never send your password, PIN or OTP."],
 ["Can I buy airtime or data now?","The Airtime & Data page currently shows the live catalogue, but purchases are temporarily disabled while VTpass live credentials and service settings are verified. No wallet debit is made while purchases are disabled."]
 ];
 app.innerHTML='<section class="panel"><h2>Search help articles</h2><p class="muted">Find quick answers about earning, withdrawals and your account.</p><input id="helpSearch" type="search" placeholder="Search wallet, task, withdrawal…"><div id="helpResults"></div></section><section class="panel"><h2>Need more help?</h2><div class="links"><a class="link" href="support-centre.html">◖ Contact support</a><a class="link" href="ai-care.html">● Care inbox</a></div></section>';
 const drawHelp=term=>{const matches=faq.filter(x=>(x[0]+" "+x[1]).toLowerCase().includes(term.toLowerCase()));document.getElementById("helpResults").innerHTML=matches.length?matches.map(x=>'<article class="item"><div><strong>'+esc(x[0])+'</strong><small>'+esc(x[1])+'</small></div></article>').join(""):'<div class="empty">No matching help article. Try another word.</div>'};
 document.getElementById("helpSearch").addEventListener("input",e=>drawHelp(e.target.value));drawHelp("");return;
 }
 const items=pages[moduleName]||pages.more;
 if(moduleName==="arena"){
  app.innerHTML='<section class="panel arena-hero"><div class="arena-kicker">NAIJA TASK · MEMBER LOUNGE</div><h2>Take a break. Stay connected.</h2><p class="muted">Explore games and member conversations when you have spare time. Your task activity and earnings remain separate.</p><div class="arena-links"><a class="arena-link primary-link" href="brain-battle.html"><strong>🧠 Brain Battle</strong><small>Solo knowledge quiz and weekly score board</small><span>Open quiz →</span></a><a class="arena-link" href="arena-duel.html"><strong>⚔️ Challenge a Friend</strong><small>Private 1 vs 1 match with a shareable invite code</small><span>Start a duel →</span></a><a class="arena-link" href="naija-games.html"><strong>🎮 NAIJA Games</strong><small>Arcade and casual games</small><span>Explore games →</span></a></div></section><section class="panel"><h2>Connect with members</h2><p class="muted">Chat and community are available separately from gameplay.</p><div class="links"><a class="link" href="private-chat.html">✉ Private Chat</a><a class="link" href="community.html">◎ Community Rooms</a></div></section><style>.arena-hero{background:linear-gradient(125deg,#064d25,#087f36 72%,#9acb3b);color:#fff;overflow:hidden}.arena-hero h2{font-size:clamp(23px,4vw,32px);letter-spacing:-.8px;margin:7px 0}.arena-hero .muted{color:#e3f2e6;line-height:1.7;max-width:620px}.arena-kicker{font-size:10px;font-weight:900;letter-spacing:1.4px;color:#d8f2a6}.arena-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:18px}.arena-link{display:flex;flex-direction:column;gap:8px;min-height:142px;padding:16px;border-radius:15px;background:#ffffff18;border:1px solid #ffffff35;color:#fff;text-decoration:none}.arena-link strong{font-size:17px}.arena-link small{color:#e2f1e5;line-height:1.5}.arena-link span{margin-top:auto;font-size:12px;font-weight:900;color:#d9f49b}.arena-link.primary-link{background:#fff;color:#123b22}.arena-link.primary-link small{color:#65766b}.arena-link.primary-link span{color:#087f36}@media(max-width:560px){.arena-links{grid-template-columns:1fr}.arena-link{min-height:118px}}</style>';return;
 }
 if(moduleName==="more"){
   app.innerHTML=items.map(group=>'<section class="panel"><h2>'+esc(group.title)+'</h2><div class="links">'+group.items.map(x=>'<a class="link" href="'+x[2]+'">'+x[0]+' '+esc(x[1])+'</a>').join("")+'</div></section>').join("");
 }else{
   app.innerHTML='<section class="panel"><h2>'+esc(titles[moduleName]||titles.more)+'</h2><p class="muted">Open an available service below. Unavailable integrations are not presented as working purchase or AI features.</p><div class="links">'+items.map(x=>'<a class="link" href="'+x[2]+'">'+x[0]+' '+esc(x[1])+'</a>').join("")+'</div></section>';
 }
}
function renderPageFailure(error){
 const message=error&&error.message?error.message:String(error||"Unknown error");
 const naijaOne=isNaijaOneRequest;
 const safeMessage=naijaOne?"NaijaOne could not load this service right now. Your wallet has not been charged. Please check your connection and try again.":message;
 app.innerHTML='<section class="panel"><h2>'+esc(titles[moduleName]||"This service")+' could not be opened</h2>'+note(safeMessage,true)+(naijaOne?'<details class="nt-error-details"><summary>Technical details</summary><small>'+esc(message)+'</small></details>':'')+'<button class="btn" id="retryPageLoad" type="button">Try again</button><a class="btn alt" href="'+workspaceHome+'">← '+(naijaOne?'Back to NaijaOne':'Back to Home')+'</a></section>';
 const retry=document.getElementById("retryPageLoad");if(retry)retry.addEventListener("click",()=>location.reload());
}
window.addEventListener("unhandledrejection",event=>{renderPageFailure(event.reason||"A page request failed.");});
window.addEventListener("error",event=>{if(event&&event.message)renderPageFailure(event.message);});
start().catch(renderPageFailure);
})();