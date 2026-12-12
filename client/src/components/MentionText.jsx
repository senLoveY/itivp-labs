import { Link } from 'react-router-dom';

export default function MentionText({ text, searchPattern }) {
  const content = text ?? '';
  const highlights = searchPattern ? Array.from(content.matchAll(searchPattern), match => [match.index, match.index + match[0].length]) : [];

  function renderRange(start, end) {
    if (!highlights.length) return content.slice(start, end);
    const result = [];
    let cursor = start;
    for (const [left, right] of highlights) {
      if (right <= start) continue;
      if (left >= end) break;
      const from = Math.max(left, start);
      const to = Math.min(right, end);
      result.push(content.slice(cursor, from), <mark className="post-search-match" key={from}>{content.slice(from, to)}</mark>);
      cursor = to;
    }
    return [...result, content.slice(cursor, end)];
  }
  // Keep the accepted form in sync with socket/notifyMentions.js.
  const matches = content.matchAll(/(?<![\p{L}\p{N}\p{M}._%+@-])@([a-z0-9_]{3,24})(?![\p{L}\p{N}\p{M}_@])/giu);
  const parts = [];
  let start = 0;

  for (const match of matches) {
    parts.push(renderRange(start, match.index));
    parts.push(
      <Link className="mention-link" key={match.index} to={'/users/' + match[1].toLowerCase()}
        onClick={event => event.stopPropagation()}>
        {renderRange(match.index, match.index + match[0].length)}
      </Link>
    );
    start = match.index + match[0].length;
  }

  return <>{parts}{renderRange(start, content.length)}</>;
}
