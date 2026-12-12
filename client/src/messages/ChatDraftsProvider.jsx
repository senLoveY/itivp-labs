import { useState } from 'react';
import { ChatDraftsContext } from './drafts';

export default function ChatDraftsProvider({ children }) {
  const [drafts, setDrafts] = useState({});

  function changeDraft(peerId, text) {
    setDrafts(previous => {
      if (text) return { ...previous, [peerId]: text };
      const next = { ...previous };
      delete next[peerId];
      return next;
    });
  }

  return <ChatDraftsContext.Provider value={{ drafts, changeDraft }}>{children}</ChatDraftsContext.Provider>;
}
