import React from "react";

const line = "rounded bg-slate-200/80 dark:bg-gray-700/70 motion-safe:animate-pulse";
const border = "border-gray-200 dark:border-gray-800";

function TableSkeleton({ gantt = false }) {
  const widths = gantt ? [256, 150, 168] : [320, 170, 120, 160, 140, 280];
  return <div className="min-w-[950px] overflow-hidden">
    <div className={`flex h-10 border-b bg-gray-50 dark:bg-gray-900 ${border}`}>
      {widths.map((width, i) => <div key={i} className={`flex shrink-0 items-center border-r px-4 ${border}`} style={{ width }}><div className={`${line} h-3 w-16`} /></div>)}
      {gantt && <div className="flex flex-1 items-center px-4"><div className={`${line} h-3 w-32`} /></div>}
    </div>
    {[0, 1].map(group => <React.Fragment key={group}>
      <div className={`flex h-9 items-center border-b bg-gray-50/70 px-4 dark:bg-gray-900/60 ${border}`}><div className={`${line} h-3 w-28`} /></div>
      {[0, 1, 2].map(row => <div key={row} className={`flex h-14 border-b ${border}`}>
        {widths.map((width, i) => <div key={i} className={`flex shrink-0 items-center border-r px-4 ${border}`} style={{ width }}>
          <div className={`${line} ${i === 0 ? "h-3.5" : "h-5"}`} style={{ width: i === 0 ? `${55 + (row % 3) * 13}%` : "65%" }} />
        </div>)}
        {gantt && <div className="relative flex-1" style={{ backgroundImage: "linear-gradient(to right, rgba(128,128,128,0.1) 1px, transparent 1px)", backgroundSize: "22px 100%" }}><div className={`${line} absolute top-3 h-8`} style={{ left: `${8 + row * 13}%`, width: `${24 + row * 4}%` }} /></div>}
      </div>)}
    </React.Fragment>)}
  </div>;
}

function CalendarSkeleton() {
  return <div className="min-w-[560px]">
    <div className={`flex h-12 items-center gap-3 border-b px-4 ${border}`}><div className={`${line} h-6 w-14`} /><div className={`${line} h-4 w-36`} /><div className={`${line} h-7 w-16`} /></div>
    <div className={`grid h-8 grid-cols-7 border-b bg-gray-50 dark:bg-gray-900 ${border}`}>{Array.from({ length: 7 }, (_, i) => <div key={i} className="flex items-center px-2"><div className={`${line} h-3 w-8`} /></div>)}</div>
    {Array.from({ length: 5 }, (_, week) => <div key={week} className="grid h-[132px] grid-cols-7">{Array.from({ length: 7 }, (_, day) => <div key={day} className={`border-b border-r p-2 ${border}`}><div className={`${line} h-4 w-5`} />{(week * 7 + day) % 3 !== 0 && <div className={`${line} mt-3 h-6 w-full`} />}</div>)}</div>)}
  </div>;
}

export default function ScheduleSkeleton({ view, label }) {
  return <div role="status" aria-label={label} aria-busy="true" className="min-h-0 flex-1 overflow-hidden"><div aria-hidden="true">{view === "calendar" ? <CalendarSkeleton /> : <TableSkeleton gantt={view !== "table"} />}</div></div>;
}
