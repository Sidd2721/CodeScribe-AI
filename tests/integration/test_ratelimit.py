from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from app.config import Settings
from app.quota import QuotaService
from app.ratelimit import TokenBucketLimiter
from app.security import client_fingerprint


def test_token_bucket_is_atomic_under_concurrency():
    limiter = TokenBucketLimiter(capacity=5, refill_per_second=0)

    def consume(_):
        return limiter.consume("client")

    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(consume, range(20)))
    assert sum(result[0] for result in results) == 5
    assert all(result[1] == 5 for result in results)


def test_retry_reset_and_forwarded_header_resistance():
    limiter = TokenBucketLimiter(capacity=1, refill_per_second=1)
    assert limiter.consume("client", now=100)[0]
    blocked = limiter.consume("client", now=100)
    assert blocked[0] is False and blocked[3] == 101
    assert client_fingerprint("192.0.2.1", "salt") != client_fingerprint("198.51.100.1", "salt")


def test_daily_standard_quota_is_per_user():
    quota = QuotaService(Settings(user_daily_standard_jobs=1))
    class User:
        signed_in = True
        user_id = "user-a"
    class Other:
        signed_in = True
        user_id = "user-b"
    assert quota.consume_standard_job(User())
    assert not quota.consume_standard_job(User())
    assert quota.consume_standard_job(Other())
