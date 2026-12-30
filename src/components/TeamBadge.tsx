import { getInitials, textColorOn } from '../utils.js';

const STRIPE_HEIGHT = `${(6 / 28) * 100}%`;

interface TeamBadgeProps {
  name: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TeamBadge({
  name,
  primaryColor = '#1d4ed8',
  secondaryColor = '#facc15',
  size = 'md',
}: TeamBadgeProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px] rounded-lg'
      : size === 'lg'
        ? 'w-14 h-14 text-lg rounded-2xl'
        : 'w-9 h-9 text-xs rounded-xl';

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center font-display font-extrabold tracking-tight ring-2 ring-slate-300 overflow-hidden select-none`}
      style={{
        backgroundColor: primaryColor,
        backgroundImage: `linear-gradient(to top, ${secondaryColor} ${STRIPE_HEIGHT}, transparent ${STRIPE_HEIGHT})`,
        color: textColorOn(primaryColor),
      }}
      title={name}
    >
      <span className="drop-shadow-xs">{getInitials(name)}</span>
    </div>
  );
}
