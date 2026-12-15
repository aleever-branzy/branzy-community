import React, { useId } from 'react';
import { TASK_PRIORITIES, TASK_PRIORITY_KEYS, normalizeTaskPriority } from '../../../utils/taskPriority';

const PATHS = {
  low: 'M960 0C943.125 101.25 890.25 78.75 885.75 186.75C881.25 274.5 796.875 284.625 728.25 327.375C677.625 360 585 470 515 540H960Z',
  medium: 'M960 190C932 168 896 142 900 96C874 118 862 148 842 150C812 125 778 57 785 26C741 61 749 123 790 165C841 217 885 268 884 326C884 370 868 395 842 410C805 395 770 350 775 305C735 345 728 405 752 455C762 490 758 515 740 540H960Z',
  high: 'M960 172C920 128 866 149 831 104C814 82 803 51 806 24C764 57 779 119 815 156C866 208 907 250 900 302C878 269 836 278 811 243C789 214 787 186 792 160C755 202 765 251 800 285C841 326 863 365 842 417C822 379 794 360 766 349C795 424 729 481 638 540H960Z',
  critical: 'M755 84Q744 84 746 96L767 285Q768 295 778 295H810Q820 295 821 285L842 96Q844 84 833 84Z M625 84Q614 84 616 96L637 285Q638 295 648 295H680Q690 295 691 285L712 96Q714 84 703 84Z',
};

export default function TaskPriorityBackground({ priority }) {
  const selected = normalizeTaskPriority(priority);
  const standardGradientId = `task-standard-fade-${useId().replace(/:/g, '')}`;
  return <div className="task-priority-background" aria-hidden="true">
    {TASK_PRIORITIES.map((value) => <svg key={value} viewBox="0 0 960 540" preserveAspectRatio="xMaxYMid meet"
      data-shape={TASK_PRIORITY_KEYS[value]} className="task-priority-shape" style={{ opacity: value === selected ? 1 : 0 }}>
      {value === 1 && <defs>
        <linearGradient id={standardGradientId} gradientUnits="userSpaceOnUse" x1="960" y1="540" x2="700" y2="80">
          <stop offset="0" stopColor="currentColor" stopOpacity="1" />
          <stop offset=".45" stopColor="currentColor" stopOpacity=".7" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>}
      <path d={PATHS[TASK_PRIORITY_KEYS[value]]} fill={value === 1 ? `url(#${standardGradientId})` : 'currentColor'} opacity=".4" />
      {value === 4 && <><circle cx="794" cy="359" r="32" fill="currentColor" opacity=".4" /><circle cx="664" cy="359" r="32" fill="currentColor" opacity=".4" /></>}
    </svg>)}
  </div>;
}

const SHAPE_VIEWBOX = { low: '515 0 445 540', medium: '710 0 250 540', high: '630 0 330 540', critical: '600 40 300 410' };
const SHAPE_COLOR = { low: '#079bb3', medium: '#f6ab00', high: '#fa590b', critical: '#ed2c44' };

export function PriorityShape({ priority, className, align = 'xMidYMid' }) {
  const value = normalizeTaskPriority(priority);
  const key = TASK_PRIORITY_KEYS[value];
  const gradientId = `priority-shape-fade-${useId().replace(/:/g, '')}`;
  return <svg viewBox={SHAPE_VIEWBOX[key]} preserveAspectRatio={`${align} meet`} className={className} style={{ color: SHAPE_COLOR[key] }} aria-hidden="true">
    {value === 1 && <defs>
      <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="960" y1="540" x2="700" y2="80">
        <stop offset="0" stopColor="currentColor" stopOpacity="1" />
        <stop offset=".45" stopColor="currentColor" stopOpacity=".7" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
    </defs>}
    <path d={PATHS[key]} fill={value === 1 ? `url(#${gradientId})` : 'currentColor'} opacity=".85" />
    {value === 4 && <><circle cx="794" cy="359" r="32" fill="currentColor" opacity=".85" /><circle cx="664" cy="359" r="32" fill="currentColor" opacity=".85" /></>}
  </svg>;
}
