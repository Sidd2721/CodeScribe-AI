import http from "k6/http";
import { check } from "k6";

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
const FAIL_BASE_URL = (__ENV.FAIL_BASE_URL || BASE_URL).replace(/\/$/, "");

export const options = {
  scenarios: {
    ramp_reads: {
      executor: "ramping-arrival-rate",
      startRate: 4,
      timeUnit: "1s",
      preAllocatedVUs: 10,
      maxVUs: 30,
      stages: [
        { target: 15, duration: "10s" },
        { target: 25, duration: "10s" },
        { target: 0, duration: "5s" },
      ],
      exec: "readFlow",
    },
    steady_reads: {
      executor: "constant-arrival-rate",
      rate: 20,
      timeUnit: "1s",
      duration: "15s",
      preAllocatedVUs: 15,
      maxVUs: 40,
      startTime: "25s",
      exec: "cachedReadFlow",
    },
    spike_writes: {
      executor: "constant-arrival-rate",
      rate: 10,
      timeUnit: "1s",
      duration: "10s",
      preAllocatedVUs: 15,
      maxVUs: 35,
      startTime: "40s",
      exec: "writeFlow",
    },
    cold_write_failure: {
      executor: "constant-arrival-rate",
      rate: 4,
      timeUnit: "1s",
      duration: "10s",
      preAllocatedVUs: 8,
      maxVUs: 20,
      startTime: "50s",
      exec: "coldWriteFailureFlow",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<1500"],
  },
};

export function setup() {
  const payload = JSON.stringify({
    source: {
      kind: "paste",
      code: "def alpha(x: int) -> int:\n    return x + 1\n\ndef beta(y: int) -> int:\n    return alpha(y) * 2\n",
    },
    mode: "quick",
  });
  const res = http.post(`${BASE_URL}/api/analyze`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  const body = res.json();
  const jobId = body && body.job_id ? body.job_id : null;
  let treeEtag = "";
  if (jobId) {
    const treeRes = http.get(`${BASE_URL}/api/jobs/${jobId}/tree`);
    treeEtag = treeRes.headers["ETag"] || treeRes.headers["Etag"] || "";
  }
  return { jobId, treeEtag };
}

export function readFlow(data) {
  const h = http.get(`${BASE_URL}/api/health`);
  check(h, { "health 200": (r) => r.status === 200 });

  const c = http.get(`${BASE_URL}/api/config`);
  check(c, { "config 200": (r) => r.status === 200 });

  if (data && data.jobId) {
    const ins = http.get(`${BASE_URL}/api/jobs/${data.jobId}/insights`);
    check(ins, { "insights 200": (r) => r.status === 200 });
  }
}

export function cachedReadFlow(data) {
  if (!data || !data.jobId) {
    const h = http.get(`${BASE_URL}/api/health`);
    check(h, { "health 200": (r) => r.status === 200 });
    return;
  }
  const treeHeaders = data.treeEtag ? { "If-None-Match": data.treeEtag } : {};
  const t = http.get(`${BASE_URL}/api/jobs/${data.jobId}/tree`, { headers: treeHeaders });
  check(t, { "tree 200/304": (r) => r.status === 200 || r.status === 304 });

  const ov = http.get(`${BASE_URL}/api/jobs/${data.jobId}/overview`);
  check(ov, { "overview 200": (r) => r.status === 200 });

  const diag = http.get(`${BASE_URL}/api/jobs/${data.jobId}/diagram?type=architecture`);
  check(diag, { "diagram 200": (r) => r.status === 200 });
}

export function writeFlow() {
  const unique = Math.floor(Math.random() * 1000000);
  const payload = JSON.stringify({
    source: {
      kind: "paste",
      code: `def load_test_${unique}(x: int) -> int:\n    return x + 1\n`,
    },
    mode: "quick",
  });
  const res = http.post(`${BASE_URL}/api/analyze`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  check(res, { "analyze 200": (r) => r.status === 200 });
}

export function coldWriteFailureFlow() {
  const unique = `${__VU}_${__ITER}_${Math.floor(Math.random() * 100000)}`;
  const headers = {
    "Content-Type": "application/json",
    "X-Dev-User": `k6_user_${__VU}_${__ITER}`,
  };
  const payload = JSON.stringify({
    source: {
      kind: "paste",
      code: `def fail_case_${unique}(x: int) -> int:\n    return x * 2\n`,
    },
    mode: "standard",
  });
  const res = http.post(`${FAIL_BASE_URL}/api/analyze`, payload, { headers });
  const created = check(res, { "standard analyze 202": (r) => r.status === 202 });
  if (created) {
    const jobId = res.json("job_id");
    const adv = http.post(`${FAIL_BASE_URL}/api/jobs/${jobId}/advance`, null, { headers });
    check(adv, {
      "advance 200 degraded": (r) => r.status === 200 && (r.json("done") === true || r.json("status") === "done_degraded" || r.json("status") === "done"),
    });
  }
}
