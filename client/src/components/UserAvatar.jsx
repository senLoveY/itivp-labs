import { useState } from 'react';
import { avatarURL } from '../api';

export default function UserAvatar({ username, version, hasAvatar = true, className = '', as: Element = 'div', children, ...props }) {
  const [failedURL, setFailedURL] = useState('');
  const url = username && hasAvatar ? avatarURL(username, version) : '';

  return (
    <Element className={`avatar ${className}`} {...props}>
      {url && failedURL !== url ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailedURL(url)} />
      ) : username?.[0]?.toUpperCase()}
      {children}
    </Element>
  );
}
