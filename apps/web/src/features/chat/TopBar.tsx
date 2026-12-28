import lockIcon from '../../assets/icons/lock.svg';
import { BrandMark } from '../../components/BrandMark';
import { StartOver } from './StartOver';

interface TopBarProps {
  fileName: string;
  onStartOver: () => void;
}

/** The chat screen's top bar (F7 5): on a phone only the name and Start over fit. */
export function TopBar({ fileName, onStartOver }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__title">
        <h1 className="topbar__heading">
          <BrandMark />
        </h1>
        <span className="topbar__file">{fileName}</span>
      </div>
      <p className="topbar__privacy">
        <img className="icon" src={lockIcon} width={16} height={16} alt="" />
        Stays in this tab
      </p>
      <StartOver onConfirm={onStartOver} />
    </header>
  );
}
