/**
 * Question and answer texts may contain code, marked the usual Markdown way:
 *   `inline code`   and   ``` a block that keeps its line breaks and indentation ```
 * Everything else is plain text. Same rules as backend/app/domain/rich_text.py.
 */
const CODE_BLOCK = /```(?:[ \t]*[\w+#-]*[ \t]*\n)?([\s\S]*?)```/g;
const INLINE_CODE = /`([^`\n]+)`/g;

export function hasCode(text) {
  return text.includes('`');
}

function splitInline(text, out) {
  let position = 0;
  for (const match of text.matchAll(INLINE_CODE)) {
    if (match.index > position)
      out.push({ type: 'text', value: text.slice(position, match.index) });
    out.push({ type: 'code', value: match[1] });
    position = match.index + match[0].length;
  }
  if (position < text.length) out.push({ type: 'text', value: text.slice(position) });
}

/** "a `b`" -> [{type: 'text', value: 'a '}, {type: 'code', value: 'b'}] (also type 'block'). */
export function parseRichText(text) {
  const out = [];
  let position = 0;
  for (const match of text.matchAll(CODE_BLOCK)) {
    const code = match[1].replace(/^\n+|\s+$/g, '');
    // The block is displayed on its own lines: drop the line breaks around the marks.
    splitInline(text.slice(position, match.index).replace(/^\n|\n$/g, ''), out);
    if (code) out.push({ type: 'block', value: code });
    position = match.index + match[0].length;
  }
  splitInline(text.slice(position).replace(position > 0 ? /^\n/ : /^$/, ''), out);
  return out;
}

/** Text without the marks, on one line: labels, short previews, confirmations. */
export function plainText(text) {
  return parseRichText(text)
    .map((part) => part.value)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Two answers are duplicates when their keys match. Case and indentation matter in code. */
export function answerKey(text) {
  return hasCode(text) ? text.trim() : text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Mark the selected part of a field as code (nobody has to find the backtick key).
 * Several lines, or nothing selected in a `multiline` field, give a block.
 */
export function wrapCode(value, start, end, multiline) {
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  if (selected.includes('\n') || (!selected && multiline)) {
    const open = `${before && !before.endsWith('\n') ? '\n' : ''}\`\`\`\n`;
    const close = `\n\`\`\`${after && !after.startsWith('\n') ? '\n' : ''}`;
    const from = before.length + open.length;
    return {
      value: before + open + selected + close + after,
      selection: [from, from + selected.length],
    };
  }
  return {
    value: `${before}\`${selected}\`${after}`,
    selection: [start + 1, start + 1 + selected.length],
  };
}
