'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { Router, type Navigator, type To } from 'react-router';
import {
  ApplicationAccessProvider, RequireApplicationAccess,
} from '@pdlc/ui/auth';
import {
  applySsoSession, beginSso, completeSso, endSso, isSsoLoginRequired,
  isSsoNavigationInterruption, relaySsoCallback, restoreSso, type SsoConfig,
} from '@pdlc/ui/sso';
import { ThemeProvider } from '@pdlc/ui/lib';
import { pdlcLocales } from '@pdlc/ui/i18n';
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  ErrorState, LoadingState, PlatformHeader, PlatformLogin,
  PlatformServicesProvider, ThemeMenuItems, UserAvatar,
} from '@pdlc/ui/ui';
import {
  capturePlatformReturn, connectPlatformProduct, finishPlatformLogin, getPlatformProduct,
} from '@pdlc/ui/platform';
import type { PdlcConfiguration, PdlcIdentity, PdlcSessionResponse } from '@open-design/contracts';
import { App } from '../App';
import { confirmProductLeave, navigatePath, useRoute } from '../router';
import { useI18n } from '../i18n';
import { TrackerProjectPicker } from './TrackerProjectPicker';
import { setTrackerProject } from './tracker-context';
import { InferenceAccess } from './InferenceAccess';
import { PlatformBrand } from './PlatformBrand';
import { localProductPath, productBasePath, productPath } from '../product-path';

const boundaryKey = 'open-design:pdlc-session-boundary';
const sessionEndpoint = productPath('/api/pdlc/session');
const callbackPath = productPath('/sso/callback');
const labels = createInstance();
void labels.init({ lng: 'ru', fallbackLng: 'ru', resources: {
  en: { translation: pdlcLocales.en }, ru: { translation: pdlcLocales.ru },
}, initAsync: false, interpolation: { escapeValue: false } });

class SessionError extends Error {
  constructor(readonly status: number) { super('Не удалось подтвердить вход OpenDesign.'); }
}

async function bindSession(token: string): Promise<PdlcSessionResponse> {
  const response = await fetch(sessionEndpoint, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store', credentials: 'same-origin', redirect: 'error',
  });
  if (!response.ok) throw new SessionError(response.status);
  return response.json() as Promise<PdlcSessionResponse>;
}

function returnPath() {
  return [productPath('/login'), callbackPath].includes(window.location.pathname)
    ? productPath('/') : window.location.pathname + window.location.search + window.location.hash;
}

function platformRouter(): Navigator {
  const href = (to: To) => typeof to === 'string' ? to
    : (to.pathname ?? '/') + (to.search ?? '') + (to.hash ?? '');
  return {
    createHref: href,
    go: (delta) => window.history.go(delta),
    push: (to) => navigatePath(href(to)),
    replace: (to) => navigatePath(href(to), { replace: true }),
  };
}

export function PdlcApp() {
  const { locale } = useI18n();
  useEffect(() => { void labels.changeLanguage(locale === 'ru' ? 'ru' : 'en'); }, [locale]);
  const [configuration, setConfiguration] = useState<PdlcConfiguration | null | undefined>(window.__OD_PDLC_CONFIG__);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    void fetch(productPath('/api/pdlc/config'), { cache: 'no-store', redirect: 'error' }).then(async (response) => {
      if (!response.ok) throw new Error('Configuration unavailable');
      const value = await response.json() as PdlcConfiguration | null;
      window.__OD_PDLC_CONFIG__ = value;
      if (value) document.documentElement.setAttribute('data-pdlc', '');
      setConfiguration(value);
    }).catch(() => setError(true));
  }, []);
  useEffect(() => { if (configuration === undefined) load(); }, [configuration, load]);
  if (configuration === null) return <App />;
  const incorrectMount = configuration && (configuration.basePath ?? '') !== productBasePath;
  return <I18nextProvider i18n={labels}><ThemeProvider>
    {incorrectMount ? <ErrorState message="Адрес сборки OpenDesign не совпадает с адресом установки." />
      : error ? <ErrorState message="Не удалось загрузить конфигурацию OpenDesign." onRetry={load} />
      : configuration === undefined ? <LoadingState /> : <PlatformStudio config={configuration} />}
  </ThemeProvider></I18nextProvider>;
}

