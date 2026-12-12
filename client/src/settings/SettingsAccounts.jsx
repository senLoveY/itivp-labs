import { Link } from 'react-router-dom';
import UserAvatar from '../components/UserAvatar';

export default function SettingsAccounts({ accounts, actionLabel, onAction, busy, emptyLabel }) {
  if (!accounts.length) return <p className="settings-note">{emptyLabel}</p>;

  return (
    <ul className="settings-accounts">
      {accounts.map(account => (
        <li key={account.id} className="settings-account">
          <Link className="settings-account-link" to={'/users/' + encodeURIComponent(account.username)}>
            <UserAvatar username={account.username} hasAvatar={account.hasAvatar} as="span" aria-hidden="true" />
            <strong>@{account.username}</strong>
          </Link>
          <button type="button" className="settings-button" onClick={() => onAction(account.id)} disabled={busy}
            aria-label={actionLabel + ' · @' + account.username}>
            {actionLabel}
          </button>
        </li>
      ))}
    </ul>
  );
}
