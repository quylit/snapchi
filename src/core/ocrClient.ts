import type {
  AppLanguage,
  CategoryDefinition,
  ExpenseCategory,
  OcrExtractPayload,
  OcrScanOutcome,
} from '../types.ts';
import { OcrExtractPayloadSchema, createDefaultCategories } from './schemas.ts';

const DEFAULT_ENDPOINT_TIMEOUT_MS = 1200;
const MAX_ENDPOINT_TIMEOUT_MS = 1450;
const DEFAULT_GEMINI_TIMEOUT_MS = 15000;
const MAX_GEMINI_TIMEOUT_MS = 30000;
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

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toLowerCase();
}

function resolveOcrCategory(
  rawCategory: string,
  categories?: readonly CategoryDefinition[]
): ExpenseCategory {
  const activeCategories =
    categories && categories.length > 0
      ? categories
      : createDefaultCategories('VI');
  const fallbackId = activeCategories.some((c) => c.id === 'OTHER')
    ? 'OTHER'
    : (activeCategories[0]?.id ?? 'OTHER');

  const trimmed = rawCategory.trim();
  if (!trimmed) {
    return fallbackId;
  }
  const lower = trimmed.toLowerCase();
  const plain = stripDiacritics(trimmed);

  for (const cat of activeCategories) {
    if (cat.id.toLowerCase() === lower) {
      return cat.id;
    }
  }
  for (const cat of activeCategories) {
    if (
      cat.name.trim().toLowerCase() === lower ||
      stripDiacritics(cat.name) === plain
    ) {
      return cat.id;
    }
  }
  return fallbackId;
}

function parseOcrPayload(
  raw: unknown,
  categories?: readonly CategoryDefinition[]
): OcrExtractPayload | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const direct = OcrExtractPayloadSchema.safeParse(raw);
  if (direct.success) {
    return {
      amount: Math.round(direct.data.amount),
      note: direct.data.note,
      category: resolveOcrCategory(direct.data.category, categories),
    };
  }
  const nested = (raw as Record<string, unknown>).data;
  if (nested && typeof nested === 'object') {
    const parsedNested = OcrExtractPayloadSchema.safeParse(nested);
    if (parsedNested.success) {
      return {
        amount: Math.round(parsedNested.data.amount),
        note: parsedNested.data.note,
        category: resolveOcrCategory(parsedNested.data.category, categories),
      };
    }
  }
  return null;
}

function ocrMsg(lang: AppLanguage, vi: string, en: string): string {
  return lang === 'EN' ? en : vi;
}

function buildCategoryPromptList(categories?: readonly CategoryDefinition[]): {
  enumIds: string[];
  hintText: string;
} {
  const list =
    categories && categories.length > 0
      ? categories
      : createDefaultCategories('VI');
  const enumIds = list.map((c) => c.id);
  const hintText = list.map((c) => `${c.id} (${c.name})`).join(', ');
  return { enumIds, hintText };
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
  timeoutMs: number,
  categories: readonly CategoryDefinition[] | undefined,
  language: AppLanguage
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
        messageVi: ocrMsg(
          language,
          'Máy chủ OCR bận, chuyển sang nhập tay.',
          'OCR server busy, switched to manual input.'
        ),
      };
    }
    const json: unknown = await res.json();
    const payload = parseOcrPayload(json, categories);
    if (!payload) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Chưa đọc rõ hóa đơn, vui lòng nhập tay.',
          'Could not read receipt clearly, please enter manually.'
        ),
      };
    }
    return { ok: true, data: payload, source: 'ENDPOINT' };
  } catch {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        'Quá thời gian đọc hóa đơn, chuyển sang nhập tay.',
        'Receipt scan timed out, switched to manual input.'
      ),
    };
  }
}

let discoveredGeminiModel: string | null = null;

function stripJsonCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function requestGeminiModel(
  model: string,
  apiKey: string,
  imageDataUrl: string,
  timeoutMs: number,
  useSchema: boolean,
  categories: readonly CategoryDefinition[] | undefined,
  language: AppLanguage
): Promise<{ ok: true; res: Response } | { ok: false; outcome: OcrScanOutcome }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const img = extractBase64Image(imageDataUrl);
  const { enumIds, hintText } = buildCategoryPromptList(categories);
  const generationConfig: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (useSchema) {
    generationConfig.responseSchema = {
      type: 'OBJECT',
      properties: {
        amount: { type: 'NUMBER' },
        note: { type: 'STRING' },
        category: {
          type: 'STRING',
          enum: enumIds,
        },
      },
      required: ['amount', 'note', 'category'],
    };
  }

  const body = {
    contents: [
      {
        parts: [
          {
            text: `Trích xuất hóa đơn từ ảnh và chỉ trả về JSON hợp lệ dạng {"amount": <số nguyên dương VNĐ>, "note": "<ghi chú ngắn>", "category": "<một trong các id: ${hintText}>"}.`,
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
    generationConfig,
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
    return { ok: true, res };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      outcome: {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: isAbort
          ? ocrMsg(
              language,
              'Hết 15 giây chờ đọc hóa đơn, chuyển sang nhập tay.',
              '15s receipt scan timeout, switched to manual input.'
            )
          : ocrMsg(
              language,
              'Không kết nối được máy chủ Google (kiểm tra mạng hoặc tiện ích chặn quảng cáo), chuyển sang nhập tay.',
              'Cannot connect to Google AI server, switched to manual input.'
            ),
      },
    };
  }
}

async function discoverActiveFlashModel(
  apiKey: string,
  timeoutMs: number
): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { method: 'GET' },
      Math.min(timeoutMs, 8000)
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const candidates = (json.models ?? [])
      .filter(
        (m) =>
          typeof m.name === 'string' &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          /flash/i.test(m.name) &&
          !/(tts|image|audio|embedding|live)/i.test(m.name)
      )
      .map((m) => m.name!.replace(/^models\//, ''));
    if (candidates.length === 0) return null;
    const preferred =
      candidates.find((name) => /flash-lite/i.test(name)) ??
      candidates.find((name) => /flash$/i.test(name)) ??
      candidates[0];
    discoveredGeminiModel = preferred;
    return preferred;
  } catch {
    return null;
  }
}

function mapGeminiHttpError(status: number, language: AppLanguage): string {
  if (status === 401 || status === 403) {
    return ocrMsg(
      language,
      `Mã Google không đúng hoặc chưa bật quyền AI (mã ${status}), kiểm tra lại trong Cài đặt.`,
      `Invalid Google API key or AI permission disabled (${status}), check Settings.`
    );
  }
  if (status === 429) {
    return ocrMsg(
      language,
      'Mã Google tạm chạm giới hạn miễn phí (mã 429), thử lại sau vài giây.',
      'Google API rate limit reached (429), retry in a few seconds.'
    );
  }
  return ocrMsg(
    language,
    `Google từ chối yêu cầu đọc ảnh (mã ${status}), hãy kiểm tra lại mã hoặc nhập tay.`,
    `Google rejected scan request (${status}), check key or enter manually.`
  );
}

export function parseDualApiKeys(raw: string): {
  groqKey: string;
  geminiKey: string;
} {
  let groqKey = '';
  let geminiKey = '';
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  for (const token of tokens) {
    if (token.startsWith('gsk_')) {
      groqKey = token;
    } else {
      geminiKey = token;
    }
  }
  return { groqKey, geminiKey };
}

export function mergeApiKeys(existingRaw: string, incomingRaw: string): string {
  const trimmed = incomingRaw.trim();
  if (!trimmed) {
    return '';
  }
  const prev = parseDualApiKeys(existingRaw);
  const next = parseDualApiKeys(trimmed);
  const groqKey = next.groqKey || prev.groqKey;
  const geminiKey = next.geminiKey || prev.geminiKey;
  return [groqKey, geminiKey].filter(Boolean).join(', ');
}

function extractFirstJsonObject(rawText: string): string {
  const stripped = stripJsonCodeFence(rawText);
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return stripped.slice(start, end + 1);
  }
  return stripped;
}

function mapGroqHttpError(status: number, language: AppLanguage): string {
  if (status === 401 || status === 403) {
    return ocrMsg(
      language,
      `Mã Groq không đúng hoặc bị khóa (mã ${status}), kiểm tra lại trong Cài đặt.`,
      `Invalid or blocked Groq API key (${status}), check Settings.`
    );
  }
  if (status === 429) {
    return ocrMsg(
      language,
      'Mã Groq tạm chạm giới hạn miễn phí (mã 429), thử lại sau vài giây.',
      'Groq rate limit reached (429), retry in a few seconds.'
    );
  }
  return ocrMsg(
    language,
    `Groq từ chối yêu cầu đọc ảnh (mã ${status}), kiểm tra lại mã hoặc nhập tay.`,
    `Groq rejected scan request (${status}), check key or enter manually.`
  );
}

async function scanViaGroq(
  apiKey: string,
  imageDataUrl: string,
  timeoutMs: number,
  categories: readonly CategoryDefinition[] | undefined,
  language: AppLanguage
): Promise<OcrScanOutcome> {
  const groqModels = [
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
  ];
  const url = 'https://api.groq.com/openai/v1/chat/completions';
  const { hintText } = buildCategoryPromptList(categories);
  let res: Response | null = null;

  for (const model of groqModels) {
    try {
      res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: `Đọc hóa đơn trong ảnh và chỉ trả về JSON hợp lệ đúng dạng {"amount": <số nguyên dương VNĐ>, "note": "<ghi chú ngắn>", "category": "<một trong các id: ${hintText}>"}.`,
                  },
                  {
                    type: 'image_url',
                    image_url: { url: imageDataUrl },
                  },
                ],
              },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.1,
            max_tokens: 256,
          }),
        },
        timeoutMs
      );
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: isAbort
          ? ocrMsg(
              language,
              'Hết 15 giây chờ đọc hóa đơn, chuyển sang nhập tay.',
              '15s receipt scan timeout, switched to manual input.'
            )
          : ocrMsg(
              language,
              'Không kết nối được máy chủ Groq, chuyển sang nhập tay.',
              'Cannot connect to Groq server, switched to manual input.'
            ),
      };
    }

    if (res.status !== 404 && res.status !== 400 && res.status !== 429) {
      break;
    }
  }

  if (!res || !res.ok) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: mapGroqHttpError(res?.status ?? 400, language),
    };
  }

  try {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content;
    if (!text) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Chưa nhận diện được hóa đơn, vui lòng nhập tay.',
          'Receipt not recognized, please enter manually.'
        ),
      };
    }
    const payload = parseOcrPayload(
      JSON.parse(extractFirstJsonObject(text)),
      categories
    );
    if (!payload) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Dữ liệu OCR không hợp lệ, chuyển sang nhập tay.',
          'Invalid OCR data, switched to manual input.'
        ),
      };
    }
    return { ok: true, data: payload, source: 'GEMINI' };
  } catch {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        'Chưa đọc rõ hóa đơn, vui lòng nhập tay.',
        'Could not read receipt clearly, please enter manually.'
      ),
    };
  }
}

