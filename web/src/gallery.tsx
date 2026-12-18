import { AgentStatus, Provider } from '@office/shared';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/index.css';
import { Robot } from './components/robot/Robot';
import { STATUS_STYLE } from './theme';

/** Development aid: every status side by side, for checking expressions. Not part of the app. */
const STATUSES = Object.values(AgentStatus);

const Gallery = (): ReactElement => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 180px)',
        gap: 24,
        padding: 24,
        color: '#cbd5e1',
        font: '12px sans-serif',
      }}
    >
      {STATUSES.map((status) => (
        <div
          key={status}
          data-testid={`tile-${status}`}
          style={{ background: '#1a2540', borderRadius: 12, padding: 16, textAlign: 'center' }}
        >
          <Robot status={status} provider={Provider.Droid} size={140} />
          <div>{STATUS_STYLE[status].label}</div>
        </div>
      ))}
    </div>
  );
};

createRoot(document.getElementById('root') as HTMLElement).render(<Gallery />);
