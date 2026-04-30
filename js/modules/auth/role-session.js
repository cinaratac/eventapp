const ACTIVE_ROLE_KEY = "eventapp_active_role_v1";

function isStorageAvailable(storage) {
  try {
    const key = "__eventapp_storage_test__";
    storage.setItem(key, "1");
    storage.removeItem(key);
    return true;
  } catch (_) {
    return false;
  }
}

function safeRead(storage) {
  if (!storage || !isStorageAvailable(storage)) return null;

  try {
    return storage.getItem(ACTIVE_ROLE_KEY);
  } catch (_) {
    return null;
  }
}

function getSessionStorage() {
  return typeof window !== "undefined" ? window.sessionStorage : null;
}

function getLocalStorage() {
  return typeof window !== "undefined" ? window.localStorage : null;
}

function safeWrite(storage, value) {
  if (!storage || !isStorageAvailable(storage)) return;

  try {
    storage.setItem(ACTIVE_ROLE_KEY, value);
  } catch (_) {
    // ignore storage errors
  }
}

function safeRemove(storage) {
  if (!storage || !isStorageAvailable(storage)) return;

  try {
    storage.removeItem(ACTIVE_ROLE_KEY);
  } catch (_) {
    // ignore storage errors
  }
}

export function isValidRole(role) {
  return role === "student" || role === "club";
}

function parseStoredRole(rawValue) {
  if (!rawValue) return null;

  try {
    const parsed = JSON.parse(rawValue);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.uid || !isValidRole(parsed.role)) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

export function setActiveRole(uid, role) {
  if (!uid || !isValidRole(role)) return;

  const payload = JSON.stringify({
    uid,
    role,
    updatedAt: Date.now()
  });

  safeWrite(getSessionStorage(), payload);
  safeWrite(getLocalStorage(), payload);
}

export function getActiveRole(uid) {
  if (!uid) return null;

  const fromSession = parseStoredRole(safeRead(getSessionStorage()));
  if (fromSession?.uid === uid) return fromSession.role;

  const fromLocal = parseStoredRole(safeRead(getLocalStorage()));
  if (fromLocal?.uid === uid) return fromLocal.role;

  return null;
}

export function clearActiveRole() {
  safeRemove(getSessionStorage());
  safeRemove(getLocalStorage());
}

export function resolvePreferredRole(uid, userData) {
  const activeRole = getActiveRole(uid);
  if (isValidRole(activeRole)) return activeRole;

  if (isValidRole(userData?.lastRole)) return userData.lastRole;
  if (isValidRole(userData?.role)) return userData.role;

  return null;
}

export function getRouteByRoleAndStatus(role, onboardingCompleted) {
  if (role === "student") {
    return onboardingCompleted ? "dashboard.html" : "info.html";
  }

  if (role === "club") {
    return onboardingCompleted ? "club-dashboard.html" : "club-info.html";
  }

  return "index.html";
}
