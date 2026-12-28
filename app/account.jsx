/** The sign-in link, or who is signed in and how syncing is going. */
export function Account({ cloud, user, status, onSync }) {
  if (!cloud) return null;
  if (!user) return <a className="chunky" href="/sign-in">Sign in</a>; // a full page load on purpose, see app/sign-in/page.jsx
  return <div className="account">
    <p role="status">{status}<small>{user.email}</small></p>
    <button type="button" className="chunky" onClick={onSync}>Sync now</button>
    <button type="button" className="quiet" onClick={() => cloud.leave()}>Sign out</button>
  </div>;
}
