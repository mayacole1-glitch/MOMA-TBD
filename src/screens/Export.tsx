import { useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

export function Export() {
  const session = useActiveSession();
  if (!session) return <NoCard />;
  return (
    <>
      <span className="eyebrow">Gift shop laser</span>
      <h2>Export</h2>
      <p className="muted">Front/back preview and laser-ready SVG (cut + engrave layers, mm units) arrive in Phase 7.</p>
    </>
  );
}
