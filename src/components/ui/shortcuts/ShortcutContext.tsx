import React, { createContext, useContext } from 'react';
import type { ShortcutEvaluationContext } from '../../../utils/shortcuts';

const ShortcutAccessContext = createContext<ShortcutEvaluationContext | null>(null);

export const ShortcutAccessProvider: React.FC<{
  value: ShortcutEvaluationContext;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <ShortcutAccessContext.Provider value={value}>{children}</ShortcutAccessContext.Provider>
);

export function useShortcutAccessContext(): ShortcutEvaluationContext | null {
  return useContext(ShortcutAccessContext);
}
