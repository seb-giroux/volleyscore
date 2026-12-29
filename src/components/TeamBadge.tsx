import { getInitials, textColorOn } from '../utils.js';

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
      className={`${sizeClass} relative shrink-0 flex items-center justify-center font-display font-extrabold tracking-tight shadow-sm overflow-hidden select-none`}
      style={{
        backgroundColor: primaryColor,
        color: textColorOn(primaryColor),
        boxShadow: `inset 0 0 0 2px rgba(255,255,255,0.2)`,
      }}
      title={name}
    >
      <span
        className="absolute bottom-0 left-0 right-0 h-1.5"
        style={{ backgroundColor: secondaryColor }}
      />
      <span className="relative z-10 drop-shadow-xs">{getInitials(name)}</span>
    </div>
  );
}
