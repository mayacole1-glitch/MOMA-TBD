import type { ReactNode } from 'react';
import { href } from '../lib/router';
import { BackButton } from './ui';

/** Staff screens (admin, laser export, notices): a plain scrolling page inside the stage. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <div style={{ position: 'absolute', top: 14, left: 18, right: 26, zIndex: 3, display: 'flex', alignItems: 'center', gap: 12 }}>
        <BackButton onClick={() => window.history.back()} />
        <a className="eye" href={href('/')} style={{ textDecoration: 'none' }}>Invisible Thread</a>
      </div>
      <main className="scr legacy" id="main">{children}</main>
    </>
  );
}
