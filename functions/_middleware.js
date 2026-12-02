import {handleGuest} from "./lib/care-guest-gateway.mjs";
const CMS_SUPABASE_URL = "https://ftvjakwogxdlxxbpfydf.supabase.co";
const CMS_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_beiimOXraRWZguAX7balCQ_HVao1o3K";
const SITE_NAV_SCRIPT = '<script src="/site-nav.js?v=20261201-image-perf" defer></script>';
const HOLIDAY_THEME_ASSETS =
  '<link rel="stylesheet" href="/site-holiday.css?v=20261202-lights">' +
  '<script src="/js/homepage-holiday.js?v=20261201-site" defer></script>';

function publicPath(pathname) {
  return pathname.toLowerCase().replace(/\/+$/, "").replace(/\.html$/, "").replace(/\/index$/, "") || "/";
}

const PUBLIC_HEADER_ROUTES = new Set([
  "/", "/about-medlife", "/about-medlife-foundation", "/articles",
  "/article-reader-v6", "/article-reader-v7", "/article-reader-v8",
  "/forum", "/forum-v2", "/forum-v3", "/gallery", "/initiatives-gallery", "/occasions",
  "/support", "/support-request", "/support-donation", "/contact", "/contact-page",
  "/join-options", "/join-us", "/joinwithus", "/current-member", "/member-join", "/members",
  "/login", "/forgot-password", "/reset-password",
  "/submit-article", "/submit-article-v2", "/submit-article-v3", "/submit-article-v4",
  "/submit-article-v5", "/submit-article-v6", "/medical-consultations"
]);

function hasPublicHeader(path) {
  return PUBLIC_HEADER_ROUTES.has(path) || /^\/(articles|activities|pages)\/[^/]+$/.test(path);
}

function appendTags(html, markup) {
  return /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, tag => markup + tag) : html + markup;
}

function ensureSiteNav(html) {
  const pattern = /<script\b[^>]*\bsrc\s*=\s*(["'])(?:[^"']*\/)?site-nav\.js(?:\?[^"']*)?\1[^>]*>\s*<\/script>/gi;
  return appendTags(html.replace(pattern, ""), SITE_NAV_SCRIPT);
}

function ensureHolidayTheme(html) {
  const stylesheet = /<link\b[^>]*\bhref\s*=\s*(["'])(?:[^"']*\/)?site-holiday\.css(?:\?[^"']*)?\1[^>]*>/gi;
  const script = /<script\b[^>]*\bsrc\s*=\s*(["'])(?:[^"']*\/)?homepage-holiday\.js(?:\?[^"']*)?\1[^>]*>\s*<\/script>/gi;
  const clean = html.replace(stylesheet, "").replace(script, "");
  return /<\/head\s*>/i.test(clean)
    ? clean.replace(/<\/head\s*>/i, end => HOLIDAY_THEME_ASSETS + end)
    : HOLIDAY_THEME_ASSETS + clean;
}

const CMS_LEGACY_ROUTES = new Set([
  "/about-medlife.html",
  "/support.html",
  "/contact.html",
  "/articles.html",
  "/gallery.html",
  "/forum-v3.html",
  "/join-options.html",
  "/membership-renewal.html",
  "/support-request.html",
  "/login.html",
  "/new-member.html",
  "/about-medlife-foundation.html",
  "/members.html",
  "/member-join.html",
  "/submit-article-v6.html",
  "/support-donation.html"
]);

