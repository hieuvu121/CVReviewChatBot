import type { ReactNode } from 'react';

import infoIcon from '../assets/icons/info.svg';

/** A neutral note the user should know about, such as how the CV was read (F7 4, Alert Info). */
export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="alert alert--info">
      <img className="icon" src={infoIcon} width={20} height={20} alt="" />
      <p>{children}</p>
    </div>
  );
}
