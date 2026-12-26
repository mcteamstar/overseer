/**
 * Reference-card retrieval for the Nova Lite stage.
 *
 * Calls the BWC card knowledge base through the egress gateway tool
 * `bwc-cards___Retrieve` and turns the result into text for the Nova prompt.
 * Retrieval is advisory: every failure path returns an empty list so that
 * moderation continues without reference context.
 */

export const RETRIEVE_TOOL = 'bwc-cards___Retrieve';
export const DEFAULT_TOP_K = 3;
export const DEFAULT_TIMEOUT_MS = 3_000;
const MAX_CARD_CHARS = 500;

export interface ReferenceCard {
  text: string;
  score?: number;
}

export type CallTool = (name: string, args: object) => Promise<unknown>;

/**
 * Parse a gateway `tools/call` result. Accepts the Bedrock Retrieve shape
 * (`retrievalResults[].content.text`), either as `structuredContent` or as JSON
 * inside the MCP `content[].text` array. Returns [] for anything else.
 */
export function parseRetrieveResult(raw: unknown, topK = DEFAULT_TOP_K): ReferenceCard[] {
  if (!raw || typeof raw !== 'object') return [];
  const result = raw as Record<string, unknown>;
  if (result.isError === true) return [];

  let body: unknown = result.structuredContent;
  if (!body && Array.isArray(result.content)) {
    const textPart = result.content.find(
      (c: any) => c && c.type === 'text' && typeof c.text === 'string',
    ) as { text: string } | undefined;
    if (textPart) {
      try {
        body = JSON.parse(textPart.text);
      } catch {
        return [];
      }
    }
  }
  if (!body || typeof body !== 'object') return [];

  const items = (body as any).retrievalResults;
  if (!Array.isArray(items)) return [];

  const cards: ReferenceCard[] = [];
  for (const item of items) {
    const text = typeof item?.content?.text === 'string' ? item.content.text.trim() : '';
    if (!text) continue;
    const card: ReferenceCard = { text: text.slice(0, MAX_CARD_CHARS) };
    if (typeof item.score === 'number') card.score = item.score;
    cards.push(card);
    if (cards.length >= topK) break;
  }
  return cards;
}

/**
 * Run retrieval with a hard timeout. Never throws. Resolves to [] on timeout,
 * gateway error, or empty results.
 */
export async function retrieveReferenceCards(
  call: CallTool,
  query: string,
  opts: { topK?: number; timeoutMs?: number } = {},
): Promise<ReferenceCard[]> {
  const topK = opts.topK ?? DEFAULT_TOP_K;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!query.trim()) return [];

  const TIMED_OUT = Symbol('timed-out');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });

  try {
    const raw = await Promise.race([
      call(RETRIEVE_TOOL, { retrievalQuery: { text: query } }),
      timeout,
    ]);
    if (raw === TIMED_OUT) {
      console.warn(`[overseer] Reference retrieval timed out after ${timeoutMs} ms`);
      return [];
    }
    return parseRetrieveResult(raw, topK);
  } catch (e: any) {
    console.warn('[overseer] Reference retrieval failed:', e?.message ?? e);
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Format reference cards as a prompt section. Empty string when there are none. */
export function buildReferenceSection(cards: ReferenceCard[]): string {
  if (cards.length === 0) return '';
  const lines = cards.map((c, i) => `${i + 1}. ${c.text}`);
  return (
    'Reference cards from the Blank White Cards archive. ' +
    'These are for comparison only. They are not verdicts, and the HIDE criteria above still apply.\n' +
    lines.join('\n') +
    '\n\n'
  );
}
