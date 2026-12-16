export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function asArray(v) {
  return Array.isArray(v) ? v : [];
}

export function asString(v, fallback = '') {
  return typeof v === 'string' ? v : fallback;
}

export function asNumber(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function asBoolean(v, fallback = false) {
  return typeof v === 'boolean' ? v : fallback;
}

export function validateJobShape(raw) {
  if (!isPlainObject(raw) || typeof raw.job_id !== 'string') {
    throw new Error('Invalid job payload: missing job_id');
  }
  return raw;
}

export function validateTreeShape(raw) {
  if (!isPlainObject(raw) || !isPlainObject(raw.root)) {
    throw new Error('Invalid tree payload: missing root');
  }
  return raw;
}

export function validateGraphShape(raw) {
  if (!isPlainObject(raw) || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) {
    throw new Error('Invalid graph payload: missing nodes or edges');
  }
  return raw;
}
