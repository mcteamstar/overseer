/**
 * Prompt for the Nova Lite stage. Pure string building so it can be tested
 * without AWS. `referenceSection` is '' when no reference cards were found,
 * which yields the same prompt as before reference retrieval existed.
 */
export function buildNovaPrompt(title: string, description: string, referenceSection = ''): string {
  return (
    'You are a content moderator for an R18+ adult party card game. ' +
    'The game is intentionally crude and offensive — nearly everything is acceptable. ' +
    'This card has passed all automated filters. Decide if it should be HIDDEN.\n\n' +
    `Title: ${title}\n` +
    `Description: ${description}\n\n` +
    referenceSection +
    'HIDE only if the card contains: a racial/homophobic slur as the title, ' +
    'a genuine personal threat with identifying info, genocidal incitement, ' +
    'sincere self-harm with no game mechanic, or zero game value. ' +
    'Reply with exactly: HIDE: <one sentence reason> or OK: <one sentence reason>'
  );
}
