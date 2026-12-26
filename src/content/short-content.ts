/**
 * Short-content hover rule.
 *
 * Very short posts ("ok", "lol", "👍", "谢谢") are rarely worth a
 * permanent translate button, but hiding translation entirely would be
 * surprising. Mature translation UIs therefore keep the button out of
 * the layout until the status is hovered/focused. 20 code points after
 * whitespace collapsing is the threshold: long enough to exclude
 * greetings/emoji/reactions, short enough that a one-sentence post still
 * gets a visible button.
 */
export const SHORT_CONTENT_MAX_CHARS = 20;

export function isShortContent(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (normalized === '') return true;
  return [...normalized].length < SHORT_CONTENT_MAX_CHARS;
}
