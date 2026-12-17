import { MotionConfig } from 'motion/react';
import { useState, type ReactElement } from 'react';
import { AttentionAnnouncer } from './components/AttentionAnnouncer';
import { Canvas } from './components/canvas/Canvas';
import { ConnectCliPanel } from './components/ConnectCliPanel';
import { EmptyState } from './components/EmptyState';
import { useStream } from './hooks/useStream';
import { DetailPanel } from './layout/DetailPanel';
import { Header } from './layout/Header';
import { Sidebar } from './layout/Sidebar';
import { Toolbar } from './layout/Toolbar';
import { useStore } from './store';

/** Application shell: header, sidebar, toolbar, canvas and detail panel. */
export const App = (): ReactElement => {
  useStream();
  const [connectOpen, setConnectOpen] = useState(false);
  const hasAgents = useStore((state) => Object.keys(state.agents).length > 0);
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col">
        <AttentionAnnouncer />
        <Header onConnect={() => setConnectOpen(true)} />
        <div className="relative flex min-h-0 flex-1">
          <Sidebar />
          <main className="flex min-w-0 flex-1 flex-col">
            <Toolbar />
            <div className="relative min-h-0 flex-1 bg-ink-950">
              <Canvas />
              {!hasAgents && <EmptyState onConnect={() => setConnectOpen(true)} />}
            </div>
          </main>
          <DetailPanel />
        </div>
        {connectOpen && <ConnectCliPanel onClose={() => setConnectOpen(false)} />}
      </div>
    </MotionConfig>
  );
};
