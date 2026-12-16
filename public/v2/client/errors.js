export class AppError extends Error {
  constructor(info = {}) {
    super(info.detail || info.title || info.message || 'Request failed');
    this.name = 'AppError';
    this.status = Number.isFinite(info.status) ? info.status : 500;
    this.code = info.code || codeFromStatus(this.status);
    this.title = info.title || titleFromStatus(this.status);
    this.detail = info.detail || '';
    this.file = info.file ?? null;
    this.line = info.line ?? null;
    this.request_id = info.request_id ?? null;
    this.retryAfter = info.retryAfter ?? null;
    this.raw = info.raw ?? null;
  }
}

export function codeFromStatus(status) {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 408:
      return 'REQUEST_TIMEOUT';
    case 409:
      return 'IDEMPOTENCY_CONFLICT';
    case 413:
      return 'INPUT_TOO_LARGE';
    case 429:
      return 'RATE_LIMITED';
    case 502:
      return 'BAD_GATEWAY';
    case 503:
      return 'OVERLOADED';
    case 504:
      return 'GATEWAY_TIMEOUT';
    default:
      return 'INTERNAL';
  }
}

function titleFromStatus(status) {
  switch (status) {
    case 401:
      return 'Authentication required';
    case 404:
      return 'Not found';
    case 408:
      return 'Request timed out';
    case 413:
      return 'Input too large';
    case 429:
      return 'Rate limit reached';
    case 502:
      return 'Upstream gateway error';
    case 503:
      return 'Service temporarily overloaded';
    case 504:
      return 'Gateway timeout';
    default:
      return 'Unexpected error';
  }
}

export function parseRetryAfter(headerValue, bodyRetrySeconds = null) {
  if (typeof bodyRetrySeconds === 'number' && Number.isFinite(bodyRetrySeconds) && bodyRetrySeconds >= 0) {
    return bodyRetrySeconds;
  }
  if (!headerValue || typeof headerValue !== 'string') return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
    return Math.max(0, diffSec);
  }
  return null;
}

export async function parseErrorResponse(response, fallbackStatus = 500) {
  const status = response?.status ?? fallbackStatus;
  const contentType = response?.headers?.get?.('content-type') || '';
  const retryHeader = response?.headers?.get?.('retry-after') || null;
  const headerReqId = response?.headers?.get?.('x-request-id') || null;

  let text = '';
  try {
    text = await response.text();
  } catch {
    text = '';
  }

  if (text && (contentType.includes('json') || text.trim().startsWith('{'))) {
    try {
      const data = JSON.parse(text);
      if (data && typeof data === 'object') {
        return new AppError({
          status: data.status ?? status,
          code: data.code || codeFromStatus(status),
          title: data.title || titleFromStatus(status),
          detail: data.detail || data.message || '',
          file: data.file ?? null,
          line: data.line ?? null,
          request_id: data.request_id || headerReqId,
          retryAfter: parseRetryAfter(retryHeader, data.retry_after_seconds ?? null),
          raw: data,
        });
      }
    } catch {
      // Fall through to non-JSON platform error handling
    }
  }

  // Non-JSON platform responses (e.g., Vercel 413/500/502/504 HTML)
  const stripped = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  return new AppError({
    status,
    code: codeFromStatus(status),
    title: titleFromStatus(status),
    detail: stripped || titleFromStatus(status),
    request_id: headerReqId,
    retryAfter: parseRetryAfter(retryHeader, null),
    raw: text || null,
  });
}
