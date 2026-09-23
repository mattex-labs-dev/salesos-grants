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
};

export type OpenCodeGoCompletion = {
  content: string;
  model: string;
  raw: unknown;
};

export class OpenCodeGoClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenCodeGoClientOptions) {
    if (!options.apiKey.trim()) throw new Error('OpenCode Go API key is required');
    if (!options.model.trim()) throw new Error('OpenCode Go model is required');
    this.baseUrl = (options.baseUrl ?? 'https://opencode.ai/zen/go/v1').replace(/\/$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async complete(messages: readonly OpenCodeGoMessage[]): Promise<OpenCodeGoCompletion> {
    const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: this.options.model, messages }),
    });
    if (!response.ok) throw new Error(`OpenCode Go request failed with HTTP ${response.status}`);
    const raw = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      content: raw.choices?.[0]?.message?.content ?? '',
      model: raw.model ?? this.options.model,
      raw,
    };
  }
}
