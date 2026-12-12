import { useState } from 'react';

const separator = /[.,\u00a0\u202f]/;

function RollingDigit({ digit, previousDigit, direction }) {
  const [frame, setFrame] = useState({ digit, previous: previousDigit === digit ? null : previousDigit, direction });
  if (frame.digit !== digit) setFrame({ digit, previous: frame.digit, direction });

  return (
    <span className="rolling-digit" data-direction={frame.direction}>
      {frame.previous === null ? digit : (
        <span key={frame.digit} className="rolling-digit-pair">
          <span className="rolling-digit-out">{frame.previous}</span>
          <span className="rolling-digit-in">{frame.digit}</span>
        </span>
      )}
    </span>
  );
}

export default function RollingCount({ count, hideZero = false, format = String }) {
  const [number, setNumber] = useState({ count, previous: count });
  if (number.count !== count) setNumber({ count, previous: number.count });

  const digits = hideZero && count === 0 ? '' : format(count);
  const previous = hideZero && number.previous === 0 ? '' : format(number.previous);
  const width = Math.max(digits.length, previous.length);
  const direction = count < number.previous ? 'down' : 'up';

  return (
    <span className="rolling-count" aria-hidden="true">
      {Array.from(digits.padEnd(width, ' '), (digit, index) => separator.test(digit) ? (
        <span key={index} className="rolling-separator">{digit}</span>
      ) : (
        <RollingDigit key={index} digit={digit} previousDigit={previous[index] ?? ' '} direction={direction} />
      ))}
    </span>
  );
}
