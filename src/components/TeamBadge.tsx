import { getInitials, textColorOn } from '../utils.js';

const STRIPE_HEIGHT = `${(6 / 28) * 100}%`;

const SIZE_CLASSES = {
  xs: 'w-3.5 h-3.5 rounded-sm ring-1',
  sm: 'w-7 h-7 text-[11px] rounded-lg ring-2',
  md: 'w-9 h-9 text-xs rounded-xl ring-2',
  lg: 'w-14 h-14 text-lg rounded-2xl ring-2',
};

interface TeamBadgeProps {
  name: string;
  primaryColor?: string;
  secondaryColor?: string;
  /** `xs` is a plain swatch of the team colors, for rows that already show the team's name. */
  size?: keyof typeof SIZE_CLASSES;
}

export function TeamBadge({
  name,
  primaryColor = '#1d4ed8',
  secondaryColor = '#facc15',
  size = 'md',
}: TeamBadgeProps) {
  const swatch = size === 'xs';
  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 flex items-center justify-center font-display font-extrabold tracking-tight ring-slate-300 overflow-hidden select-none`}
      style={{
        backgroundColor: primaryColor,
        backgroundImage: `linear-gradient(to top, ${secondaryColor} ${STRIPE_HEIGHT}, transparent ${STRIPE_HEIGHT})`,
        color: textColorOn(primaryColor),
      }}
      title={swatch ? undefined : name}
      aria-hidden={swatch || undefined}
    >
      {!swatch && <span className="drop-shadow-xs">{getInitials(name)}</span>}
    </div>
  );
}
