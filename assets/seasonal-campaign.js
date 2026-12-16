/* NAIJA TASK reusable seasonal campaign renderer.
   Campaign dates and enable/disable state are read from Supabase; no local-only state. */
(function () {
  'use strict';
  if (window.__ntSeasonalCampaignLoaded) return;
  window.__ntSeasonalCampaignLoaded = true;

  const SUPABASE_URL = 'https://jwakveeiynpakunwjzkj.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_iT-y7ZOr_7g_SOx6ZPzR2A_ZjjnLZ6D';
  const EXCLUDED = /^(auth-callback|yandex_c2a77bf75d610e9f)\.html$/i;
  const page = location.pathname.split('/').pop() || 'index.html';
  const isTaskerAreaPage = /^(dashboard|task|proof|proofs|wallet|withdrawal|transactions|activation|retry|approved|cancelled|applied-jobs|completed-jobs|social-accounts|referrals|reviews|vip|support|support-centre|announcements|appeals|security|marketplace|marketplace-chat|community|airtime-data|notification-settings|notifications|games|naija-games|arena|brain-battle|starlife|starlife-3d|ai-assistant|ai-care|notifications|notification-settings|profile|more|promote|private-chat)\.html$/i.test(page);
  const isPosterAreaPage = /^(poster-dashboard|poster-job|post-job|post-business)\.html$/i.test(page);
  const isAdminAreaPage = /^admin(?:-.*)?\.html$/i.test(page);
  const isAuthPage = /^(login|signup|poster-login|poster-signup|forgot-password|reset-password|auth-callback)\.html$/i.test(page);
  const hideCampaignBanner = isAuthPage || isAdminAreaPage || /^poster-payment\.html$/i.test(page);
  const fallbackCampaignEnd = new Date('2027-01-03T00:00:00+01:00').getTime();
  /* Apply the Tasker page's festive base theme immediately; do not wait for Supabase. */
  if (isTaskerAreaPage && document.body) document.body.classList.add('nt-tasker-dashboard');
  const fallbackCampaign = {
    campaign_key: 'christmas-new-year-2026-27',
    name: 'Christmas & New Year 2026/27',
    headline: 'MERRY CHRISTMAS & A BRIGHT NEW YEAR!',
    description: 'Celebrate the season with NAIJA TASK — discover tasks, earn rewards and grow into 2027.',
    artwork_path: '/assets/santa-sleigh-flight.svg',
    tasker_cta_label: 'START EARNING',
    tasker_cta_url: '/dashboard.html',
    poster_cta_label: 'POST A TASK',
    poster_cta_url: '/poster-dashboard.html'
  };
  /* Remove any obsolete seasonal sound control left by an older cached renderer. */
  function removeLegacySoundControls(root) {
    if (page !== 'index.html') return;
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('[id*="sound" i],[class*="sound" i],[data-sound-control]').forEach(node => {
      const label = (node.getAttribute('aria-label') || node.getAttribute('title') || node.textContent || '').trim();
      if (/^(?:🔊\s*)?(?:play|enable|turn on)\s+(?:the\s+)?sounds?\b/i.test(label) ||
          /(?:seasonal|christmas|jingle).*(?:sound|audio)|(?:sound|audio).*(?:seasonal|christmas|jingle)/i.test((node.id || '') + ' ' + (node.className || ''))) {
        node.remove();
      }
    });
    scope.querySelectorAll('button,a,[role="button"]').forEach(node => {
      const label = (node.getAttribute('aria-label') || node.textContent || '').trim();
      if (/^(?:🔊\s*)?(?:play|enable|turn on)\s+(?:the\s+)?sounds?\b/i.test(label)) node.remove();
    });
  }
  removeLegacySoundControls(document);
  if (page === 'index.html' && document.documentElement) {
    const soundCleanupObserver = new MutationObserver(records => {
      for (const record of records) record.addedNodes.forEach(node => {
        if (node.nodeType === 1) removeLegacySoundControls(node);
      });
    });
    soundCleanupObserver.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => soundCleanupObserver.disconnect(), 15000);
  }
  if (EXCLUDED.test(page)) return;

  const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const validLocalPath = value => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
  const formatCountdown = ms => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return days + 'd ' + String(hours).padStart(2,'0') + 'h ' + String(minutes).padStart(2,'0') + 'm ' + String(seconds).padStart(2,'0') + 's';
  };

  async function loadCampaign() {
    /* Do not let a slow mobile connection apply the seasonal theme several
       seconds after the page is visible. If settings cannot load promptly,
       show the normal page instead of flashing between two designs. */
    const controller = new AbortController();
    const requestTimeout = window.setTimeout(() => controller.abort(), 3000);
    let response;
    try {
      response = await fetch(SUPABASE_URL + '/rest/v1/seasonal_campaigns?select=campaign_key,name,enabled,starts_at,ends_at,headline,description,artwork_path,tasker_cta_label,tasker_cta_url,poster_cta_label,poster_cta_url&enabled=eq.true&order=starts_at.desc&limit=1', {
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
        signal: controller.signal,
        cache: 'no-store'
      });
    } finally {
      window.clearTimeout(requestTimeout);
    }
    if (!response.ok) throw new Error('Seasonal campaign settings are unavailable.');
    const rows = await response.json();
    const campaign = Array.isArray(rows) ? rows[0] : null;
    const now = Date.now();
    /* A missing/invalid database campaign must not silently remove Christmas.
       Use the built-in 2026/27 campaign while its published fallback dates are active. */
    if (!campaign) {
      if (now < fallbackCampaignEnd) render(fallbackCampaign, fallbackCampaignEnd);
      return;
    }
    const start = Date.parse(campaign.starts_at);
    const end = Date.parse(campaign.ends_at);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || now < start || now >= end) {
      if (now < fallbackCampaignEnd) render(fallbackCampaign, fallbackCampaignEnd);
      return;
    }
    render(campaign, end);
  }

  function swapBrandAssets(seasonal) {
    const assets = [
      ['naija-task-logo.svg', 'naija-task-logo-seasonal.svg'],
      ['naija-task-tasker.svg', 'naija-task-tasker-seasonal.svg']
    ];
    document.querySelectorAll('img[src],link[rel="icon"],link[rel="apple-touch-icon"]').forEach(element => {
      const attribute = element.tagName === 'LINK' ? 'href' : 'src';
      const current = element.getAttribute(attribute);
      if (!current) return;
      const path = current.split('?')[0];
      for (const pair of assets) {
        const base = pair[0], festive = pair[1];
        if (path.endsWith('/' + base) || path === base || path.endsWith('/' + festive)) {
          const filename = seasonal ? festive : base;
          element.setAttribute(attribute, '/assets/' + filename + '?v=20261128-seasonal');
          break;
        }
      }
    });
  }

  function render(campaign, endAt) {
    const alreadyRendered = document.getElementById('nt-seasonal-campaign');
    if (alreadyRendered) {
      /* Repair placement if an older cached renderer left the banner inside main. */
      if (/^dashboard\.html$/i.test(page)) {
        const taskerHeader = document.querySelector('body > header.topbar, body > header, body > .topbar');
        const dashboardMain = document.querySelector('body > main, body > #app main, body > .main-content, main');
        if (taskerHeader) taskerHeader.insertAdjacentElement('afterend', alreadyRendered);
        else if (dashboardMain && dashboardMain.parentElement === document.body) {
          document.body.insertBefore(alreadyRendered, dashboardMain);
        }
      }
      return;
    }
    swapBrandAssets(true);
    const isHome = page === 'index.html';
    const isTaskerDashboard = /^dashboard\.html$/i.test(page);
    /* Resolve the restored homepage's hero artwork container explicitly.
       This prevents an undefined homeHero reference from aborting campaign rendering. */
    const homeHero = isHome
      ? document.querySelector('main > section:first-child .relative.mt-12.pb-8.pt-2')
      : null;
    
    document.body.classList.add('nt-season-active');
    if (isTaskerAreaPage) document.body.classList.add('nt-tasker-dashboard');
    if (isPosterAreaPage) document.body.classList.add('nt-poster-area');
    if (isAdminAreaPage) document.body.classList.add('nt-admin-area');
    if (isAuthPage) document.body.classList.add('nt-auth-area');
    const style = document.createElement('style');
    style.id = 'nt-seasonal-campaign-style';
    style.textContent = `
      #nt-seasonal-campaign{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(210px,.95fr);align-items:center;gap:16px;width:100%;min-height:270px;padding:clamp(20px,3.5vw,38px) max(18px,calc((100vw - 1050px)/2));overflow:hidden;background:radial-gradient(ellipse at 82% 45%,rgba(184,230,46,.2),transparent 35%),linear-gradient(112deg,#052d21 0%,#075b35 54%,#0b3d2e 100%);color:#fff;border-block:3px solid #c9a64b}
      #nt-seasonal-campaign:before{content:"";position:absolute;inset:0;z-index:-1;opacity:.19;background-image:radial-gradient(circle at 12% 25%,#fff 0 1px,transparent 1.8px),radial-gradient(circle at 68% 75%,#fff 0 1px,transparent 1.8px),radial-gradient(circle at 91% 22%,#fff 0 1.5px,transparent 2px);background-size:47px 39px,63px 51px,71px 57px}
      #nt-seasonal-campaign .nt-campaign-copy{max-width:590px}#nt-seasonal-campaign .nt-campaign-kicker{display:inline-flex;margin-bottom:10px;padding:7px 11px;border:1px solid #ffe59a66;border-radius:999px;background:#ffffff17;color:#ffe59a;font-size:9px;font-weight:950;letter-spacing:1.2px;text-transform:uppercase}
      #nt-seasonal-campaign .nt-campaign-title{display:block;color:#fff;font-size:clamp(24px,3.8vw,43px);font-weight:950;line-height:1.06;letter-spacing:-1.4px;text-wrap:balance}
      #nt-seasonal-campaign .nt-campaign-copytext{max-width:500px;margin:11px 0 13px;color:#e7f4e9;font-size:clamp(11px,1.4vw,13px);line-height:1.6}
      #nt-seasonal-campaign .nt-campaign-actions{display:flex;flex-wrap:wrap;gap:8px}
      #nt-seasonal-campaign .nt-campaign-btn{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 14px;border:1px solid #d7ef8a;border-radius:10px;background:linear-gradient(120deg,#d6f078,#b8df42);color:#153b20;text-decoration:none;font-size:10px;font-weight:950}
      #nt-seasonal-campaign .nt-campaign-btn.secondary{border-color:#ffffff77;background:#ffffff16;color:#fff}
      #nt-seasonal-snow{position:fixed;inset:-12vh 0 0;z-index:40;overflow:hidden;pointer-events:none;contain:strict}
      #nt-seasonal-snow .nt-snowflake{position:absolute;top:-12vh;left:var(--x);width:var(--size);height:var(--size);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0 32%,#f5fbff 55%,#d8e8f3 100%);opacity:var(--opacity);filter:blur(var(--blur));box-shadow:0 0 5px #fff9;animation:nt-snowfall var(--duration) linear var(--delay) infinite}
      @keyframes nt-snowfall{0%{transform:translate3d(0,-8vh,0)}25%{transform:translate3d(var(--sway),25vh,0)}50%{transform:translate3d(calc(var(--sway)*-.7),53vh,0)}75%{transform:translate3d(var(--sway),79vh,0)}100%{transform:translate3d(calc(var(--sway)*-.35),112vh,0)}}
      #nt-home-snowman{position:absolute;right:clamp(8px,3vw,28px);bottom:4px;width:clamp(76px,13vw,122px);height:auto;z-index:6;pointer-events:none;filter:drop-shadow(0 7px 8px #062d2233);transform-origin:50% 100%;animation:nt-snowman-bob 3.8s ease-in-out infinite}
      @keyframes nt-snowman-bob{0%,100%{transform:rotate(-1deg) translateY(0)}50%{transform:rotate(1deg) translateY(-5px)}}
      @media(prefers-reduced-motion:reduce){#nt-seasonal-snow .nt-snowflake{animation-duration:35s}#nt-home-snowman{animation:none}}

      
      #nt-home-santa-flight{position:absolute;top:0;left:0;width:100%;height:clamp(88px,18vw,150px);overflow:hidden;pointer-events:none;z-index:5;contain:layout paint}
      #nt-home-santa-flight img{position:absolute;top:0;left:0;width:clamp(250px,48vw,470px);height:auto;max-height:100%;object-fit:contain;filter:drop-shadow(0 8px 10px #0004);animation:nt-santa-flight 11s cubic-bezier(.35,.05,.65,.95) infinite}
      @keyframes nt-santa-flight{0%{transform:translate3d(-115%,0,0) rotate(-3deg);opacity:0}8%{opacity:1}45%{transform:translate3d(35vw,-8px,0) rotate(1deg);opacity:1}90%{opacity:1}100%{transform:translate3d(115vw,-18px,0) rotate(2deg);opacity:0}}
      @media(prefers-reduced-motion:reduce){#nt-home-santa-flight img{animation-duration:5s}}
      #nt-seasonal-campaign .nt-campaign-countdown{display:inline-flex;align-items:center;justify-content:center;width:max-content;max-width:100%;margin-top:15px;padding:10px 15px;border:1px solid #e5c66e;border-radius:999px;background:linear-gradient(110deg,#073b24ef,#8f2029ef);color:#fff2c6;font-size:clamp(12px,1.6vw,15px);font-weight:900;letter-spacing:.35px;text-align:center;box-shadow:0 5px 16px #001b1040}
      #nt-seasonal-campaign .nt-campaign-art{width:100%;max-width:440px;justify-self:end;filter:drop-shadow(0 14px 22px #0004)}
      #nt-seasonal-campaign .nt-campaign-art img{display:block;width:100%;height:auto}
      #nt-seasonal-campaign.nt-campaign-compact{grid-template-columns:minmax(0,1fr) minmax(110px,170px);min-height:116px;padding:13px max(14px,calc((100vw - 1050px)/2));gap:8px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-kicker{margin-bottom:4px;padding:4px 8px;font-size:8px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-title{font-size:clamp(15px,2vw,21px);letter-spacing:-.4px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-copytext{margin:5px 0 7px;font-size:10px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-btn{min-height:32px;padding:0 9px;font-size:8px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-countdown{margin-top:6px;padding:6px 9px;font-size:9px}
      #nt-seasonal-campaign.nt-campaign-compact .nt-campaign-art{max-width:170px}
      @media(max-width:650px){#nt-seasonal-campaign{grid-template-columns:1fr;gap:2px;min-height:0;padding:22px 15px 15px;text-align:center}#nt-seasonal-campaign .nt-campaign-copy{margin:auto}#nt-seasonal-campaign .nt-campaign-title{margin:auto;font-size:clamp(26px,7vw,36px)}#nt-seasonal-campaign .nt-campaign-copytext{margin:8px auto 11px;font-size:11px}#nt-seasonal-campaign .nt-campaign-actions{justify-content:center}#nt-seasonal-campaign .nt-campaign-btn{min-height:39px;font-size:9px}#nt-seasonal-campaign .nt-campaign-art{width:min(100%,340px);justify-self:center;margin-top:-3px}#nt-seasonal-campaign.nt-campaign-compact{grid-template-columns:minmax(0,1fr) 95px;gap:5px;padding:10px 12px;text-align:left}#nt-seasonal-campaign.nt-campaign-compact .nt-campaign-title{font-size:15px}#nt-seasonal-campaign.nt-campaign-compact .nt-campaign-copytext{font-size:9px;margin:4px 0}#nt-seasonal-campaign.nt-campaign-compact .nt-campaign-actions{justify-content:flex-start;gap:5px}#nt-seasonal-campaign.nt-campaign-compact .nt-campaign-btn{min-height:28px;padding:0 7px;font-size:7px}#nt-seasonal-campaign.nt-campaign-compact .nt-campaign-art{width:95px;margin:0}}
      /* Shared seasonal skin: only applied while the saved campaign is active. */
      body.nt-season-active{background:radial-gradient(circle at 8% 0%,#ffe9e2 0,transparent 28%),radial-gradient(circle at 95% 8%,#f7e6b4 0,transparent 24%),linear-gradient(145deg,#fff9e9 0%,#f2f8ed 52%,#fff1ed 100%)!important}
      body.nt-season-active header,body.nt-season-active .topbar,body.nt-season-active header.top,body.nt-season-active .header-row{background:linear-gradient(105deg,#073b24 0%,#08783c 58%,#9d1830 100%)!important;color:#fff!important;border-bottom:3px solid #d6b45b!important}
      body.nt-season-active header a,body.nt-season-active .topbar a,body.nt-season-active .header-row a{color:#fff!important}
      body.nt-season-active header .top-auth-link,body.nt-season-active .topbar .top-auth-link,body.nt-season-active .header-row .top-auth-link{background:#fff0c8!important;border-color:#d6b45b!important;color:#17452a!important;text-shadow:none!important}
      body.nt-season-active .dashboard-hero,body.nt-season-active .wallet-card,body.nt-season-active .balance-card,body.nt-season-active .nt-balance-card{background:linear-gradient(115deg,#073b24 0%,#08783c 66%,#9d1830 100%)!important;color:#fff!important;border:2px solid #d6b45b!important;box-shadow:0 12px 28px #5b251b22!important}
      body.nt-season-active .dashboard-hero h1,body.nt-season-active .dashboard-hero p,body.nt-season-active .wallet-card *,body.nt-season-active .balance-card *{color:#fff}
      body.nt-season-active .nt-quick-card,body.nt-season-active .stat-card,body.nt-season-active .panel,body.nt-season-active .nt-task-panel,body.nt-season-active .nt-feature-row,body.nt-season-active .task-item,body.nt-season-active .transaction-item,body.nt-season-active .poster-create-card,body.nt-season-active .job,body.nt-season-active main .card{background:linear-gradient(145deg,#fffdf5,#fff6e5)!important;border-color:#d6b45b!important;box-shadow:0 8px 22px #6b431312!important}
      body.nt-season-active .poster-create-card.business-create{background:linear-gradient(135deg,#073b24,#08783c 62%,#9d1830)!important;color:#fff!important}
      body.nt-season-active .bottom-nav{background:linear-gradient(100deg,#073b24,#075b35 65%,#8d1830)!important;border-top:3px solid #d6b45b!important;box-shadow:0 -7px 22px #45201622!important}
      body.nt-season-active .bottom-nav a,body.nt-season-active .bottom-nav .nav-item{color:#fff!important}
      body.nt-season-active .bottom-nav a.active,body.nt-season-active .bottom-nav .nav-item.active{background:#f3d77c!important;color:#173b24!important;border-radius:10px!important}
      body.nt-season-active .card{border:1px solid #d6b45b!important;box-shadow:0 18px 44px #5b32151c!important}
      body.nt-season-active .top .brand,body.nt-season-active .top .top-link{color:#fff!important}
      body.nt-season-active .footer{background:#073b24!important;color:#f9edc8!important;border-top:3px solid #d6b45b}
      /* Seasonal treatment for both Tasker and Poster authentication screens. */
      body.nt-season-active .layout{position:relative}
      body.nt-season-active .intro .eyebrow{display:inline-flex;padding:8px 12px;border:1px solid #d6b45b;border-radius:999px;background:linear-gradient(100deg,#fff1c7,#ffe5df);color:#8b2430!important;letter-spacing:1.2px}
      body.nt-season-active .intro h1{color:#073b24!important;text-shadow:0 2px 0 #fff5d6}
      body.nt-season-active .intro p{color:#465d4b!important}
      body.nt-season-active .benefit{color:#244b31!important}
      body.nt-season-active .benefit .tick{background:linear-gradient(145deg,#f6df91,#d8edaa)!important;color:#7c202c!important;border:1px solid #d6b45b}
      body.nt-season-active .layout>.card{background:linear-gradient(145deg,#fffdf5 0%,#fff5e4 58%,#f8eee5 100%)!important;border:2px solid #d6b45b!important;box-shadow:0 22px 55px #4d271b24!important}
      body.nt-season-active .card-brand{border-bottom-color:#e4cf9a!important}
      body.nt-season-active .card-brand strong,body.nt-season-active .card h2{color:#073b24!important}
      body.nt-season-active .card-brand small{color:#8b2430!important}
      body.nt-season-active .role{background:linear-gradient(110deg,#073b24,#08783c 68%,#8f1d32)!important;border:1px solid #d6b45b!important}
      body.nt-season-active .role strong,body.nt-season-active .role span{color:#fff!important}
      body.nt-season-active .layout input{background:#fffefa!important;border-color:#d9cda9!important;color:#183b28!important}
      body.nt-season-active .layout input:focus{border-color:#0b8f3c!important;box-shadow:0 0 0 3px #0b8f3c20!important}
      body.nt-season-active .layout label{color:#294b34!important}
      body.nt-season-active .primary{background:linear-gradient(105deg,#073b24 0%,#08783c 62%,#941d32 100%)!important;border:1px solid #d6b45b!important;box-shadow:0 9px 20px #5b251b22!important}
      body.nt-season-active .show,body.nt-season-active .forgot,body.nt-season-active .layout .secondary{background:linear-gradient(110deg,#fff0c8,#f9e5df)!important;border:1px solid #d6b45b!important;color:#17452a!important}
      body.nt-season-active .switch{color:#526455!important}
      body.nt-season-active .switch a,body.nt-season-active .nt-other-account a{color:#8b2430!important}
      body.nt-season-active .nt-other-account{border-top-color:#e4cf9a!important}
      body.nt-season-active .nt-google-btn{background:#fffefa!important;border-color:#d6b45b!important}
      body.nt-season-active .nt-turnstile-area{background:#fffaf0!important;border-color:#d6b45b!important}
      body.nt-season-active .footer{color:#f9edc8!important}
      /* Complete festive finish for signup/login pages, including policy and ad areas. */
      body.nt-season-active .nt-zero-tolerance{
        background:linear-gradient(145deg,#fff2e8 0%,#fffaf0 52%,#f8e9df 100%)!important;
        border:1px solid #b93b35!important;border-left:5px solid #b32632!important;
        box-shadow:0 10px 25px #5b251b18!important;
      }
      body.nt-season-active .nt-zero-kicker{color:#9b2430!important}
      body.nt-season-active .nt-zero-tolerance h3{color:#7b1d28!important}
      body.nt-season-active .nt-zero-tolerance p{color:#4b3830!important}
      body.nt-season-active .nt-policy-accept{
        background:linear-gradient(110deg,#fff3d2,#f8e9e4)!important;
        border-color:#d6b45b!important;color:#294b34!important;
      }
      body.nt-season-active .nt-policy-accept strong{color:#982638!important}
      body.nt-season-active .nt-auth-ad-wrap,
      body.nt-season-active .nt-public-ad{
        background:linear-gradient(145deg,#fffdf5,#fff2e8)!important;
        border:1px solid #d6b45b!important;box-shadow:0 8px 22px #5b321512!important;
      }
      body.nt-season-active .nt-auth-ad-label,
      body.nt-season-active .nt-public-ad-label{color:#8b2430!important}
      body.nt-season-active .legal,
      body.nt-season-active .hint,
      body.nt-season-active .password-feedback{color:#657568!important}
      body.nt-season-active .message.success{background:#e8f5df!important;border:1px solid #b7d59c!important}
      body.nt-season-active .message.error{background:#fff0ed!important;border:1px solid #e5b0a9!important}
      #nt-seasonal-campaign{grid-column:1/-1}

      /* Permanent homepage role access: independent of the seasonal campaign. */
      #nt-home-role-access{width:min(420px,calc(100% - 28px));margin:18px auto 26px;display:flex;flex-direction:column;gap:7px;position:relative;z-index:2}
      #nt-home-role-access .nt-role-panel{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:88px;padding:14px 17px;border:2px solid #d9b54e;border-radius:12px;text-decoration:none;box-shadow:0 8px 18px #153b2520;color:#fff}
      #nt-home-role-access .nt-role-panel.poster{background:linear-gradient(105deg,#07552f 0%,#0b8f3c 58%,#a51f36 100%)}
      #nt-home-role-access .nt-role-panel.tasker{background:linear-gradient(105deg,#a51f36 0%,#07552f 48%,#0b8f3c 100%)}
      #nt-home-role-access .nt-role-copy{display:flex;flex-direction:column;gap:4px;min-width:0}
      #nt-home-role-access .nt-role-name{font-size:clamp(20px,5vw,25px);font-weight:1000;line-height:1;letter-spacing:.8px;color:#fff}
      #nt-home-role-access .nt-role-desc{font-size:10px;font-weight:750;line-height:1.35;color:#fff2d0}
      #nt-home-role-access .nt-role-arrow{flex:0 0 38px;width:38px;height:38px;display:grid;place-items:center;border:1px solid #fff2c5;border-radius:50%;background:linear-gradient(135deg,#ffe28a,#d7ad42);color:#173b26;font-size:22px;font-weight:1000}
      #nt-home-role-access .nt-role-links{display:flex;justify-content:center;gap:22px;padding:2px 0 0}
      #nt-home-role-access .nt-role-links a{color:#07552f;text-decoration:underline;text-underline-offset:3px;font-size:11px;font-weight:900}
      @media(max-width:480px){#nt-home-role-access{width:min(420px,calc(100% - 24px));gap:6px;margin:14px auto 22px}#nt-home-role-access .nt-role-panel{min-height:82px;padding:12px 14px}#nt-home-role-access .nt-role-name{font-size:22px}}



      /* Platform-wide Christmas/New Year finish: applies to Tasker, Poster and public pages,
         while Admin pages are excluded by the shared loader. */
      body.nt-season-active{
        background:
          radial-gradient(circle at 6% 5%,#f8dfd8 0 2px,transparent 3px),
          radial-gradient(circle at 94% 9%,#f5dfa9 0 2px,transparent 3px),
          linear-gradient(145deg,#fff8e9 0%,#edf5e9 48%,#fff0ed 100%)!important;
        color:#1c3929!important;
      }
      body.nt-season-active:before{
        content:"";position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.12;
        background-image:radial-gradient(circle,#c99f43 1px,transparent 1.8px),radial-gradient(circle,#a51f36 1px,transparent 1.8px);
        background-size:43px 47px,71px 61px;background-position:0 0,19px 13px;
      }
      body.nt-season-active main,body.nt-season-active .container,body.nt-season-active .wrap,
      body.nt-season-active .inner,body.nt-season-active .app,body.nt-season-active .layout,
      body.nt-season-active .content,body.nt-season-active .page-content{position:relative;z-index:1}
      body.nt-season-active .card,body.nt-season-active .panel,body.nt-season-active .section-card,
      body.nt-season-active .task-card,body.nt-season-active .content-card,body.nt-season-active .summary-card,
      body.nt-season-active .stat-card,body.nt-season-active .stat,body.nt-season-active .notice,
      body.nt-season-active .empty,body.nt-season-active .review,body.nt-season-active .thread-list,
      body.nt-season-active .chat-head,body.nt-season-active .messages,body.nt-season-active .composer,
      body.nt-season-active .form-card,body.nt-season-active .settings-card,body.nt-season-active .reward-card,
      body.nt-season-active .game-card,body.nt-season-active .step,body.nt-season-active .contact,
      body.nt-season-active .faq-item,body.nt-season-active .question,body.nt-season-active .answer,
      body.nt-season-active .profile-top,body.nt-season-active .account-verification,
      body.nt-season-active .wallet-card,body.nt-season-active .balance-card,body.nt-season-active .summary{
        border-color:#d8bd78!important;border-radius:15px!important;
        box-shadow:0 9px 24px #57331b17!important;
      }
      body.nt-season-active .card:not(.business-create),body.nt-season-active .panel,
      body.nt-season-active .section-card,body.nt-season-active .task-card,
      body.nt-season-active .content-card,body.nt-season-active .summary-card,
      body.nt-season-active .stat-card,body.nt-season-active .stat,
      body.nt-season-active .notice,body.nt-season-active .empty,
      body.nt-season-active .review,body.nt-season-active .form-card,
      body.nt-season-active .settings-card,body.nt-season-active .reward-card,
      body.nt-season-active .game-card,body.nt-season-active .step,
      body.nt-season-active .contact,body.nt-season-active .profile-top{
        background:linear-gradient(145deg,#fffefa 0%,#fff3df 58%,#fff0ed 100%)!important;
        color:#244331!important;
      }
      body.nt-season-active h1,body.nt-season-active h2,body.nt-season-active h3,
      body.nt-season-active .title,body.nt-season-active .section-title,
      body.nt-season-active .header-title{color:#17452a}
      body.nt-season-active p,body.nt-season-active small,body.nt-season-active .muted,
      body.nt-season-active .description,body.nt-season-active .subtitle{color:#657568}
      body.nt-season-active button,body.nt-season-active .btn,body.nt-season-active .button,
      body.nt-season-active [type="submit"],body.nt-season-active .primary,
      body.nt-season-active .btn-green,body.nt-season-active .action-btn{
        border-color:#d8b45d!important;
        box-shadow:0 5px 13px #4d291b20!important;
      }
      body.nt-season-active input:not([type=checkbox]):not([type=radio]),
      body.nt-season-active select,body.nt-season-active textarea{
        background:#fffefa!important;color:#183b28!important;border-color:#d9c58d!important;
      }
      body.nt-season-active .badge,body.nt-season-active .pill,body.nt-season-active .status,
      body.nt-season-active .chip,body.nt-season-active .tab{
        border-color:#dfc783!important;
      }
      body.nt-season-active footer,body.nt-season-active .footer{
        background:#073b24!important;color:#fff0c8!important;border-top:3px solid #d8b45d!important;
      }
      body.nt-season-active .nt-adsterra-banner,body.nt-season-active .nt-game-ad,
      body.nt-season-active .game-ad,body.nt-season-active .ad-slot{
        border:1px solid #d8b45d!important;border-radius:12px!important;
      }
      body.nt-season-active .nt-poster-area .balance-card,
      body.nt-season-active.nt-poster-area .balance-card,
      body.nt-season-active.nt-poster-area .welcome,
      body.nt-season-active.nt-poster-area .hero{
        background:linear-gradient(120deg,#073b24 0%,#08783c 58%,#a51f36 100%)!important;
        color:#fff!important;border:2px solid #d8b45d!important;
      }
      body.nt-season-active.nt-poster-area .balance-card *,
      body.nt-season-active.nt-poster-area .welcome *,
      body.nt-season-active.nt-poster-area .hero *{color:#fff}
      body.nt-season-active.nt-poster-area .stat{
        background:linear-gradient(145deg,#fffefa,#fff1df)!important;border:1px solid #d8bd78!important;
      }
      body.nt-season-active #nt-seasonal-campaign[hidden]{display:none!important}

      /* Rich Christmas + New Year skin for every Tasker workflow page.
         Uses page-specific selectors as well as shared card/form patterns. */
      body.nt-tasker-dashboard.nt-season-active{
        --nt-xmas-green:#07552f;--nt-xmas-red:#a51f36;--nt-xmas-gold:#d8b45d;
        background:
          radial-gradient(circle at 8% 7%,#f5d9d5 0 2px,transparent 3px),
          radial-gradient(circle at 92% 15%,#f4dfaa 0 2px,transparent 3px),
          linear-gradient(145deg,#fff7e8 0%,#edf5e9 48%,#fff0eb 100%)!important;
      }
      body.nt-tasker-dashboard.nt-season-active:before{
        content:"";position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.22;
        background-image:radial-gradient(circle,#d8b45d 1px,transparent 1.8px),radial-gradient(circle,#a51f36 1px,transparent 1.8px);
        background-size:39px 43px,67px 59px;background-position:0 0,22px 17px;
      }
      body.nt-tasker-dashboard.nt-season-active>header,
      body.nt-tasker-dashboard.nt-season-active>.header,
      body.nt-tasker-dashboard.nt-season-active>.header-row,
      body.nt-tasker-dashboard.nt-season-active>nav,
      body.nt-tasker-dashboard.nt-season-active .hero{
        background:linear-gradient(110deg,#073b24 0%,#08783c 52%,#a51f36 100%)!important;
        color:#fff!important;border-bottom:3px solid #d8b45d!important;
        box-shadow:0 8px 22px #4a241d22!important;
      }
      body.nt-tasker-dashboard.nt-season-active .hero *,
      body.nt-tasker-dashboard.nt-season-active .header *,
      body.nt-tasker-dashboard.nt-season-active .header-row *,
      body.nt-tasker-dashboard.nt-season-active header *,
      body.nt-tasker-dashboard.nt-season-active nav{color:#fff}
      body.nt-tasker-dashboard.nt-season-active .container,
      body.nt-tasker-dashboard.nt-season-active main,
      body.nt-tasker-dashboard.nt-season-active .wrap{position:relative;z-index:1}
      body.nt-tasker-dashboard.nt-season-active .container>.card,
      body.nt-tasker-dashboard.nt-season-active .card,
      body.nt-tasker-dashboard.nt-season-active .wallet,
      body.nt-tasker-dashboard.nt-season-active .balance-card,
      body.nt-tasker-dashboard.nt-season-active .stats>.stat,
      body.nt-tasker-dashboard.nt-season-active .stat,
      body.nt-tasker-dashboard.nt-season-active .task,
      body.nt-tasker-dashboard.nt-season-active .tile,
      body.nt-tasker-dashboard.nt-season-active .transaction,
      body.nt-tasker-dashboard.nt-season-active .list>div,
      body.nt-tasker-dashboard.nt-season-active .sectionhead,
      body.nt-tasker-dashboard.nt-season-active .summary,
      body.nt-tasker-dashboard.nt-season-active .info,
      body.nt-tasker-dashboard.nt-season-active .account-verification,
      body.nt-tasker-dashboard.nt-season-active .proofbox,
      body.nt-tasker-dashboard.nt-season-active .appealbox,
      body.nt-tasker-dashboard.nt-season-active .empty,
      body.nt-tasker-dashboard.nt-season-active .message,
      body.nt-tasker-dashboard.nt-season-active .notice{
        background:linear-gradient(145deg,#fffefa 0%,#fff3df 58%,#fff0ed 100%)!important;
        border:1px solid #d8bd78!important;border-radius:15px;
        box-shadow:0 9px 24px #57331b17!important;color:#244331!important;
      }
      body.nt-tasker-dashboard.nt-season-active .balance-card,
      body.nt-tasker-dashboard.nt-season-active .wallet,
      body.nt-tasker-dashboard.nt-season-active .wallet-card{
        background:linear-gradient(125deg,#073b24 0%,#08783c 58%,#a51f36 100%)!important;
        border:2px solid #e0c16c!important;color:#fff!important;
      }
      body.nt-tasker-dashboard.nt-season-active .balance-card *,
      body.nt-tasker-dashboard.nt-season-active .wallet *{color:#fff}
      body.nt-tasker-dashboard.nt-season-active h1,
      body.nt-tasker-dashboard.nt-season-active h2,
      body.nt-tasker-dashboard.nt-season-active h3,
      body.nt-tasker-dashboard.nt-season-active .title,
      body.nt-tasker-dashboard.nt-season-active .header-title,
      body.nt-tasker-dashboard.nt-season-active .section-title,
      body.nt-tasker-dashboard.nt-season-active .sectionhead{color:#17452a}
      body.nt-tasker-dashboard.nt-season-active p,
      body.nt-tasker-dashboard.nt-season-active small,
      body.nt-tasker-dashboard.nt-season-active .muted,
      body.nt-tasker-dashboard.nt-season-active .description,
      body.nt-tasker-dashboard.nt-season-active .header-subtitle{color:#657568}
      body.nt-tasker-dashboard.nt-season-active button,
      body.nt-tasker-dashboard.nt-season-active .btn,
      body.nt-tasker-dashboard.nt-season-active .verify-button,
      body.nt-tasker-dashboard.nt-season-active .action-btn,
      body.nt-tasker-dashboard.nt-season-active .retry,
      body.nt-tasker-dashboard.nt-season-active .primary{
        background:linear-gradient(105deg,#08783c 0%,#0b713d 60%,#a51f36 100%)!important;
        color:#fff!important;border:1px solid #d8b45d!important;
        box-shadow:0 5px 13px #4d291b20!important;
      }
      body.nt-tasker-dashboard.nt-season-active .btn.start,
      body.nt-tasker-dashboard.nt-season-active .action-btn.withdraw,
      body.nt-tasker-dashboard.nt-season-active .secondary,
      body.nt-tasker-dashboard.nt-season-active .cancel{
        background:linear-gradient(110deg,#ffe9ad,#f5dca0)!important;
        color:#17452a!important;border:1px solid #d8b45d!important;
      }
      body.nt-tasker-dashboard.nt-season-active input,
      body.nt-tasker-dashboard.nt-season-active select,
      body.nt-tasker-dashboard.nt-season-active textarea,
      body.nt-tasker-dashboard.nt-season-active .search{
        background:#fffefa!important;color:#183b28!important;border:1px solid #d9c58d!important;
      }
      body.nt-tasker-dashboard.nt-season-active .pill,
      body.nt-tasker-dashboard.nt-season-active .badge,
      body.nt-tasker-dashboard.nt-season-active .status,
      body.nt-tasker-dashboard.nt-season-active .chip{
        background:#f7e8c4!important;color:#17452a!important;border:1px solid #dfc783!important;
      }
      body.nt-tasker-dashboard.nt-season-active .chip.active,
      body.nt-tasker-dashboard.nt-season-active .status.approved,
      body.nt-tasker-dashboard.nt-season-active .pill.success{
        background:linear-gradient(100deg,#08783c,#0b713d)!important;color:#fff!important;
      }
      body.nt-tasker-dashboard.nt-season-active .nav,
      body.nt-tasker-dashboard.nt-season-active .bottomnav,
      body.nt-tasker-dashboard.nt-season-active .bottom-nav{
        background:linear-gradient(100deg,#073b24,#08783c 60%,#941d32)!important;
        border-top:3px solid #d8b45d!important;color:#fff!important;
      }
      body.nt-tasker-dashboard.nt-season-active .nav a,
      body.nt-tasker-dashboard.nt-season-active .bottomnav a,
      body.nt-tasker-dashboard.nt-season-active .bottom-nav a{color:#fff!important}
      body.nt-tasker-dashboard.nt-season-active .nav .active,
      body.nt-tasker-dashboard.nt-season-active .bottomnav .active,
      body.nt-tasker-dashboard.nt-season-active .bottom-nav .active{
        background:linear-gradient(110deg,#ffe9ad,#d8b45d)!important;color:#17452a!important;border-radius:10px;
      }
      body.nt-tasker-dashboard.nt-season-active .foot,
      body.nt-tasker-dashboard.nt-season-active footer{
        background:#073b24!important;color:#fff0c8!important;border-top:3px solid #d8b45d!important;
      }
      body.nt-tasker-dashboard.nt-season-active .nt-adsterra-banner{
        border:1px solid #d8b45d!important;border-radius:12px;background:#fff9ec!important;
      }

            /* Full Christmas treatment for the logged-in Tasker dashboard. */
      body.nt-tasker-dashboard.nt-season-active{
        background:
          radial-gradient(ellipse at 0% 0%,rgba(190,35,52,.09),transparent 30%),
          radial-gradient(ellipse at 100% 8%,rgba(214,180,91,.18),transparent 28%),
          linear-gradient(145deg,#fff9ec 0%,#f1f7ed 48%,#fff3ed 100%)!important;
      }
      body.nt-tasker-dashboard.nt-season-active .topbar{
        background:linear-gradient(105deg,#073b24 0%,#08783c 58%,#941d32 100%)!important;
        border-bottom:3px solid #d6b45b!important;
        box-shadow:0 7px 22px #45201624!important;
      }
      body.nt-tasker-dashboard.nt-season-active .brand-logo{
        background:linear-gradient(145deg,#ffe8a6,#d6b45b)!important;
        color:#173b24!important;border:1px solid #fff0c4!important;
        box-shadow:0 4px 14px #0003!important;
      }
      body.nt-tasker-dashboard.nt-season-active .dashboard-hero{
        background:
          radial-gradient(circle at 86% 20%,#ffffff18 0 2px,transparent 3px),
          radial-gradient(circle at 92% 72%,#ffffff20 0 2px,transparent 3px),
          linear-gradient(118deg,#073b24 0%,#08783c 58%,#941d32 100%)!important;
        border:2px solid #d6b45b!important;
        box-shadow:0 15px 34px #5b251b24!important;
      }
      body.nt-tasker-dashboard.nt-season-active .dashboard-hero:after{
        border-color:#f5df9b24!important;
      }
      body.nt-tasker-dashboard.nt-season-active .hero-kicker,
      body.nt-tasker-dashboard.nt-season-active .dashboard-hero p{color:#fff0c8!important}
      body.nt-tasker-dashboard.nt-season-active .dashboard-hero .status-badge{
        background:linear-gradient(110deg,#fff0c8,#f4dfa0)!important;
        color:#17452a!important;border:1px solid #d6b45b!important;
      }
      body.nt-tasker-dashboard.nt-season-active .wallet-card,
      body.nt-tasker-dashboard.nt-season-active .nt-activity-green{
        background:linear-gradient(120deg,#073b24 0%,#08783c 65%,#941d32 100%)!important;
        border:2px solid #d6b45b!important;
        box-shadow:0 15px 32px #5b251b22!important;
      }
      body.nt-tasker-dashboard.nt-season-active .wallet-card *,
      body.nt-tasker-dashboard.nt-season-active .nt-activity-green *{color:#fff!important}
      body.nt-tasker-dashboard.nt-season-active .wallet-card .btn-lime,
      body.nt-tasker-dashboard.nt-season-active .nt-activity-green .nt-activity-button{
        background:linear-gradient(110deg,#ffe8a6,#d6b45b)!important;
        color:#173b24!important;border:1px solid #fff0c4!important;
      }
      body.nt-tasker-dashboard.nt-season-active .stat-card,
      body.nt-tasker-dashboard.nt-season-active .panel,
      body.nt-tasker-dashboard.nt-season-active .nt-quick-card,
      body.nt-tasker-dashboard.nt-season-active .nt-feature-row,
      body.nt-tasker-dashboard.nt-season-active .activity-progress,
      body.nt-tasker-dashboard.nt-season-active .activity-updates,
      body.nt-tasker-dashboard.nt-season-active .task-item,
      body.nt-tasker-dashboard.nt-season-active .transaction-item,
      body.nt-tasker-dashboard.nt-season-active .pay-tile,
      body.nt-tasker-dashboard.nt-season-active .feature-card,
      body.nt-tasker-dashboard.nt-season-active .quick-access a{
        background:linear-gradient(145deg,#fffefa 0%,#fff5e5 100%)!important;
        border:1px solid #dfc985!important;
        box-shadow:0 8px 22px #5b321512!important;
      }
      body.nt-tasker-dashboard.nt-season-active .stat-card:before,
      body.nt-tasker-dashboard.nt-season-active .nt-quick-card:before{border-color:#d6b45b!important}
      body.nt-tasker-dashboard.nt-season-active .stat-icon,
      body.nt-tasker-dashboard.nt-season-active .nt-quick-icon,
      body.nt-tasker-dashboard.nt-season-active .feature-icon,
      body.nt-tasker-dashboard.nt-season-active .pay-ico,
      body.nt-tasker-dashboard.nt-season-active .nt-link-icon{
        background:linear-gradient(145deg,#fff0c8,#e4efc8)!important;
        color:#08783c!important;border:1px solid #ead69b!important;
      }
      body.nt-tasker-dashboard.nt-season-active .section-heading h2,
      body.nt-tasker-dashboard.nt-season-active .section-heading .nt-eyebrow{
        color:#17452a!important;
      }
      body.nt-tasker-dashboard.nt-season-active .section-heading h2:after{
        content:"";display:block;width:48px;height:3px;margin-top:7px;
        border-radius:9px;background:linear-gradient(90deg,#08783c,#d6b45b,#941d32);
      }
      body.nt-tasker-dashboard.nt-season-active .section-heading a,
      body.nt-tasker-dashboard.nt-season-active .more-link{
        background:#f8edcf!important;color:#176438!important;
        border:1px solid #e2cc8d!important;border-radius:10px!important;
      }
      body.nt-tasker-dashboard.nt-season-active .task-info strong,
      body.nt-tasker-dashboard.nt-season-active .transaction-info strong,
      body.nt-tasker-dashboard.nt-season-active .dashboard-task-title,
      body.nt-tasker-dashboard.nt-season-active .nt-quick-card strong,
      body.nt-tasker-dashboard.nt-season-active .nt-feature-row strong{color:#173b28!important}
      body.nt-tasker-dashboard.nt-season-active .task-info small,
      body.nt-tasker-dashboard.nt-season-active .transaction-info small,
      body.nt-tasker-dashboard.nt-season-active .dashboard-task-meta,
      body.nt-tasker-dashboard.nt-season-active .nt-quick-card small,
      body.nt-tasker-dashboard.nt-season-active .nt-feature-row small{color:#657568!important}
      body.nt-tasker-dashboard.nt-season-active .task-reward,
      body.nt-tasker-dashboard.nt-season-active .dashboard-task-earn{color:#08783c!important}
      body.nt-tasker-dashboard.nt-season-active .search-box input,
      body.nt-tasker-dashboard.nt-season-active .chip-btn{
        background:#fffefa!important;border-color:#dfc985!important;color:#244b31!important;
      }
      body.nt-tasker-dashboard.nt-season-active .chip-btn.active{
        background:linear-gradient(105deg,#08783c,#941d32)!important;
        color:#fff!important;border-color:#d6b45b!important;
      }
      body.nt-tasker-dashboard.nt-season-active .offer-card{
        background:linear-gradient(120deg,#fff0c8,#eaf5d8)!important;
        border:1px solid #d6b45b!important;color:#17452a!important;
      }
      body.nt-tasker-dashboard.nt-season-active .offer-card.vip-offer{
        background:linear-gradient(120deg,#073b24,#08783c 65%,#941d32)!important;
        border:2px solid #d6b45b!important;color:#fff!important;
      }
      body.nt-tasker-dashboard.nt-season-active .bottom-nav{
        background:linear-gradient(100deg,#073b24,#075b35 65%,#8d1830)!important;
        border-top:3px solid #d6b45b!important;
        box-shadow:0 -7px 22px #45201622!important;
      }
      body.nt-tasker-dashboard.nt-season-active .bottom-nav .nav-item{color:#f8edcf!important}
      body.nt-tasker-dashboard.nt-season-active .bottom-nav .nav-item.active{
        background:linear-gradient(110deg,#ffe8a6,#d6b45b)!important;
        color:#173b24!important;border-radius:11px!important;
      }
      body.nt-tasker-dashboard.nt-season-active .footer-note,
      body.nt-tasker-dashboard.nt-season-active .empty-state{color:#657568!important}
      body.nt-tasker-dashboard.nt-season-active .btn-green,
      body.nt-tasker-dashboard.nt-season-active .retry{
        background:linear-gradient(105deg,#08783c,#941d32)!important;
        color:#fff!important;border:1px solid #d6b45b!important;
      }
      body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign{
        width:100%;min-height:245px;margin:0 0 8px;padding:clamp(22px,3.5vw,36px) max(18px,calc((100vw - 1080px)/2));
        border-inline:0;border-top:0;border-bottom:3px solid #d6b45b;
        grid-template-columns:minmax(0,1.1fr) minmax(190px,.9fr);
      }
      body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-title{
        font-size:clamp(25px,4vw,39px);
      }
      body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-art{max-width:360px}
      @media(max-width:650px){
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign{
          grid-template-columns:minmax(0,1fr) minmax(105px,34%);
          min-height:170px;padding:18px 14px;gap:8px;text-align:left;
        }
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-copy{margin:0}
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-title{font-size:clamp(20px,6vw,28px);letter-spacing:-.6px}
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-copytext{font-size:10px;margin:8px 0}
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-art{width:100%;max-width:145px}
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-kicker{font-size:8px;padding:5px 7px}
        body.nt-tasker-dashboard.nt-season-active #nt-seasonal-campaign .nt-campaign-countdown{font-size:8px}
      }
      @media(prefers-reduced-motion:reduce){
        body.nt-tasker-dashboard.nt-season-active *{scroll-behavior:auto!important;transition:none!important}
      }

    `;
    style.textContent += `
      /* NAIJA TASK Christmas 2026/27 — unified premium finish */
      body.nt-season-active{
        --nt-xmas-evergreen:#073b28;--nt-xmas-green:#08783c;--nt-xmas-red:#a51f36;
        --nt-xmas-gold:#d7b45e;--nt-xmas-cream:#fff8eb;--nt-xmas-paper:#fffefa;
        --nt-xmas-ink:#183b29;--nt-xmas-muted:#68766c;
      }
      body.nt-season-active main,body.nt-season-active .container,body.nt-season-active .wrap,
      body.nt-season-active .shell,body.nt-season-active .content,body.nt-season-active .page-content{
        isolation:isolate;
      }
      body.nt-season-active .card,body.nt-season-active .panel,body.nt-season-active .section-card,
      body.nt-season-active .content-card,body.nt-season-active .summary-card,
      body.nt-season-active .task-card,body.nt-season-active .nt-task-card,
      body.nt-season-active .stat,body.nt-season-active .stat-card,
      body.nt-season-active .form-card,body.nt-season-active .settings-card,
      body.nt-season-active .profile-card,body.nt-season-active .proof-card,
      body.nt-season-active .wallet-panel,body.nt-season-active .job,
      body.nt-season-active .item,body.nt-season-active .product-card{
        border:1px solid #dfc98f!important;border-radius:17px!important;
        box-shadow:0 9px 26px rgba(45,57,35,.075)!important;
      }
      body.nt-season-active .card,body.nt-season-active .panel,
      body.nt-season-active .section-card,body.nt-season-active .content-card,
      body.nt-season-active .summary-card,body.nt-season-active .task-card,
      body.nt-season-active .nt-task-card,body.nt-season-active .stat,
      body.nt-season-active .stat-card,body.nt-season-active .form-card,
      body.nt-season-active .settings-card,body.nt-season-active .profile-card,
      body.nt-season-active .proof-card,body.nt-season-active .job,
      body.nt-season-active .item,body.nt-season-active .product-card{
        background:linear-gradient(145deg,#fffefa 0%,#fff9ec 72%,#fff2ed 100%)!important;
      }
      body.nt-season-active header,body.nt-season-active .topbar,
      body.nt-season-active .site-header,body.nt-season-active .header,
      body.nt-season-active .header-row,body.nt-season-active .top{
        background:linear-gradient(108deg,#063b28 0%,#08783c 57%,#941e35 100%)!important;
        color:#fff!important;border-bottom:3px solid #d7b45e!important;
        box-shadow:0 8px 22px rgba(28,48,30,.16)!important;
      }
      body.nt-season-active header a,body.nt-season-active .topbar a,
      body.nt-season-active .site-header a,body.nt-season-active .header a,
      body.nt-season-active .header-row a,body.nt-season-active .top a{
        color:#fff!important;
      }
      body.nt-season-active h1,body.nt-season-active h2,body.nt-season-active h3,
      body.nt-season-active .page-title,body.nt-season-active .section-title,
      body.nt-season-active .section-heading,body.nt-season-active .heading{
        color:#17452d;
      }
      body.nt-season-active p,body.nt-season-active .muted,
      body.nt-season-active .description,body.nt-season-active .subtitle{
        color:#657568;
      }
      body.nt-season-active input:not([type=checkbox]):not([type=radio]),
      body.nt-season-active select,body.nt-season-active textarea{
        background:#fffefa!important;border-color:#ddc98f!important;color:#183b29!important;
        border-radius:11px!important;box-shadow:inset 0 1px 2px rgba(22,48,30,.025)!important;
      }
      body.nt-season-active input:focus,body.nt-season-active select:focus,
      body.nt-season-active textarea:focus{
        border-color:#0b8f3c!important;box-shadow:0 0 0 3px rgba(11,143,60,.12)!important;
      }
      body.nt-season-active button,body.nt-season-active .btn,
      body.nt-season-active .button,body.nt-season-active [type=submit],
      body.nt-season-active .primary,body.nt-season-active .action-btn{
        border-radius:12px;
      }
      body.nt-season-active .primary,body.nt-season-active .btn-primary,
      body.nt-season-active .btn-green,body.nt-season-active .action-btn.primary,
      body.nt-season-active button[type=submit]{
        background:linear-gradient(105deg,#075a32 0%,#0b8f3c 58%,#9b2037 100%)!important;
        border:1px solid #d7b45e!important;color:#fff!important;
        box-shadow:0 6px 15px rgba(7,59,40,.17)!important;
      }
      body.nt-season-active .secondary,body.nt-season-active .btn-secondary,
      body.nt-season-active .outline-btn{
        background:linear-gradient(110deg,#fff1c9,#fffefa)!important;
        border:1px solid #d7b45e!important;color:#17452d!important;
      }
      body.nt-season-active .badge,body.nt-season-active .pill,
      body.nt-season-active .chip,body.nt-season-active .status,
      body.nt-season-active .live-pill{
        border-color:#dfc783!important;
      }
      body.nt-season-active footer,body.nt-season-active .footer{
        background:linear-gradient(105deg,#063b28,#08783c 62%,#8f1d33)!important;
        color:#fff2ce!important;border-top:3px solid #d7b45e!important;
      }
      body.nt-season-active footer a,body.nt-season-active .footer a{color:#fff2ce!important}
      body.nt-season-active .bottom-nav,body.nt-season-active .bottomnav,
      body.nt-season-active .bottom-nav-bar,body.nt-season-active .nav{
        background:linear-gradient(100deg,#063b28 0%,#08783c 62%,#8f1d33 100%)!important;
        border-top:3px solid #d7b45e!important;box-shadow:0 -7px 22px rgba(45,35,20,.12)!important;
      }
      body.nt-season-active .bottom-nav a,body.nt-season-active .bottomnav a,
      body.nt-season-active .bottom-nav-bar a,body.nt-season-active .nav a{
        color:#fff!important;
      }
      body.nt-season-active .bottom-nav a.active,body.nt-season-active .bottomnav a.active,
      body.nt-season-active .bottom-nav-bar a.active,body.nt-season-active .nav a.active{
        background:linear-gradient(135deg,#ffe6a2,#f4d477)!important;color:#17452d!important;
        border:1px solid #fff0c3!important;border-radius:11px!important;
      }
      #nt-seasonal-campaign{
        border:1px solid rgba(255,226,160,.8)!important;border-bottom:3px solid #d7b45e!important;
        border-radius:0 0 22px 22px!important;
        box-shadow:0 14px 32px rgba(21,44,28,.2)!important;
      }
      #nt-seasonal-campaign .nt-campaign-kicker{
        background:linear-gradient(100deg,rgba(255,238,191,.18),rgba(255,255,255,.08))!important;
        border-color:rgba(255,225,151,.65)!important;color:#ffe6a5!important;
      }
      #nt-seasonal-campaign .nt-campaign-btn{
        border-radius:999px!important;box-shadow:0 5px 13px rgba(0,0,0,.16)!important;
      }
      body.nt-season-active .nt-task-card{
        background:#fffefa!important;border:1px solid #dfc98f!important;
        border-radius:17px!important;box-shadow:0 8px 22px rgba(40,50,32,.07)!important;
      }
      body.nt-season-active .nt-task-card .nt-slots{
        background:#f8edcf!important;color:#35523d!important;border-color:#e4cf9a!important;
      }
      /* Admin is festive too, without inserting a public campaign banner into its workspace. */
      body.nt-admin-area .topbar{
        background:linear-gradient(108deg,#063b28 0%,#08783c 58%,#941e35 100%)!important;
        border-bottom:3px solid #d7b45e!important;color:#fff!important;
      }
      body.nt-admin-area .topbar *,body.nt-admin-area .topbar a{color:#fff!important}
      body.nt-admin-area .sidebar{
        background:linear-gradient(180deg,#063b28 0%,#075b35 65%,#7f1b31 100%)!important;
        border-right:2px solid #d7b45e!important;color:#fff!important;
      }
      body.nt-admin-area .sidebar .nav-title,body.nt-admin-area .sidebar .nav-group-label{
        color:#f5dfaa!important;
      }
      body.nt-admin-area .sidebar .nav-btn{
        color:#fff!important;border-radius:11px!important;
      }
      body.nt-admin-area .sidebar .nav-btn.active{
        background:linear-gradient(110deg,#ffe7a5,#f4d477)!important;
        color:#17452d!important;border-left:3px solid #fff0c3!important;
      }
      body.nt-admin-area .main .page-header h1,
      body.nt-admin-area .main .page-header h2{color:#17452d}
      body.nt-admin-area .login-card{
        background:linear-gradient(145deg,#fffefa,#fff4e2)!important;
        border:2px solid #d7b45e!important;border-radius:22px!important;
        box-shadow:0 18px 45px rgba(30,50,32,.16)!important;
      }
      body.nt-admin-area .login-card .logo{
        background:linear-gradient(135deg,#075a32,#0b8f3c 58%,#9b2037)!important;
        border:1px solid #d7b45e!important;color:#fff!important;
      }
      body.nt-admin-area .card,body.nt-admin-area .table-wrap,
      body.nt-admin-area .stat-strip,body.nt-admin-area .stat-card{
        border-color:#dfc98f!important;border-radius:15px!important;
        box-shadow:0 7px 20px rgba(35,48,31,.07)!important;
      }
      body.nt-admin-area .card{background:linear-gradient(145deg,#fffefa,#fff8e9)!important}
      body.nt-admin-area .primary{
        background:linear-gradient(105deg,#075a32,#0b8f3c 58%,#9b2037)!important;
        border:1px solid #d7b45e!important;color:#fff!important;
      }
      @media(max-width:650px){
        body.nt-admin-area .sidebar{border-right:0!important;border-bottom:2px solid #d7b45e!important}
      }
      @media(prefers-reduced-motion:reduce){
        body.nt-season-active #nt-seasonal-snow .nt-snowflake{animation-duration:32s!important}
      }

      /* NAIJA TASK unified Christmas finish: remove mismatched green/gold underline strips
         and give every page one consistent, calm festive component system. */
      body.nt-season-active{background-color:#fff8ed!important;color:#173b29!important}
      body.nt-season-active:before{opacity:.075!important}
      body.nt-season-active .section-heading h2:after,
      body.nt-season-active .sectionhead h2:after,
      body.nt-season-active .section-title:after,
      body.nt-season-active .section-heading:after{display:none!important;content:none!important}
      body.nt-season-active .card:not(.business-create),
      body.nt-season-active .panel,
      body.nt-season-active .section-card,
      body.nt-season-active .task-card,
      body.nt-season-active .content-card,
      body.nt-season-active .summary-card,
      body.nt-season-active .stat-card,
      body.nt-season-active .stat,
      body.nt-season-active .task-item,
      body.nt-season-active .transaction-item,
      body.nt-season-active .nt-quick-card,
      body.nt-season-active .nt-feature-row,
      body.nt-season-active .form-card,
      body.nt-season-active .settings-card,
      body.nt-season-active .profile-top,
      body.nt-season-active .faq-item,
      body.nt-season-active .question,
      body.nt-season-active .answer{
        background:linear-gradient(145deg,#fffefa 0%,#fffaf1 100%)!important;
        border:1px solid #e8ddc6!important;
        border-radius:17px!important;
        box-shadow:0 7px 20px rgba(49,57,34,.065)!important;
      }
      body.nt-season-active .stat-card:nth-child(3n+1),
      body.nt-season-active .nt-quick-card:nth-child(3n+1),
      body.nt-season-active .task-card:nth-child(3n+1){border-top:3px solid #0b713b!important}
      body.nt-season-active .stat-card:nth-child(3n+2),
      body.nt-season-active .nt-quick-card:nth-child(3n+2),
      body.nt-season-active .task-card:nth-child(3n+2){border-top:3px solid #a51f36!important}
      body.nt-season-active .stat-card:nth-child(3n),
      body.nt-season-active .nt-quick-card:nth-child(3n),
      body.nt-season-active .task-card:nth-child(3n){border-top:3px solid #d6b45b!important}
      body.nt-season-active .section-heading h2,
      body.nt-season-active .sectionhead,
      body.nt-season-active h1,body.nt-season-active h2,
      body.nt-season-active h3{color:#17452a!important}
      body.nt-season-active p,
      body.nt-season-active small,
      body.nt-season-active .muted,
      body.nt-season-active .description,
      body.nt-season-active .subtitle{color:#667568}
      body.nt-season-active button,
      body.nt-season-active .btn,
      body.nt-season-active .button,
      body.nt-season-active [type=submit],
      body.nt-season-active .primary,
      body.nt-season-active .action-btn{
        background:linear-gradient(110deg,#07552f 0%,#0b8f45 70%,#941e35 100%)!important;
        color:#fff!important;border:1px solid #d6b45b!important;
        border-radius:12px!important;box-shadow:0 4px 11px rgba(7,59,36,.13)!important;
      }
      body.nt-season-active .secondary,
      body.nt-season-active .cancel,
      body.nt-season-active .btn.start,
      body.nt-season-active .btn-lime{
        background:linear-gradient(110deg,#fff0c8,#f8e8df)!important;
        color:#17452a!important;border:1px solid #ddc98f!important;
      }
      body.nt-season-active .bottom-nav,
      body.nt-season-active .bottomnav,
      body.nt-season-active .nav{
        background:linear-gradient(105deg,#073b24 0%,#08783c 62%,#941e35 100%)!important;
        border-top:2px solid #d6b45b!important;
      }
      body.nt-season-active .bottom-nav a,
      body.nt-season-active .bottomnav a,
      body.nt-season-active .nav a{color:#fff!important}
      body.nt-season-active .bottom-nav .active,
      body.nt-season-active .bottomnav .active,
      body.nt-season-active .nav .active{
        background:#f5dfaa!important;color:#17452a!important;
      }
      body.nt-season-active input:not([type=checkbox]):not([type=radio]),
      body.nt-season-active select,body.nt-season-active textarea{
        background:#fffefa!important;border:1px solid #dfd2b4!important;color:#173b29!important;
      }
      body.nt-season-active .task-item .start-task,
      body.nt-season-active .task-card .start-task,
      body.nt-season-active .task-item .start,
      body.nt-season-active .task-card .start{box-shadow:none!important;filter:none!important}
      @media(max-width:650px){
        body.nt-season-active .card,body.nt-season-active .panel,
        body.nt-season-active .task-card,body.nt-season-active .stat-card{
          border-radius:15px!important;box-shadow:0 5px 15px rgba(49,57,34,.055)!important
        }
      }
    `;
    /* Keep the seasonal campaign, but make authentication-page actions role-specific.
       A Poster screen must never promote the Tasker signup action, or vice versa. */
    const isPosterAuth = /^(poster-login|poster-signup)\.html$/i.test(page);
    const isTaskerAuth = /^(login|signup)\.html$/i.test(page);
    const isAuth = isPosterAuth || isTaskerAuth;

    /* Restore the original Poster/Tasker access bars below the campaign.
       This is a separate, permanent homepage block; it never replaces or edits
       any existing main-page section and remains after the campaign expires. */
    let homeRoleAccess = null;
    if (isHome && !document.getElementById('nt-home-role-access')) {
      homeRoleAccess = document.createElement('section');
      homeRoleAccess.id = 'nt-home-role-access';
      homeRoleAccess.setAttribute('aria-label','Choose Poster or Tasker');
      homeRoleAccess.innerHTML = `
        <a class="nt-role-panel poster" href="/poster-dashboard.html" aria-label="Poster: promote your business">
          <span class="nt-role-copy"><span class="nt-role-name">POSTER</span><span class="nt-role-desc">Promote your business · Post tasks</span></span>
          <span class="nt-role-arrow" aria-hidden="true">›</span>
        </a>
        <div class="nt-role-links"><a href="/poster-signup.html">Create Poster Account</a><a href="/poster-login.html">Poster Log In</a></div>
        <a class="nt-role-panel tasker" href="/dashboard.html" aria-label="Tasker: complete tasks and earn">
          <span class="nt-role-copy"><span class="nt-role-name">TASKER</span><span class="nt-role-desc">Complete tasks · Earn Naira</span></span>
          <span class="nt-role-arrow" aria-hidden="true">›</span>
        </a>
        <div class="nt-role-links"><a href="/signup.html">Create Tasker Account</a><a href="/login.html">Tasker Log In</a></div>
      `;
    }

    const section = document.createElement('section');
    section.id = 'nt-seasonal-campaign';
    if (!isHome && !isTaskerDashboard) section.classList.add('nt-campaign-compact');
    if (isAuth) section.classList.add('nt-campaign-auth', isPosterAuth ? 'nt-campaign-poster' : 'nt-campaign-tasker');
    section.setAttribute('aria-label', campaign.name || 'NAIJA TASK seasonal campaign');
    const copy = document.createElement('div');
    copy.className = 'nt-campaign-copy';
    const kicker = document.createElement('span');
    kicker.className = 'nt-campaign-kicker';
    kicker.textContent = '🎄 NAIJA TASK • ' + (isHome ? 'Christmas & New Year 2026/27' : (campaign.name || 'SEASONAL CAMPAIGN'));
    const title = document.createElement('strong');
    title.className = 'nt-campaign-title';
    title.textContent = isHome ? 'THIS CHRISTMAS, LET OPPORTUNITY FIND YOU!' : (campaign.headline || 'Seasonal opportunities with NAIJA TASK');
    const desc = document.createElement('p');
    desc.className = 'nt-campaign-copytext';
    desc.textContent = isPosterAuth
      ? 'Promote your business, publish tasks and reach real taskers this festive season.'
      : isTaskerAuth
        ? 'Discover available tasks, complete them and earn rewards this festive season.'
        : (campaign.description || 'Complete tasks, earn Naira and promote your business.');
    const actions = document.createElement('div');
    actions.className = 'nt-campaign-actions';
    const poster = document.createElement('a');
    poster.className = 'nt-campaign-btn';
    poster.href = validLocalPath(campaign.poster_cta_url);
    poster.textContent = '🚀 ' + (campaign.poster_cta_label || 'POST A TASK');
    const tasker = document.createElement('a');
    tasker.className = 'nt-campaign-btn secondary';
    tasker.href = validLocalPath(campaign.tasker_cta_url);
    tasker.textContent = '🎁 ' + (campaign.tasker_cta_label || 'JOIN AS TASKER');
    /* The logged-in Tasker dashboard is not a signup or poster-acquisition page.
       Keep its campaign banner and artwork, but do not show either role CTA. */
    if (isPosterAuth) actions.append(poster);
    else if (isTaskerAuth) actions.append(tasker);
    else if (!isTaskerAreaPage && !isPosterAreaPage) actions.append(poster, tasker);
    const countdown = document.createElement('span');
    countdown.className = 'nt-campaign-countdown';
    countdown.setAttribute('aria-live','off');
    const art = document.createElement('div');
    art.className = 'nt-campaign-art';
    const img = document.createElement('img');
    img.src = validLocalPath(campaign.artwork_path);
    img.alt = 'Festive seasonal campaign artwork';
    img.loading = isHome ? 'eager' : 'lazy';
    img.decoding = 'async';
    art.append(img);
    if (actions.childElementCount) copy.append(kicker,title,desc,actions,countdown);
    else copy.append(kicker,title,desc,countdown);
    section.append(copy,art);
    if (!/^(auth-callback|yandex_c2a77bf75d610e9f)\.html$/i.test(page)) {
      if (isHome && !document.getElementById('nt-home-santa-flight')) {
        /* Keep the flying Santa and reindeer inside the actual seasonal campaign,
           not in the old hero/carousel which is positioned lower on the page. */
        section.style.position = 'relative';
        const flight = document.createElement('div');
        flight.id = 'nt-home-santa-flight';
        flight.setAttribute('aria-hidden','true');
        const sleigh = document.createElement('img');
        sleigh.src = '/assets/santa-sleigh-flight.svg?v=20261128';
        sleigh.alt = '';
        sleigh.decoding = 'async';
        sleigh.fetchPriority = 'high';
        flight.append(sleigh);
        section.append(flight);
      }
      if (isHome && homeHero && !document.getElementById('nt-home-snowman')) {
        const snowman = document.createElement('img');
        snowman.id = 'nt-home-snowman';
        snowman.src = '/assets/christmas-snowman.svg?v=20261128';
        snowman.alt = '';
        snowman.setAttribute('aria-hidden','true');
        snowman.loading = 'eager';
        snowman.decoding = 'async';
        homeHero.append(snowman);
      }
      if (!document.getElementById('nt-seasonal-snow')) {
        const snow = document.createElement('div');
        snow.id = 'nt-seasonal-snow';
        snow.setAttribute('aria-hidden','true');
        const flakeCount = window.matchMedia('(max-width: 600px)').matches ? 26 : 44;
        for (let i = 0; i < flakeCount; i++) {
          const flake = document.createElement('i');
          flake.className = 'nt-snowflake';
          const size = (i % 9 === 0 ? 5 + Math.random() * 3 : 1.5 + Math.random() * 3.5);
          flake.style.setProperty('--x', (Math.random() * 100) + 'vw');
          flake.style.setProperty('--size', size + 'px');
          flake.style.setProperty('--opacity', (0.35 + Math.random() * 0.6).toFixed(2));
          flake.style.setProperty('--blur', (size > 5 ? 1.1 : Math.random() * .45) + 'px');
          flake.style.setProperty('--duration', (14 + Math.random() * 13) + 's');
          flake.style.setProperty('--delay', (-Math.random() * 20) + 's');
          flake.style.setProperty('--sway', (12 + Math.random() * 35) + 'px');
          snow.append(flake);
        }
        document.body.append(snow);
      }
    }
    const place = () => {
      const main = document.querySelector('body > main, body > #app main, body > .main-content, main');
      const header = document.querySelector('body > header.topbar, body > header, body > .topbar, body > nav');
      /* Install the complete seasonal stylesheet before revealing the campaign markup. */
      document.head.append(style);
      if (hideCampaignBanner) return;
      /* Keep the logged-in Tasker campaign as a standalone full-width banner
         between the top navigation and dashboard main, never inside task content. */
      if (/^dashboard\.html$/i.test(page) && header) {
        header.insertAdjacentElement('afterend', section);
      } else if (/^dashboard\.html$/i.test(page) && main && main.parentElement === document.body) {
        document.body.insertBefore(section, main);
      } else if (main) {
        main.insertBefore(section, main.firstChild);
        if (isHome && homeRoleAccess && section.parentElement) section.insertAdjacentElement('afterend', homeRoleAccess);
      } else if (header) {
        header.insertAdjacentElement('afterend', section);
      } else {
        document.body.insertBefore(section, document.body.firstChild);
      }
    };
    if (document.body) place();
    else document.addEventListener('DOMContentLoaded',place,{once:true});
    const update = () => {
      const remaining = endAt - Date.now();
      if (remaining <= 0) {
        section.remove();
        style.remove();
        document.body.classList.remove('nt-season-active');
        swapBrandAssets(false);
        return;
      }
      countdown.textContent = '⏳ CAMPAIGN ENDS IN ' + formatCountdown(remaining);
    };
    update();
    window.setInterval(update,1000);
  }

  loadCampaign()
    .catch(error => {
      console.warn('[NAIJA TASK] Seasonal campaign settings unavailable; using Tasker festive fallback:',error);
      if (Date.now() < fallbackCampaignEnd) render(fallbackCampaign, new Date('2027-01-03T00:00:00+01:00').getTime());
    })
    .finally(() => {
      /* Reveal the page only after the campaign/theme has either rendered or
         been confirmed unavailable. The head guard has a timeout fallback. */
      document.documentElement.classList.remove('nt-season-pending');
    });
})();