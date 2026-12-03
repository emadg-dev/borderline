import {useEffect, useState} from 'react';
import {clearActiveAccount, flushPendingRuns, removePendingRunsForUser, setActiveAccount} from '../account/sync';

interface AccountUser {
  id: string;
  username: string;
  displayName: string;
  createdAt: number;
}

type AuthMode = 'login' | 'register';

const fieldClass = 'w-full min-h-[44px] px-3 py-2 border text-base sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2';
const fieldStyle = {
  backgroundColor: 'var(--surface)',
  borderColor: 'var(--border)',
  borderRadius: 'var(--radius)',
  color: 'var(--text)',
  outlineColor: 'var(--accent)',
};

export function AccountAccess() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [user, setUser] = useState<AccountUser | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [birthYear, setBirthYear] = useState(String(new Date().getFullYear() - 18));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', {credentials: 'same-origin'})
      .then(async (response) => response.ok
        ? await response.json() as {user?: AccountUser}
        : null)
      .then((data: {user?: AccountUser} | null) => {
        if (cancelled || !data) return;
        const currentUser = data.user ?? null;
        setUser(currentUser);
        if (currentUser) setActiveAccount(currentUser.id);
        else clearActiveAccount();
      })
      .catch(() => {
        // The guest game remains fully usable when the account API is not deployed.
      });
    return () => { cancelled = true; };
  }, []);

  const resetForm = (nextMode: AuthMode) => {
    setMode(nextMode);
    setMessage('');
    setPassword('');
    setConfirmPassword('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    if (mode === 'register') {
      if (password.length < 12) {
        setMessage('Use a password with at least 12 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setMessage('The passwords do not match.');
        return;
      }
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(mode === 'register'
          ? {displayName, birthYear: Number(birthYear), password}
          : {username, password}),
      });
      const data = await response.json().catch(() => ({})) as {
        user?: AccountUser;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? (response.status === 404
          ? 'Account service is not configured on the server yet.'
          : 'Unable to complete this request.'));
      }
      setUser(data.user ?? null);
      if (data.user) setActiveAccount(data.user.id);
      setUsername(data.user?.username ?? username);
      setPassword('');
      setConfirmPassword('');
      setMessage(mode === 'register'
        ? `Account created. Your username is ${data.user?.username ?? 'shown above'}.`
        : 'You are signed in.');
    } catch (error) {
      setMessage(error instanceof Error
        ? error.message
        : 'Account service is unavailable. You can continue as a guest.');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    setMessage('');
    try {
      if (user) await flushPendingRuns(user.id);
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!response.ok) throw new Error('Could not sign out.');
      clearActiveAccount();
      setUser(null);
      setMode('login');
      setMessage('You are signed out. Your guest data remains on this device.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/auth/delete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({password: deletePassword}),
      });
      const data = await response.json().catch(() => ({})) as {error?: string};
      if (!response.ok) throw new Error(data.error ?? 'Could not delete the account.');
      if (user) removePendingRunsForUser(user.id);
      clearActiveAccount();
      setUser(null);
      setDeleteOpen(false);
      setDeletePassword('');
      setMode('login');
      setMessage('Your account has been deleted. Local guest progress remains on this device.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not delete the account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Account"
        title="Account"
        className="min-w-[44px] min-h-[44px] border px-2.5 flex items-center justify-center text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{...fieldStyle, color: 'var(--text)', backgroundColor: 'var(--surface)'}}
      >
        {user ? user.username : 'Account'}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{backgroundColor: 'rgba(0,0,0,.52)'}}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-dialog-title"
            className="w-full max-w-[420px] max-h-[90dvh] overflow-y-auto border p-5 flex flex-col gap-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="account-dialog-title" className="text-lg font-semibold">Player account</h2>
              <button type="button" onClick={() => setOpen(false)} className="min-w-[44px] min-h-[44px] border text-sm" style={fieldStyle}>Close</button>
            </div>

            {user ? (
              <div className="flex flex-col gap-3">
                <div className="p-3 border" style={{borderColor: 'var(--border)', borderRadius: 'var(--radius)', backgroundColor: 'var(--surface-muted)'}}>
                  <div className="text-xs" style={{color: 'var(--text-muted)'}}>Signed in as</div>
                  <div className="font-semibold mt-1">{user.displayName}</div>
                  <div className="text-sm mt-0.5" style={{color: 'var(--text-muted)'}}>@{user.username}</div>
                </div>
                <p className="text-xs" style={{color: 'var(--text-muted)'}}>Your account is connected. Guest progress stored on this device is not automatically uploaded or merged.</p>
                <button type="button" disabled={busy} onClick={logout} className="min-h-[44px] border px-4 text-sm font-semibold disabled:opacity-50" style={fieldStyle}>Sign out</button>
                {!deleteOpen ? (
                  <button type="button" disabled={busy} onClick={() => setDeleteOpen(true)} className="min-h-[44px] px-4 text-sm font-semibold underline underline-offset-2 disabled:opacity-50" style={{color: 'var(--danger, #b42318)'}}>Delete account</button>
                ) : (
                  <form onSubmit={deleteAccount} className="flex flex-col gap-2.5 border p-3" style={{borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
                    <p className="text-xs font-semibold">This permanently deletes your account and synced account data. It does not erase guest progress saved on this device.</p>
                    <label className="text-xs font-semibold">Confirm with your password
                      <input required type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy} onClick={() => {setDeleteOpen(false); setDeletePassword('');}} className="min-h-[42px] border text-sm" style={fieldStyle}>Cancel</button>
                      <button type="submit" disabled={busy || !deletePassword} className="min-h-[42px] px-2 text-sm font-semibold disabled:opacity-50" style={{backgroundColor: 'var(--danger, #b42318)', color: '#fff', borderRadius: 'var(--radius)'}}>{busy ? 'Please wait…' : 'Permanently delete'}</button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => resetForm('login')} aria-pressed={mode === 'login'} className="min-h-[42px] border text-sm font-semibold" style={{...fieldStyle, backgroundColor: mode === 'login' ? 'var(--surface-muted)' : 'var(--surface)', borderColor: mode === 'login' ? 'var(--accent)' : 'var(--border)'}}>Sign in</button>
                  <button type="button" onClick={() => resetForm('register')} aria-pressed={mode === 'register'} className="min-h-[42px] border text-sm font-semibold" style={{...fieldStyle, backgroundColor: mode === 'register' ? 'var(--surface-muted)' : 'var(--surface)', borderColor: mode === 'register' ? 'var(--accent)' : 'var(--border)'}}>Create account</button>
                </div>
                <form onSubmit={submit} className="flex flex-col gap-3">
                  {mode === 'register' ? (
                    <>
                      <label className="text-xs font-semibold">Name
                        <input required maxLength={60} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                      </label>
                      <label className="text-xs font-semibold">Birth year
                        <input required type="number" min="1900" max={new Date().getFullYear()} value={birthYear} onChange={(event) => setBirthYear(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                      </label>
                    </>
                  ) : (
                    <label className="text-xs font-semibold">Username
                      <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                    </label>
                  )}
                  <label className="text-xs font-semibold">Password
                    <input required type="password" minLength={mode === 'register' ? 12 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                  </label>
                  {mode === 'register' && (
                    <label className="text-xs font-semibold">Confirm password
                      <input required type="password" minLength={12} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={fieldClass + ' mt-1'} style={fieldStyle} />
                    </label>
                  )}
                  <button type="submit" disabled={busy} className="min-h-[46px] px-4 text-sm font-semibold disabled:opacity-50" style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)', borderRadius: 'var(--radius)'}}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}</button>
                </form>
                {mode === 'register' && (
                  <p className="text-xs" style={{color: 'var(--text-muted)'}}>Your birth year is not shown publicly. Password recovery is not available in this first version, so keep your password safe.</p>
                )}
              </>
            )}
            {message && <p role="status" aria-live="polite" className="text-xs p-3 border" style={{borderColor: 'var(--border)', borderRadius: 'var(--radius)', color: 'var(--text-muted)'}}>{message}</p>}
            <p className="text-[11px]" style={{color: 'var(--text-muted)'}}>You can always play without an account. Signing in does not delete or merge local guest progress.</p>
          </section>
        </div>
      )}
    </>
  );
}
