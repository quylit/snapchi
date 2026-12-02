import type { OcrExtractPayload, OcrScanOutcome } from '../types.ts';
import { OcrExtractPayloadSchema } from './schemas.ts';

const DEFAULT_OCR_TIMEOUT_MS = 1200;
const MAX_OCR_TIMEOUT_MS = 1450;
const WS_RECONNECT_DELAY_MS = 2000;

function getUrlSearchParam(name: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.location?.search) {
      return null;
    }
    const params = new URLSearchParams(window.location.search);
    const val = params.get(name);
    return val?.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function isLocalUrl(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url);
}

function extractBase64Image(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: dataUrl };
}

function parseOcrPayload(raw: unknown): OcrExtractPayload | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const direct = OcrExtractPayloadSchema.safeParse(raw);
  if (direct.success) {
    return {
      amount: Math.round(direct.data.amount),
      note: direct.data.note,
      category: direct.data.category,
    };
  }
  const nested = (raw as Record<string, unknown>).data;
  if (nested && typeof nested === 'object') {
    const parsedNested = OcrExtractPayloadSchema.safeParse(nested);
    if (parsedNested.success) {
      return {
        amount: Math.round(parsedNested.data.amount),
        note: parsedNested.data.note,
        category: parsedNested.data.category,
      };
    }
  }
  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function scanViaEndpoint(
  endpoint: string,
  imageDataUrl: string,
  timeoutMs: number
): Promise<OcrScanOutcome> {
  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl }),
      },
      timeoutMs
    );
    if (!res.ok) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Máy chủ OCR bận, chuyển sang nhập tay.',
      };
    }
    const json: unknown = await res.json();
    const payload = parseOcrPayload(json);
    if (!payload) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Chưa đọc rõ hóa đơn, vui lòng nhập tay.',
      };
    }
    return { ok: true, data: payload, source: 'ENDPOINT' };
  } catch {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: 'Quá thời gian đọc hóa đơn, chuyển sang nhập tay.',
    };
  }
}

async function scanViaGemini(
  apiKey: string,
  imageDataUrl: string,
  timeoutMs: number
): Promise<OcrScanOutcome> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const img = extractBase64Image(imageDataUrl);
  const body = {
    contents: [
      {
        parts: [
          {
            text: 'Trích xuất tổng tiền VNĐ (số nguyên dương), ghi chú ngắn tiếng Việt và nhóm (FOOD, SHOPPING, TRANSPORT, BUBBLE_TEA, OTHER) từ hóa đơn.',
          },
          {
            inlineData: {
              mimeType: img.mimeType,
              data: img.data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          amount: { type: 'NUMBER' },
          note: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['FOOD', 'SHOPPING', 'TRANSPORT', 'BUBBLE_TEA', 'OTHER'],
          },
        },
        required: ['amount', 'note', 'category'],
      },
    },
  };

  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      timeoutMs
    );
    if (!res.ok) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Không thể kết nối AI đọc hóa đơn, chuyển sang nhập tay.',
      };
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Chưa nhận diện được hóa đơn, vui lòng nhập tay.',
      };
    }
    const payload = parseOcrPayload(JSON.parse(text));
    if (!payload) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Dữ liệu OCR không hợp lệ, chuyển sang nhập tay.',
      };
    }
    return { ok: true, data: payload, source: 'GEMINI' };
  } catch {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: 'Hết giờ đọc hóa đơn, chuyển sang nhập tay.',
    };
  }
}

export async function runReceiptOcr(
  imageDataUrl: string,
  geminiApiKey: string,
  options?: { ocrEndpoint?: string | null; timeoutMs?: number }
): Promise<OcrScanOutcome> {
  const endpoint = options?.ocrEndpoint ?? getUrlSearchParam('ocrEndpoint');
  const rawTimeout = options?.timeoutMs ?? DEFAULT_OCR_TIMEOUT_MS;
  const timeoutMs = Math.min(Math.max(rawTimeout, 50), MAX_OCR_TIMEOUT_MS);
  const isOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  if (endpoint) {
    if (!isOnline && !isLocalUrl(endpoint)) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: 'Đang ngoại tuyến, chuyển sang nhập tay.',
      };
    }
    return scanViaEndpoint(endpoint, imageDataUrl, timeoutMs);
  }

  if (!isOnline) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: 'Đang ngoại tuyến, chuyển sang nhập tay.',
    };
  }

  const trimmedKey = geminiApiKey.trim();
  if (!trimmedKey) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: 'Chưa có mã AI đọc hóa đơn, chuyển sang nhập tay.',
    };
  }

  return scanViaGemini(trimmedKey, imageDataUrl, timeoutMs);
}

export interface OcrWsBridge {
  destroy(): void;
}

export function createOptionalOcrWsBridge(
  onMessageOutcome: (outcome: OcrScanOutcome) => void
): OcrWsBridge {
  const portParam = getUrlSearchParam('wsPort');
  if (!portParam || !/^\d+$/.test(portParam) || typeof WebSocket === 'undefined') {
    return { destroy: () => undefined };
  }
  const port = Number(portParam);
  if (port < 1 || port > 65535) {
    return { destroy: () => undefined };
  }

  let closed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  const seenSignatures = new Set<string>();

  const rememberSignature = (sig: string): boolean => {
    if (seenSignatures.has(sig)) {
      return false;
    }
    if (seenSignatures.size > 50) {
      const first = seenSignatures.values().next().value;
      if (first !== undefined) {
        seenSignatures.delete(first);
      }
    }
    seenSignatures.add(sig);
    return true;
  };

  const connect = (): void => {
    if (closed) {
      return;
    }
    try {
      socket = new WebSocket(`ws://127.0.0.1:${port}`);
      socket.onmessage = (event) => {
        if (typeof event.data !== 'string') {
          return;
        }
        const sig = event.data.trim();
        if (!sig || !rememberSignature(sig)) {
          return;
        }
        try {
          const payload = parseOcrPayload(JSON.parse(sig));
          if (payload) {
            onMessageOutcome({ ok: true, data: payload, source: 'WS' });
          }
        } catch {
          void 0;
        }
      };
      socket.onerror = () => undefined;
      socket.onclose = () => {
        if (!closed && reconnectTimer === null) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, WS_RECONNECT_DELAY_MS);
        }
      };
    } catch {
      socket = null;
    }
  };

  connect();

  return {
    destroy(): void {
      closed = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (socket) {
        try {
          socket.close();
        } catch {
          void 0;
        }
        socket = null;
      }
    },
  };
}
