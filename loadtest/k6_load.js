import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:5000";

export const options = {
  scenarios: {
    ramp_reads: {
      executor: "ramping-arrival-rate",
      startRate: 2,
      timeUnit: "1s",
      preAllocatedVUs: 10,
      maxVUs: 30,
      stages: [
        { target: 10, duration: "15s" },
        { target: 20, duration: "20s" },
        { target: 0, duration: "10s" },
      ],
      exec: "readFlow",
    },
    steady_reads: {
      executor: "constant-arrival-rate",
      rate: 15,
      timeUnit: "1s",
      duration: "30s",
      preAllocatedVUs: 15,
      maxVUs: 40,
      startTime: "45s",
      exec: "readFlow",
    },
    spike_writes: {
      executor: "constant-arrival-rate",
      rate: 5,
      timeUnit: "1s",
      duration: "15s",
      preAllocatedVUs: 10,
      maxVUs: 25,
      startTime: "75s",
      exec: "writeFlow",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<1500"],
  },
};

export function readFlow() {
  const h = http.get(`${BASE_URL}/api/health`);
  check(h, { "health 200": (r) => r.status === 200 });

  const c = http.get(`${BASE_URL}/api/config`);
  check(c, { "config 200": (r) => r.status === 200 });
  sleep(0.1);
}

export function writeFlow() {
  const payload = JSON.stringify({
    source: {
      kind: "paste",
      code: "def load_test(x: int) -> int:\n    return x + 1\n",
    },
    mode: "quick",
  });
  const res = http.post(`${BASE_URL}/api/analyze`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  check(res, { "analyze 200": (r) => r.status === 200 });
}
