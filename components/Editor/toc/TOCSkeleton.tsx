import React from 'react';

/** Squelette affiché pendant le chargement de la structure. */
const TOCSkeleton = () => (
  <div className="p-3 space-y-4 animate-pulse opacity-60">
    {[1, 2, 3].map((i) => (
      <div key={i} className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded bg-gray-200" />
          <div className="h-5 bg-gray-200 rounded w-3/4" />
        </div>
        <div className="pl-6 space-y-2">
          <div className="h-4 bg-gray-100 rounded w-1/2" />
          <div className="h-4 bg-gray-100 rounded w-2/3" />
        </div>
      </div>
    ))}
  </div>
);

export default TOCSkeleton;
