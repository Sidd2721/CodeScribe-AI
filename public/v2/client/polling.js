import { createDriverCoordinator } from './locks.js';

// Worker-backed timer keeps polling active when browser tab is hidden/throttled
function createBackgroundDelay() {
  let worker = null;
  let seq = 0;
  const pending = new Map();

  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
    try {
      const code = `self.onmessage = function(e) { setTimeout(function() { self.postMessage(e.data); }, e.data.ms); };`;
      const blob = new Blob([code], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = (evt) => {
        const cb = pending.get(evt.data?.id);
        if (cb) {
          pending.delete(evt.data.id);
          cb();
        }
      };
    } catch {
      worker = null;
    }
  }

  function wait(ms, signal) {
    if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    return new Promise((resolve, reject) => {
      const id = ++seq;
      let fallbackTimer = null;

      const cleanup = () => {
        pending.delete(id);
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      const finish = () => {
        cleanup();
        resolve();
      };

      if (worker) {
        pending.set(id, finish);
        worker.postMessage({ id, ms });
      } else {
        fallbackTimer = setTimeout(finish, ms);
      }
    });
  }

  function destroy() {
    try {
      worker?.terminate();
    } catch {
      // Ignore
    }
    pending.clear();
  }

  return { wait, destroy };
}

export async function driveJobToCompletion({
  jobId,
  advanceJob,
  getJob,
  onProgress,
  signal,
  minPollMs = 150,
  maxBackoffMs = 30000,
}) {
  const coordinator = createDriverCoordinator(jobId);
  const timer = createBackgroundDelay();
  const stopListen = coordinator.onMessage((msg) => {
    if (msg.type === 'job-update' && msg.job) {
      onProgress?.(msg.job);
    }
  });

  try {
    const res = await coordinator.runAsDriver(async () => {
      let backoffMs = 1000;
      while (!signal?.aborted) {
        let state;
        try {
          state = await advanceJob(jobId, { signal });
          backoffMs = 1000;
        } catch (err) {
          if (err?.name === 'AbortError' || signal?.aborted) throw err;
          if (err?.status === 429 || err?.status === 503) {
            const retryMs = err.retryAfter != null ? Math.max(500, err.retryAfter * 1000) : backoffMs;
            backoffMs = Math.min(maxBackoffMs, backoffMs * 2);
            await timer.wait(retryMs, signal);
            continue;
          }
          throw err;
        }

        coordinator.broadcast('job-update', { job: state });
        onProgress?.(state);

        if (state?.done || state?.status === 'done' || state?.status === 'done_degraded' || state?.status === 'failed') {
          return state;
        }

        const waitMs = Math.max(minPollMs, Number(state?.next_poll_ms ?? 500));
        await timer.wait(waitMs, signal);
      }
      return null;
    });

    if (!res.acquired) {
      // Follower tab: poll getJob gently until another tab finishes or lock becomes free
      while (!signal?.aborted) {
        const job = await getJob(jobId, { signal });
        onProgress?.(job);
        if (job?.done || job?.status === 'done' || job?.status === 'done_degraded' || job?.status === 'failed') {
          return job;
        }
        await timer.wait(Math.max(500, Number(job?.next_poll_ms ?? 1000)), signal);
      }
    }

    return res.value;
  } finally {
    stopListen();
    timer.destroy();
    coordinator.close();
  }
}
