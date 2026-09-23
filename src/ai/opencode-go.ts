/**
 * Optional OpenCode Go transport.
 *
 * The grants engine remains deterministic by default. This client is an explicit,
 * provider-only boundary for callers that want AI-assisted drafting; it does not
 * evaluate eligibility, invent grant facts, or change persisted grant data.
 */
export type OpenCodeGoMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type OpenCodeGoClientOptions = {
  apiKey: string;
  model: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Per-attempt wall-clock timeout. Defaults to 15 seconds. */
  timeoutMs?: number;
};

export type OpenCodeGoCompletion = {
  content: string;
  model: string;
  raw: unknown;
};

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_MESSAGES = 100;
const MAX_MESSAGE_CONTENT = 100_000;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAYS_MS = [0, 100, 250] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function providerUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('OpenCode Go baseUrl must be an absolute http(s) URL');
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.username || parsed.password) {
    throw new Error('OpenCode Go baseUrl must be an absolute http(s) URL without credentials');
  }
  return parsed.toString().replace(/\/$/, '');
}

function validateMessages(messages: readonly OpenCodeGoMessage[]): void {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    throw new Error(`OpenCode Go messages must contain 1-${MAX_MESSAGES} items`);
  }
  let total = 0;
  for (const [index, message] of messages.entries()) {
    if (
      !message ||
      !['system', 'user', 'assistant'].includes(message.role) ||
      typeof message.content !== 'string' ||
      message.content.trim() === ''
    ) {
      throw new Error(`OpenCode Go message ${index} has an invalid role or content`);
    }
    if (message.content.length > MAX_MESSAGE_CONTENT) {
      throw new Error(`OpenCode Go message ${index} exceeds ${MAX_MESSAGE_CONTENT} characters`);
    }
    total += message.content.length;
  }
  if (total > MAX_MESSAGE_CONTENT * 2) throw new Error('OpenCode Go messages exceed the total content limit');
}

export class OpenCodeGoClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: OpenCodeGoClientOptions) {
    if (!options.apiKey.trim()) throw new Error('OpenCode Go API key is required');
    if (!options.model.trim()) throw new Error('OpenCode Go model is required');
    const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isInteger(timeout) || timeout < 1 || timeout > MAX_TIMEOUT_MS) {
      throw new Error(`OpenCode Go timeoutMs must be an integer between 1 and ${MAX_TIMEOUT_MS}`);
    }
    this.baseUrl = providerUrl(options.baseUrl ?? 'https://opencode.ai/zen/go/v1');
    this.timeoutMs = timeout;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async complete(messages: readonly OpenCodeGoMessage[]): Promise<OpenCodeGoCompletion> {
    validateMessages(messages);
    let response: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt += 1) {
      if (RETRY_DELAYS_MS[attempt]) await sleep(RETRY_DELAYS_MS[attempt]);
      try {
        response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.options.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ model: this.options.model, messages }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (response.ok || !RETRYABLE_STATUSES.has(response.status)) break;
        lastError = new Error(`OpenCode Go request failed with HTTP ${response.status}`);
      } catch (error) {
        lastError = error;
      }
      if (attempt === RETRY_DELAYS_MS.length - 1) throw lastError;
    }
    if (!response) throw lastError instanceof Error ? lastError : new Error('OpenCode Go request failed');
    if (!response.ok) throw new Error(`OpenCode Go request failed with HTTP ${response.status}`);

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new Error('OpenCode Go response was not valid JSON');
    }
    const payload = raw as {
      model?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('OpenCode Go response did not contain assistant content');
    return {
      content,
      model: typeof payload.model === 'string' && payload.model ? payload.model : this.options.model,
      raw,
    };
  }
}
