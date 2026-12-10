import { Link } from 'react-router-dom';

export default function MentionText({ text }) {
  const content = text ?? '';
  // Keep the accepted form in sync with socket/notifyMentions.js.
  const matches = content.matchAll(/(?<![\p{L}\p{N}\p{M}._%+@-])@([a-z0-9_]{3,24})(?![\p{L}\p{N}\p{M}_@])/giu);
  const parts = [];
  let start = 0;

  for (const match of matches) {
    parts.push(content.slice(start, match.index));
    parts.push(
      <Link className="mention-link" key={match.index} to={'/users/' + match[1].toLowerCase()}
        onClick={event => event.stopPropagation()}>
        {match[0]}
      </Link>
    );
    start = match.index + match[0].length;
  }

  return <>{parts}{content.slice(start)}</>;
}
