import type { Agent } from '@office/shared';
import type { ReactElement } from 'react';
import { RecentEventRow } from './RecentEventRow';

export const RecentEvents = ({ agent }: { agent: Agent }): ReactElement => {
  const newestFirst = [...agent.recent].reverse();
  return (
    <ol className="space-y-1" aria-label="Recent events">
      {newestFirst.map((entry, index) => (
        <RecentEventRow key={`${entry.at}-${entry.text}-${index}`} entry={entry} />
      ))}
    </ol>
  );
};
