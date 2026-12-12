import UserAvatar from '../components/UserAvatar';

export default function PersonPreview({ person }) {
  return (
    <>
      <UserAvatar username={person.username} hasAvatar={person.hasAvatar} as="span" aria-hidden="true" />
      <span className="search-person-copy">
        <strong>@{person.username}</strong>
        {person.status && <span className="search-person-status">{person.status}</span>}
      </span>
    </>
  );
}