async function scanViaGemini(
  apiKey: string,
  imageDataUrl: string,
  timeoutMs: number,
  categories: readonly CategoryDefinition[] | undefined,
  language: AppLanguage
): Promise<OcrScanOutcome> {
  const baseCandidates = [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-3.6-flash',
  ];
  const orderedModels = discoveredGeminiModel
    ? [
        discoveredGeminiModel,
        ...baseCandidates.filter((m) => m !== discoveredGeminiModel),
      ]
    : baseCandidates;

  let res: Response | null = null;
  let usedModel = orderedModels[0];

  for (const model of orderedModels) {
    usedModel = model;
    let resp = await requestGeminiModel(
      model,
      apiKey,
      imageDataUrl,
      timeoutMs,
      true,
      categories,
      language
    );
    if (!resp.ok) return resp.outcome;
    res = resp.res;

    if (res.status === 400) {
      resp = await requestGeminiModel(
        model,
        apiKey,
        imageDataUrl,
        timeoutMs,
        false,
        categories,
        language
      );
      if (!resp.ok) return resp.outcome;
      res = resp.res;
    }

    if (res.status !== 404 && res.status !== 429) {
      break;
    }
  }

  if (res && res.status === 404) {
    const dynamicModel = await discoverActiveFlashModel(apiKey, timeoutMs);
    if (dynamicModel) {
      usedModel = dynamicModel;
      const resp = await requestGeminiModel(
        dynamicModel,
        apiKey,
        imageDataUrl,
        timeoutMs,
        false,
        categories,
        language
      );
      if (!resp.ok) return resp.outcome;
      res = resp.res;
    }
  }

  if (!res || !res.ok) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: mapGeminiHttpError(res?.status ?? 400, language),
    };
  }

  discoveredGeminiModel = usedModel;

  try {
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Chưa nhận diện được hóa đơn, vui lòng nhập tay.',
          'Receipt not recognized, please enter manually.'
        ),
      };
    }
    const payload = parseOcrPayload(
      JSON.parse(extractFirstJsonObject(text)),
      categories
    );
    if (!payload) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Dữ liệu OCR không hợp lệ, chuyển sang nhập tay.',
          'Invalid OCR data, switched to manual input.'
        ),
      };
    }
    return { ok: true, data: payload, source: 'GEMINI' };
  } catch {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        'Chưa đọc rõ hóa đơn, vui lòng nhập tay.',
        'Could not read receipt clearly, please enter manually.'
      ),
    };
  }
}

