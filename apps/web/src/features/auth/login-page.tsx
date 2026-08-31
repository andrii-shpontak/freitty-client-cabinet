import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { AuthResponse, DevLoginInput, GoogleLoginInput } from '@freitty/contracts';
import { ApiError, apiFetch } from '../../lib/api-client';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { useAuth } from './auth-context';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// Whether dev-login is available is the API's decision (AUTH_DEV_LOGIN_ENABLED); the client
// only decides whether to offer it. Offer it whenever Google cannot be the way in — no client
// ID configured — and additionally on the dev server, where the Playwright suite signs in
// through this form. Tying it to "no client ID" alone meant that setting one locally silently
// removed the only entry point the tests have. VITE_DEV_LOGIN_ENABLED adds a deploy that
// wants both: the Google button for the real path, the form for a reviewer without an invite.
const SHOW_DEV_LOGIN =
  !GOOGLE_CLIENT_ID || import.meta.env.DEV || import.meta.env.VITE_DEV_LOGIN_ENABLED === 'true';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [devEmail, setDevEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/dashboard';

  const completeLogin = (response: AuthResponse) => {
    login(response);
    navigate(redirectTo, { replace: true });
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleButtonRef.current) return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const buttonHost = googleButtonRef.current;
      if (!window.google || !buttonHost) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          void (async () => {
            try {
              setError(null);
              const body: GoogleLoginInput = { idToken: response.credential };
              const auth = await apiFetch<AuthResponse>('/auth/google', {
                method: 'POST',
                body: JSON.stringify(body),
              });
              completeLogin(auth);
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Google sign-in failed');
            }
          })();
        },
      });
      window.google.accounts.id.renderButton(buttonHost, {
        theme: 'outline',
        size: 'large',
        // Fixed pixel width, so clamp to whatever the card actually has on a narrow
        // screen — otherwise the GSI button overflows the viewport below ~380px.
        width: Math.min(320, buttonHost.clientWidth || 320),
      });
    };
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
    // Google's callback closes over `completeLogin` from first render only; that's fine, it never changes identity in practice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDevLogin = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const body: DevLoginInput = { email: devEmail };
      const auth = await apiFetch<AuthResponse>('/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      completeLogin(auth);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-fc-bg-alt px-4">
      <Card className="w-full max-w-sm p-6 shadow-sm sm:p-8">
        <div className="mb-8 text-center">
          <div className="text-2xl font-extrabold tracking-tight text-fc-sidebar">
            FREITT<span className="text-fc-accent">Y</span>
          </div>
          <div className="mt-1 text-[13px] text-fc-muted">Client Cabinet</div>
        </div>

        {error && (
          <div className="mb-4 rounded-md bg-fc-badge-alert-bg px-3 py-2 text-[12px] font-medium text-fc-badge-alert-text">
            {error}
          </div>
        )}

        {GOOGLE_CLIENT_ID && <div ref={googleButtonRef} className="flex justify-center" />}

        {GOOGLE_CLIENT_ID && SHOW_DEV_LOGIN && (
          <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wide text-fc-muted">
            <span className="h-px flex-1 bg-fc-border" />
            or
            <span className="h-px flex-1 bg-fc-border" />
          </div>
        )}

        {SHOW_DEV_LOGIN && (
          <form onSubmit={handleDevLogin} className="flex flex-col gap-3">
            <div>
              <label
                htmlFor="dev-email"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-gray-700"
              >
                Email
              </label>
              <input
                id="dev-email"
                type="email"
                required
                autoComplete="email"
                value={devEmail}
                onChange={(event) => setDevEmail(event.target.value)}
                placeholder="user1@freitty.demo"
                className="w-full rounded-md border border-fc-border px-3 py-2 text-[13px] focus:border-fc-blue"
              />
            </div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
            <p className="text-center text-[11px] text-fc-muted">
              {GOOGLE_CLIENT_ID ? 'Dev login — seeded demo users' : 'Dev login — Google Sign-In not configured'}
            </p>
          </form>
        )}
      </Card>
    </div>
  );
}
