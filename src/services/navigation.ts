import { createContext } from 'react';

// Replace the development preview transitions with the Firebase session in /backend.
export type Access = 'signedOut' | 'locked' | 'active';
export const AccessContext = createContext<{
  access: Access;
  preview: (state: Access) => void;
}>({ access: 'signedOut', preview: () => {} });
