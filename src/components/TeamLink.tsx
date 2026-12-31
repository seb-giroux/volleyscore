import { createContext, useContext, type ReactNode } from 'react';
import type { ResolvedTeam } from '../../shared/types.js';
import { buildHref, isPlainLinkClick } from '../router.js';

export const TeamPreviewContext = createContext<((teamId: string) => void) | null>(null);

/** Preview on a regular click, keeping a shareable link to the team's page. */
export function TeamLink({ team, children }: { team?: ResolvedTeam; children: ReactNode }) {
  const preview = useContext(TeamPreviewContext);
  if (!team) return <>{children}</>;
  return (
    <a
      href={buildHref('dashboard', team.divisionId, team.id)}
      aria-haspopup={preview ? 'dialog' : undefined}
      onClick={(e) => {
        if (!preview || !isPlainLinkClick(e)) return;
        e.preventDefault();
        preview(team.id);
      }}
      className="underline-offset-2 hover:underline focus-visible:underline"
    >
      {children}
    </a>
  );
}
