import type { ReactNode } from 'react';
import { href } from '../lib/router';
import { isDemo } from '../lib/config';
import { useActiveSession } from '../lib/session';
import { Icon, Sky } from './Sky';

export function Layout({ children, canGoBack = true }: { children: ReactNode; canGoBack?: boolean }) {
  const session = useActiveSession();
  return (
    <div className="app it-app">
      <Sky />
      <header className="topbar">
        {canGoBack && (
          <button className="it-icon-btn" aria-label="Back" onClick={() => window.history.back()}>
            <Icon name="chevron-left" />
          </button>
        )}
        <a className="topbar__brand" href={href(session ? '/route' : '/')}>
          Invisible Thread
        </a>
        <span className="topbar__meta">
          {isDemo() && <span className="badge">Demo</span>}{' '}
          {session ? `CARD ${session.cardId}` : 'NO CARD'}
        </span>
      </header>
      <main className="screen" id="main">
        {children}
      </main>
    </div>
  );
}
