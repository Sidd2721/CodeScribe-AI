const CHANNEL_NAME = 'cs2-job-driver';

export function createDriverCoordinator(jobId) {
  const tabId = globalThis.crypto?.randomUUID?.() || `tab-${Math.random().toString(36).slice(2)}`;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  function broadcast(type, payload = {}) {
    if (!channel) return;
    try {
      channel.postMessage({ type, jobId, tabId, ts: Date.now(), ...payload });
    } catch {
      // Ignore closed channel
    }
  }

  function onMessage(handler) {
    if (!channel) return () => {};
    const listener = (evt) => {
      if (evt?.data?.jobId === jobId && evt.data.tabId !== tabId) {
        handler(evt.data);
      }
    };
    channel.addEventListener('message', listener);
    return () => channel.removeEventListener('message', listener);
  }

  async function runAsDriver(taskFn) {
    const locks = globalThis.navigator?.locks;
    if (locks && typeof locks.request === 'function') {
      let acquired = false;
      const result = await locks.request(
        `cs2-job-${jobId}`,
        { mode: 'exclusive', ifAvailable: true },
        async (lock) => {
          if (!lock) return { acquired: false, value: null };
          acquired = true;
          broadcast('driver-acquired');
          try {
            const value = await taskFn();
            return { acquired: true, value };
          } finally {
            broadcast('driver-released');
          }
        }
      );
      return result;
    }

    // Fallback when Web Locks API is unavailable
    broadcast('driver-acquired');
    try {
      const value = await taskFn();
      return { acquired: true, value };
    } finally {
      broadcast('driver-released');
    }
  }

  function close() {
    try {
      channel?.close();
    } catch {
      // Ignore
    }
  }

  return { tabId, runAsDriver, broadcast, onMessage, close };
}
