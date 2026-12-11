import { useParams } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import ChatInbox from './ChatInbox';
import ChatThread from './ChatThread';
import './messages.css';

export default function MessagesPage({ userId }) {
  const { t } = usePreferences();
  const { peerId: param } = useParams();
  const peerId = Number(param);
  const valid = /^[1-9]\d{0,9}$/.test(param) && peerId <= 2147483647 && peerId !== userId;

  return (
    <div className={valid ? 'messages-workspace has-thread' : 'messages-workspace'}>
      <ChatInbox userId={userId} activePeerId={valid ? peerId : null} />
      {valid ? <ChatThread key={peerId} userId={userId} peerId={peerId} /> : (
        <div className="chat-placeholder hint">
          {t(param ? 'Собеседник недоступен.' : 'Выбери диалог или найди собеседника по нику.')}
        </div>
      )}
    </div>
  );
}