function PlatformAvatar({ account }: { account: PdlcIdentity }) {
  const [avatar, setAvatar] = useState<string | null>(null);
  useEffect(() => {
    const request = new AbortController();
    void fetch(productPath('/api/pdlc/account/presentation'), {
      signal: request.signal, credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    }).then(async (response) => {
      if (!response.ok) return;
      const { avatarPng } = await response.json() as { avatarPng: string | null };
      if (avatarPng && !request.signal.aborted) setAvatar(avatarPng);
    }).catch(() => undefined);
    return () => request.abort();
  }, []);
  return avatar ? <span role="img" aria-label={account.displayName} className="pdlc-account-avatar">
    <img alt="" src={'data:image/png;base64,' + avatar} />
  </span> : <UserAvatar name={account.displayName} userId={account.subject} size="md" />;
}

function PlatformStudio({ config }: { config: PdlcConfiguration }) {
  const { locale } = useI18n();
  const accountLabel = locale === 'ru' ? 'Аккаунт PDLC' : 'PDLC account';
  const sso = useMemo<SsoConfig>(() => ({ issuer: config.issuer, clientId: config.clientId, namespace: 'pdlc', callbackPath }), [config]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'login' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [ending, setEnding] = useState(false);
  const [authenticated, setAuthenticated] = useState<{ token: string; identity: PdlcIdentity } | null>(null);
  const token = authenticated?.token ?? null;
  const name = authenticated?.identity.displayName;
  const email = authenticated?.identity.email;
  const subject = useRef<string | null>(null);
  const generation = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  useRoute(); // The existing router is the only owner of the product location.
  const navigator = useMemo(platformRouter, []);

  const clearLocal = useCallback(() => {
    setTrackerProject('');
    generation.current++;
    setAuthenticated(null);
    setPhase('login');
  }, []);
  const signedOut = useCallback(() => {
    clearLocal();
    getPlatformProduct()?.readiness({ ready: false, error: null });
    getPlatformProduct()?.requireLogin(returnPath());
  }, [clearLocal]);

  useEffect(() => {
    const product = connectPlatformProduct({ serviceKey: config.applicationKey,
      ...(config.hostOrigin ? { portalOrigin: config.hostOrigin } : {}) });
    capturePlatformReturn(config.hostOrigin ?? undefined);
    const removeGuard = product?.addLeaveGuard(confirmProductLeave);
    const retire = product?.onRetire(clearLocal);
    return () => { removeGuard?.(); retire?.(); };
  }, [config, clearLocal]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const current = new BroadcastChannel('open-design:pdlc-logout');
    channel.current = current;
    current.onmessage = (event) => {
      if (event.data !== 'logout' && event.data !== 'identity-changed') return;
      clearLocal();
      getPlatformProduct()?.readiness({ ready: false, error: null });
      if (event.data === 'identity-changed') window.location.reload();
    };
    return () => { current.close(); channel.current = null; };
  }, [clearLocal]);

  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== boundaryKey || !subject.current) return;
      let kind: unknown;
      try { kind = JSON.parse(event.newValue ?? 'null')?.kind; }
      catch { return; }
      if (kind !== 'logout' && kind !== 'identity-changed') return;
      // Invalidation only. Profiles/tokens never enter cross-document storage,
      // and a receiver never republishes a boundary back to the sending tab.
      clearLocal();
      getPlatformProduct()?.readiness({ ready: false, error: null });
      if (kind === 'identity-changed') window.location.reload();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [clearLocal]);

  const publishBoundary = (kind: 'logout' | 'identity-changed') => {
    channel.current?.postMessage(kind);
    try { localStorage.setItem(boundaryKey, JSON.stringify({ kind, nonce: crypto.randomUUID() })); }
    catch { /* BroadcastChannel remains available when browser storage is blocked. */ }
  };

  useEffect(() => {
    const attempt = ++generation.current;
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    async function restore() {
      if (!active || attempt !== generation.current) return;
      try {
        const callback = window.location.pathname === callbackPath;
        if (callback && relaySsoCallback('pdlc', callbackPath)) return;
        const session = callback ? await completeSso(sso) : await restoreSso(sso, returnPath());
        if (!active || attempt !== generation.current) return;
        const bound = await bindSession(session.accessToken);
        if (!active || attempt !== generation.current) return;
        if (bound.identity.subject !== session.subject) throw new SessionError(503);
        if (bound.identityChanged) publishBoundary('identity-changed');
        if (subject.current && subject.current !== bound.identity.subject) {
          // A document boundary discards all upstream module caches and late reads.
          window.location.reload();
          return;
        }
        applySsoSession(session, () => {
          subject.current = bound.identity.subject;
          setAuthenticated({ token: session.accessToken, identity: bound.identity });
        });
        if (callback) {
          if (finishPlatformLogin(config.hostOrigin ?? undefined)) return;
          window.history.replaceState(window.history.state, '', productPath(session.returnTo));
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        setPhase('ready'); setError(null);
        // Refresh through the canonical silent PKCE flow, never a local refresh issuer.
        refreshTimer = setTimeout(() => void restore(), Math.max(1000, session.expiresAt - Date.now() - 30_000));
      } catch (cause) {
        if (!active || attempt !== generation.current || isSsoNavigationInterruption(cause)) return;
        if (isSsoLoginRequired(cause) || (cause instanceof SessionError && cause.status === 401)) signedOut();
        else {
          setAuthenticated(null);
          const message = cause instanceof SessionError && cause.status === 403
            ? 'Нет доступа к OpenDesign.' : 'Не удалось проверить доступ. Повторите попытку.';
          setError(message); setPhase('error');
          getPlatformProduct()?.readiness({ ready: false, error: message });
        }
      }
    }
    void restore();
    return () => { active = false; clearTimeout(refreshTimer); };
  }, [sso, config.hostOrigin, nonce, signedOut]);

  const login = () => {
    if (ending) return;
    setError(null);
    void beginSso(sso, returnPath(), { interactive: true }).catch((cause) => {
      if (!isSsoNavigationInterruption(cause)) setError('Не удалось открыть вход PDLC.');
    });
  };
  const logout = async () => {
    if (ending || !await confirmProductLeave()) return;
    setEnding(true);
    clearLocal();
    getPlatformProduct()?.readiness({ ready: false, error: null });
    publishBoundary('logout');
    try {
      await fetch(productPath('/api/pdlc/logout'), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000) });
    } catch {
      // Central Auth owns revocation. A local outage must not trap the user in
      // the shared session; every retained binding still checks that owner.
    }
    try { endSso(sso); }
    catch { setEnding(false); setError('Не удалось открыть выход PDLC. Повторите попытку.'); }
  };
  return <Router location={localProductPath(window.location.pathname) + window.location.search + window.location.hash} navigator={navigator}>
    <ApplicationAccessProvider issuer={config.issuer} token={phase === 'ready' ? token : null}
      sessionEndpoint={sessionEndpoint} onSessionExpired={signedOut}>
    <PlatformServicesProvider catalogUrl={config.catalogUrl}>
      <div className="pdlc-studio-shell" data-testid="pdlc-opendesign">
        <PlatformHeader currentServiceKey={config.applicationKey}
          leading={<PlatformBrand url={config.brandingUrl} />}
          context={phase === 'ready' && authenticated
            ? <TrackerProjectPicker key={authenticated.identity.subject} subject={authenticated.identity.subject} /> : undefined}
          actions={<DropdownMenu modal={false}><DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={accountLabel}>
              {phase === 'ready' && authenticated
                ? <PlatformAvatar key={authenticated.identity.subject} account={authenticated.identity} />
                : <span aria-hidden="true" className="pdlc-account-avatar" />}
            </Button>
          </DropdownMenuTrigger><DropdownMenuContent align="end" className="w-56">
            {phase === 'ready' && <div className="break-words px-2 py-1.5">
              <div className="text-sm font-medium text-text-primary">{name}</div>
              {name !== email && <div className="text-xs text-text-muted">{email}</div>}
            </div>}<ThemeMenuItems />
            <DropdownMenuItem disabled={ending || (phase !== 'ready' && phase !== 'error')}
              onSelect={() => void logout()}>{locale === 'ru' ? 'Выйти' : 'Sign out'}</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>} />
        {phase === 'ready' && token ? <InferenceAccess key={authenticated?.identity.subject}>
        <div className="pdlc-studio-content">
          <RequireApplicationAccess application={config.applicationKey}><App platformSubject={authenticated?.identity.subject} /></RequireApplicationAccess>
          {error && <p role="alert">{error}</p>}
        </div></InferenceAccess> : <>
        <div />
        <div className="pdlc-studio-content">
          {phase === 'login'
            ? <PlatformLogin pending={ending} error={error} onSignIn={login} />
            : phase === 'error' ? <ErrorState message={error ?? 'Не удалось проверить доступ.'}
              onRetry={() => { setPhase('loading'); setNonce((value) => value + 1); }} /> : <LoadingState />}
        </div></>}
      </div>
    </PlatformServicesProvider>
    </ApplicationAccessProvider>
  </Router>;
}
