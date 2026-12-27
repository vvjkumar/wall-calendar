import { useEffect, useRef } from 'react';
import { useData } from '../data';
import { openPlaid } from '../lib/plaidLink';
import { go } from '../lib/router';

/** Where a bank's own sign-in page returns to. It finishes the connection and goes back to Setup. */
export function ConnectBank() {
  const { toast } = useData();
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return; begun.current = true;
    openPlaid({ receivedRedirectUri: location.href })
      .then(r => { if (r !== 'closed') toast(r === 'connected' ? 'Bank connected' : 'Signed in again', undefined, 'ri-bank-line'); })
      .catch(e => toast('The bank did not connect', (e as Error).message, 'ri-error-warning-line'))
      .finally(() => go('/setup'));
  }, []);
  return <div className="boot">Finishing with your bank…</div>;
}