async function fetchManagedLegacyPage(pathname) {
  if (!CMS_LEGACY_ROUTES.has(pathname)) return null;
  const query = new URLSearchParams({
    select: "title,body,metadata,public_url,updated_at",
    content_type: "eq.page",
    public_url: "eq." + pathname,
    limit: "1"
  });
  try {
    const response = await fetch(CMS_SUPABASE_URL + "/rest/v1/public_site_content?" + query.toString(), {
      headers: {
        apikey: CMS_SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + CMS_SUPABASE_PUBLISHABLE_KEY,
        Accept: "application/json"
      },
      cf: {cacheTtl: 0}
    });
    if (!response.ok) return {state:"error"};
    const rows = await response.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : null;
    // This function is called only for routes explicitly registered in CMS_LEGACY_ROUTES.
    // The public projection contains published rows only, so absence means the managed
    // legacy route is not currently published. This prevents archived/unpublished pages
    // from falling back to their old repository HTML.
    if (!row) return {state:"unpublished"};
    if (row.metadata?.template !== "legacy_html") return {state:"unpublished"};
    if (!String(row.body || "").trim()) return {state:"unpublished"};
    return {state:"published", row};
  } catch {
    return {state:"error"};
  }
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (["GET","HEAD"].includes(context.request.method) &&
      ["/new-member","/new-member/","/new-member.html"].includes(url.pathname.toLowerCase())) {
    return Response.redirect(new URL("/joinwithus", url.origin), 308);
  }
  let response;
  try {
    response = await context.next();
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || context.request.method === 'HEAD' || !contentType.includes('text/html')) return response;

    const path = url.pathname.toLowerCase();
    const route = publicPath(path);
    // Deliver a fresh, server-verified public readiness snapshot with the patient page.
    // No patient data or credentials are embedded; clinical writes still use the private API.
    if (route === "/medical-consultations-portal" && context.request.method === "GET") {
      const headers = new Headers(response.headers);
      headers.delete("content-length");headers.delete("etag");headers.delete("last-modified");
      headers.set("cache-control","private, no-store, no-cache, must-revalidate, max-age=0");
      headers.set("pragma","no-cache");
      let snapshot=null;
      try {
        const h=new Headers({"Origin":url.origin,"Content-Type":"application/json"});
        const ip=context.request.headers.get("CF-Connecting-IP");if(ip)h.set("CF-Connecting-IP",ip);
        const result=await handleGuest(new Request(new URL("/api/care-guest",url.origin),{method:"POST",headers:h,body:'{"action":"status","payload":{}}'}),context.env);
        if(result.ok){const d=await result.json();if(d?.connection==="verified")snapshot=d;}
      } catch {/* client can retry; never fabricate readiness */}
      const html=new Response(response.body,{status:response.status,statusText:response.statusText,headers});
      if(!snapshot)return html;
      return new HTMLRewriter().on("#status",{element(e){e.setAttribute("data-care-readiness",JSON.stringify(snapshot));}}).transform(html);
    }
    const isArticlesLibrary = route === '/articles';
    const isArticlesAdmin = route === '/articles-admin';
    const isArticleReader = route === '/article-reader-v5' || route.startsWith('/articles/');
    const isContactPage = route === '/contact';
    const isPublic = hasPublicHeader(route) || isArticleReader;
    const isManagedCmsRoute = CMS_LEGACY_ROUTES.has(path);

    if (isArticlesAdmin) {
      let html = await response.text();
      const styleTag = '<link rel="stylesheet" href="/articles-admin-layout.css?v=20260901-3">';
      const scriptTags = [
        '<script src="/articles-admin-actions.js?v=20260901-1" defer></script>',
        '<script src="/articles-admin-ai-cover.js?v=20260901-4" defer></script>',
        '<script src="/articles-admin-canonical-panel.js?v=20260901-2" defer></script>'
      ];
      if (!html.includes('/articles-admin-layout.css')) {
        html = html.includes('</head>') ? html.replace('</head>', `${styleTag}</head>`) : `${styleTag}${html}`;
      }
      for (const tag of scriptTags) {
        const marker = tag.match(/(?:src|href)="([^"]+)/)?.[1] || '';
        if (marker && !html.includes(marker)) {
          html = html.includes('</body>') ? html.replace('</body>', `${tag}</body>`) : `${html}${tag}`;
        }
      }
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.set('cache-control','no-store, no-cache, must-revalidate, max-age=0');
      headers.set('pragma','no-cache');
      return new Response(html,{status:response.status,statusText:response.statusText,headers});
    }

    if (!isPublic && !isManagedCmsRoute) return response;

    let html = await response.text();

    const managedPage = await fetchManagedLegacyPage(path);
    if (managedPage?.state === "unpublished") {
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.set('cache-control','no-store, no-cache, must-revalidate, max-age=0');
      headers.set('pragma','no-cache');
      return new Response('الصفحة غير متاحة حالياً.', {status:404, headers});
    }
    if (managedPage?.state === "published") {
      html = String(managedPage.row.body || "");
    }

    const tags = [];
    if (isArticlesLibrary) tags.push('<script src="/articles-library-canonical.js?v=20260901-2" defer></script>');
    if (isArticleReader) tags.push('<script src="/article-reader-rich-content.js?v=20260828-1" defer></script>');
    if (isContactPage) {
      const earlyStyle = '<style id="medlife-contact-no-flash">body>header.hero,body>main.wrap{visibility:hidden!important;opacity:0!important}</style>';
      html = html.includes('</head>') ? html.replace('</head>', `${earlyStyle}</head>`) : `${earlyStyle}${html}`;
      tags.push('<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="anonymous">');
      tags.push('<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin="anonymous" defer></script>');
      html = html.replace(/<script\b[^>]*\bsrc=["']\/contact-page-v11\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/gi, '');
      tags.push('<script src="/contact-page-v11.js?v=20261201-shared-nav" defer></script>');
      tags.push('<script src="/contact-complaints-modal.js?v=20261102-13" defer></script>');
    }
    const missingTags = tags.filter(tag => {
      const src = tag.match(/(?:src|href)="([^"]+)/)?.[1];
      return src && !html.includes(src);
    });
    if (missingTags.length) html = appendTags(html, missingTags.join(''));
    if (isPublic) html = ensureHolidayTheme(ensureSiteNav(html));

    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.set('cache-control','no-store, no-cache, must-revalidate, max-age=0');
    headers.set('pragma','no-cache');
    return new Response(html,{status:response.status,statusText:response.statusText,headers});
  } catch(error) {
    return response || new Response('Middleware error',{status:500});
  }
}
