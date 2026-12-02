import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequestGet } from "../functions/api/management.js";
import { onRequest } from "../functions/api/support.js";

const origin = "https://www.medlifesy.org";
const application = {
  action: "apply",
  applicant_name: "شخص تجريبي",
  phone: "٠٩٩٠٠٠٠٠٠٠",
  governorate: "طرطوس",
  request_type: "دواء",
  need_summary: "وصف تجريبي يوضح الحاجة إلى الدعم",
  consent: true
};
const contribution = {
  action: "contribution_notice",
  case_code: "ML-EXAMPLE-CASE",
  method_code: "example",
  amount: 100.25,
  donor_contact: "0990000000",
  transaction_reference: "EXAMPLE-01",
  consent: true
};

function get(params) {
  return onRequestGet({ request: new Request(origin + "/api/management?" + params) });
}

function post(payload) {
  return onRequest({
    env: {},
    request: new Request(origin + "/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
  });
}

test("public cases are paginated against the platform's public projection", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(input);
    assert.equal(url.pathname, "/rest/v1/public_site_support_cases");
    assert.equal(url.searchParams.get("order"), "created_at.desc,source_id.asc");
    assert.equal(url.searchParams.get("status"), "in.(published,supporting,closed)");
    assert.equal(url.searchParams.get("offset"), "50");
    assert.equal(url.searchParams.get("limit"), "50");
    return Response.json([{ case_code: "ML-EXAMPLE-CASE" }]);
  });
  const response = await get("resource=support&limit=50&offset=50");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, [{ case_code: "ML-EXAMPLE-CASE" }]);
});

test("payment channels must be active", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(input);
    assert.equal(url.pathname, "/rest/v1/support_payment_methods");
    assert.equal(url.searchParams.get("is_active"), "eq.true");
    return Response.json([]);
  });
  assert.equal((await get("resource=support_payment_methods")).status, 200);
});

test("the support form forwards normalized details and a private attachment", async t => {
  const document = { name: "fixture.pdf", type: "application/pdf", base64: "JVBERi0=" };
  t.mock.method(globalThis, "fetch", async (input, options) => {
    assert.equal(new URL(input).pathname, "/rest/v1/rpc/support_submit_application");
    const { p_payload: payload } = JSON.parse(options.body);
    assert.equal(payload.phone, "0990000000");
    assert.equal(payload.consent, true);
    assert.deepEqual(payload.documents, [document]);
    return Response.json({ success: true, application_code: "MSA-20261202-AB12CD" });
  });
  const response = await post({ ...application, documents: [document] });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).application_code, "MSA-20261202-AB12CD");
});

test("the support form rejects invalid consent and incomplete details before submission", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected write"); });
  assert.equal((await post({ ...application, consent: "false" })).status, 400);
  assert.equal((await post({ ...application, need_summary: "قصير" })).status, 400);
  assert.equal((await post({ ...application, phone: "(    ) +" })).status, 400);
  assert.equal(upstream.mock.callCount(), 0);
});

test("duplicate transfer notifications return the specific message without Postgres details", async t => {
  t.mock.method(globalThis, "fetch", async (input, options) => {
    assert.equal(new URL(input).pathname, "/rest/v1/rpc/support_submit_contribution");
    assert.equal(JSON.parse(options.body).p_payload.amount, 100.25);
    return Response.json({
      code: "23505",
      message: 'duplicate key value violates unique constraint "support_unique_active_transfer_reference"',
      details: "EXAMPLE-01"
    }, { status: 409 });
  });
  const response = await post(contribution);
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /مرجع التحويل نفسه/);
});
