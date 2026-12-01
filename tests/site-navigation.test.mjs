import assert from "node:assert/strict";
import {test} from "node:test";
import {onRequest} from "../functions/_middleware.js";

const html = '<!doctype html><html><head></head><body><main>MedLife</main></body></html>';

function render(path, body = html, status = 200, method = "GET") {
  return onRequest({
    request: new Request(new URL(path, "https://www.medlifesy.org"), {method}),
    next: async () => new Response(method === "HEAD" ? null : body, {
      status,
      headers: {"content-type": "text/html; charset=UTF-8"}
    })
  });
}

test("clean public routes and dynamic public pages load one shared header", async () => {
  const paths = [
    "/", "/index.html", "/about-medlife/", "/articles", "/articles/example",
    "/activities/example", "/pages/example", "/contact", "/occasions",
    "/join-options", "/joinwithus", "/current-member", "/support-request",
    "/support-donation?case=example", "/login", "/forgot-password",
    "/reset-password", "/submit-article-v6/", "/medical-consultations"
  ];
  const incoming = html.replace("</body>", [
    '<script src="./site-nav.js?v=old"></script>',
    '<script src="/site-nav.js?v=also-old"></script>',
    "</body>"
  ].join(""));
  for (const path of paths) {
    const response = await render(path, incoming);
    assert.equal(response.status, 200, path);
    const body = await response.text();
    assert.equal((body.match(/<script\b[^>]*src="\/site-nav\.js\?v=[^"]+"/g) || []).length, 1, path);
    assert.doesNotMatch(body, /v=(?:old|also-old)/, path);
  }
});

test("contact keeps its content enhancement with the shared header", async () => {
  const body = await (await render("/contact", html.replace("</head>", [
    '<script src="/contact-page-v11.js?v=old" defer></script>', "</head>"
  ].join("")))).text();
  assert.equal((body.match(/contact-page-v11\.js/g) || []).length, 1);
  assert.doesNotMatch(body, /contact-page-v11\.js\?v=old/);
  assert.match(body, /contact-complaints-modal\.js/);
  assert.match(body, /site-nav\.js/);
});

test("public pages load one version of the seasonal stylesheet and script", async () => {
  const incoming = html.replace("</head>", [
    '<link href="/site-holiday.css?v=old" rel="stylesheet">',
    '<link rel="stylesheet" href="/homepage-holiday.css">',
    "</head>"
  ].join("")).replace("</body>", '<script src="/js/homepage-holiday.js?v=old" defer></script></body>');
  for (const path of ["/", "/gallery", "/articles/example", "/pages/example"]) {
    const body = await (await render(path, incoming)).text();
    assert.equal((body.match(/site-holiday\.css\?v=/g) || []).length, 1, path);
    assert.equal((body.match(/homepage-holiday\.js\?v=/g) || []).length, 1, path);
    assert.match(body, /site-holiday\.css.*homepage-holiday\.js.*<\/head>/, path);
    assert.match(body, /href="\/homepage-holiday\.css"/, path);
    assert.doesNotMatch(body, /v=old/, path);
  }
});

test("embedded forms, demo pages, admin, redirects and HEAD retain their own responses", async () => {
  for (const path of ["/admin", "/member-dashboard", "/api/health", "/complaints?embed=1", "/medical-consultations-preview/"]) {
    assert.equal(await (await render(path)).text(), html);
  }
  assert.equal(await (await render("/articles/missing", html, 404)).text(), html);
  assert.equal(await (await render("/login", html, 200, "HEAD")).text(), "");
  const redirect = await render("/new-member");
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get("location"), "https://www.medlifesy.org/joinwithus");
});