export async function runReceiptOcr(
  imageDataUrl: string,
  geminiApiKey: string,
  options?: {
    ocrEndpoint?: string | null;
    timeoutMs?: number;
    categories?: readonly CategoryDefinition[];
    language?: AppLanguage;
  }
): Promise<OcrScanOutcome> {
  const endpoint = options?.ocrEndpoint ?? getUrlSearchParam('ocrEndpoint');
  const language: AppLanguage = options?.language ?? 'VI';
  const categories = options?.categories;
  const isOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  if (endpoint) {
    const rawEndpointTimeout = options?.timeoutMs ?? DEFAULT_ENDPOINT_TIMEOUT_MS;
    const timeoutMs = Math.min(
      Math.max(rawEndpointTimeout, 50),
      MAX_ENDPOINT_TIMEOUT_MS
    );
    if (!isOnline && !isLocalUrl(endpoint)) {
      return {
        ok: false,
        status: 'FALLBACK_MANUAL',
        messageVi: ocrMsg(
          language,
          'Đang ngoại tuyến, chuyển sang nhập tay.',
          'Offline mode, switched to manual input.'
        ),
      };
    }
    return scanViaEndpoint(endpoint, imageDataUrl, timeoutMs, categories, language);
  }

  if (!isOnline) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        'Đang ngoại tuyến, chuyển sang nhập tay.',
        'Offline mode, switched to manual input.'
      ),
    };
  }

  const { groqKey, geminiKey } = parseDualApiKeys(geminiApiKey);
  if (!groqKey && !geminiKey) {
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        'Chưa gắn mã Groq hoặc Google trong Cài đặt — hãy nhập tay hoặc dán mã miễn phí.',
        'No Groq or Google API key set in Settings — enter manually or add a free key.'
      ),
    };
  }

  const rawTimeout = options?.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const timeoutMs = Math.min(Math.max(rawTimeout, 50), MAX_GEMINI_TIMEOUT_MS);

  if (groqKey && geminiKey) {
    const groqOutcome = await scanViaGroq(
      groqKey,
      imageDataUrl,
      timeoutMs,
      categories,
      language
    );
    if (groqOutcome.ok) {
      return groqOutcome;
    }
    const geminiOutcome = await scanViaGemini(
      geminiKey,
      imageDataUrl,
      timeoutMs,
      categories,
      language
    );
    if (geminiOutcome.ok) {
      return geminiOutcome;
    }
    return {
      ok: false,
      status: 'FALLBACK_MANUAL',
      messageVi: ocrMsg(
        language,
        `Cả Groq và Google chưa đọc được (${groqOutcome.messageVi})`,
        `Both Groq and Google could not read receipt (${groqOutcome.messageVi})`
      ),
    };
  }

  if (groqKey) {
    return scanViaGroq(groqKey, imageDataUrl, timeoutMs, categories, language);
  }

  return scanViaGemini(geminiKey, imageDataUrl, timeoutMs, categories, language);
}

export interface OcrWsBridge {
  destroy(): void;
}

export function createOptionalOcrWsBridge(
  onMessageOutcome: (outcome: OcrScanOutcome) => void,
  getCategories?: () => readonly CategoryDefinition[]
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
          const payload = parseOcrPayload(
            JSON.parse(sig),
            getCategories ? getCategories() : undefined
          );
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
