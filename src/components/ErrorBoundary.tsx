import { Component, type ReactNode } from 'react';

/** Last line of defence: shows a recovery screen instead of a blank page. Data is never touched here. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('FINORA crashed:', err); }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="loading" style={{ minHeight: '100vh', padding: 24 }}>
      <div className="logo">F</div><h2 style={{ margin: 0 }}>Something went wrong</h2>
      <p className="mute" style={{ maxWidth: 460 }}>Your saved data is safe. Reload FINORA to continue. If this keeps happening, download a backup from Settings › Data after reloading.</p>
      <button className="btn p" onClick={() => location.reload()}>Reload FINORA</button>
      <details style={{ maxWidth: 520 }}><summary className="mute">Technical details</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{String(this.state.err?.stack || this.state.err)}</pre></details>
    </div>;
  }
}
