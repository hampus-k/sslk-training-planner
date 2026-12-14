import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { riderLogin } from '../lib/rider';
import { useGroup } from '../lib/useGroup';

/** /a/<nyckel>: den personliga länken. Loggar in åkaren och går till Mina filmer. */
export function RiderLinkPage() {
  const { key } = useParams();
  const navigate = useNavigate();
  const [, setGroup] = useGroup();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    riderLogin(key)
      .then(([rider]) => {
        if (rider) setGroup(rider.group);
        navigate('/mina-filmer', { replace: true });
      })
      .catch((e: Error) => setError(e.message));
    // Nyckeln ska bara användas en gång per besök
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <main className="page narrow">
      {error ? (
        <div className="card empty-card">
          <h1>Länken fungerar inte</h1>
          <p>{error}</p>
          <Link className="btn btn-primary" to="/">Till passen</Link>
        </div>
      ) : (
        <p className="muted">Loggar in…</p>
      )}
    </main>
  );
}
