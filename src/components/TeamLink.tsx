import type { ReactNode } from 'react';
import type { ResolvedTeam } from '../../shared/types.js';
import { buildHref, handleLinkClick } from '../router.js';

/** A team's main name, leading to its page: it looks like the surrounding text until hovered. */
export function TeamLink({ team, children }: { team?: ResolvedTeam; children: ReactNode }) {
  if (!team) return <>{children}</>;
  const href = buildHref('dashboard', team.divisionId, team.id);
  return (
    <a
      href={href}
      onClick={(e) => handleLinkClick(e, href)}
      className="underline-offset-2 hover:underline focus-visible:underline"
    >
      {children}
    </a>
  );
}
