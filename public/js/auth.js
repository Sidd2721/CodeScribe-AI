/**
 * Frontend authentication module for CodeScribe AI.
 * - Fetches runtime config from GET /api/config (never hard-codes publishable key).
 * - In ?mock=1 mode, skips Clerk and exposes a fake signed-in user.
 * - Always calls Clerk.session.getToken() per request (never caches tokens).
 */

const state = {
  config: null,
  clerk: null,
  mockMode: new URLSearchParams(window.location.search).get("mock") === "1",
  signedIn: false,
  user: null,
  onChangeCallbacks: [],
};

function notifyListeners() {
  for (const cb of state.onChangeCallbacks) {
    try {
      cb(getAuthState());
    } catch {
      // Ignore listener errors
    }
  }
}

export function onAuthChange(cb) {
  state.onChangeCallbacks.push(cb);
}

export function getAuthState() {
  return {
    mockMode: state.mockMode,
    authMode: state.config?.auth_mode || "dev",
    signedIn: state.signedIn,
    user: state.user,
    config: state.config,
  };
}

function deriveClerkFapiDomain(publishableKey) {
  if (!publishableKey || !publishableKey.includes("_")) return null;
  const parts = publishableKey.split("_");
  if (parts.length < 3) return null;
  try {
    const encoded = parts.slice(2).join("_");
    const padded = encoded + "=".repeat((4 - (encoded.length % 4)) % 4);
    const decoded = atob(padded).replace(/\$+$/, "").trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function loadClerkScript(publishableKey) {
  return new Promise((resolve, reject) => {
    if (window.Clerk) {
      resolve(window.Clerk);
      return;
    }
    const fapiDomain = deriveClerkFapiDomain(publishableKey);
    if (!fapiDomain) {
      reject(new Error("The Clerk publishable key has an invalid Frontend API domain"));
      return;
    }
    const load = (src) => new Promise((scriptResolve, scriptReject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.crossOrigin = "anonymous";
      script.onload = scriptResolve;
      script.onerror = () => scriptReject(new Error("Failed to load ClerkJS SDK"));
      document.head.appendChild(script);
    });
    load(`https://${fapiDomain}/npm/@clerk/ui@1/dist/ui.browser.js`)
      .then(() => load(`https://${fapiDomain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`))
      .then(() => {
        if (!window.Clerk) throw new Error("ClerkJS did not initialize");
        window.Clerk.__codescribePublishableKey = publishableKey;
        resolve(window.Clerk);
      })
      .catch(reject);
  });
}

export async function initAuth() {
  if (state.mockMode) {
    state.config = {
      auth_mode: "mock",
      clerk_publishable_key: null,
      ai_enabled: true,
      limits: {
        anon_max_paste_bytes: 50000,
        max_paste_bytes: 200000,
        max_upload_bytes: 4000000,
      },
    };
    state.signedIn = true;
    state.user = {
      id: "user_mock_demo",
      fullName: "Demo User (Mock)",
      email: "demo@codescribe.local",
    };
    notifyListeners();
    return getAuthState();
  }

  try {
    const res = await fetch("/api/config", { headers: { Accept: "application/json" } });
    if (res.ok) {
      state.config = await res.json();
    }
  } catch {
    state.config = { auth_mode: "dev", clerk_publishable_key: null, ai_enabled: true, limits: {} };
  }

  const pk = state.config?.clerk_publishable_key;
  if (state.config?.auth_mode === "clerk" && pk) {
    try {
      const clerk = await loadClerkScript(pk);
      await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
      state.clerk = clerk;
      state.signedIn = Boolean(clerk.user);
      state.user = clerk.user
        ? {
            id: clerk.user.id,
            fullName: clerk.user.fullName || clerk.user.username || "Signed-in User",
            email: clerk.user.primaryEmailAddress?.emailAddress || "",
          }
        : null;
      clerk.addListener(() => {
        state.signedIn = Boolean(clerk.user);
        state.user = clerk.user
          ? {
              id: clerk.user.id,
              fullName: clerk.user.fullName || clerk.user.username || "Signed-in User",
              email: clerk.user.primaryEmailAddress?.emailAddress || "",
            }
          : null;
        notifyListeners();
      });
    } catch (err) {
      console.warn("Clerk initialization unavailable:", err);
    }
  } else if (state.config?.auth_mode === "dev") {
    const devUser = localStorage.getItem("codescribe_dev_user");
    if (devUser) {
      state.signedIn = true;
      state.user = { id: devUser, fullName: devUser, email: "dev@local" };
    }
  }

  notifyListeners();
  return getAuthState();
}

export async function getAuthHeaders() {
  if (state.mockMode) {
    return {};
  }
  if (state.clerk?.session) {
    const token = await state.clerk.session.getToken();
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  }
  if (state.config?.auth_mode === "dev") {
    const devUser = localStorage.getItem("codescribe_dev_user");
    if (devUser) {
      return { "X-Dev-User": devUser };
    }
  }
  return {};
}

export async function signIn() {
  if (state.mockMode) return;
  if (state.clerk) {
    state.clerk.openSignIn();
    return;
  }
  if (state.config?.auth_mode === "dev") {
    const userId = window.prompt("Dev mode user id (e.g. user_dev_1):", "user_dev_1");
    if (userId && userId.trim()) {
      localStorage.setItem("codescribe_dev_user", userId.trim());
      state.signedIn = true;
      state.user = { id: userId.trim(), fullName: userId.trim(), email: "dev@local" };
      notifyListeners();
    }
  }
}

export async function signOut() {
  if (state.mockMode) return;
  if (state.clerk) {
    await state.clerk.signOut();
    return;
  }
  localStorage.removeItem("codescribe_dev_user");
  state.signedIn = false;
  state.user = null;
  notifyListeners();
}
