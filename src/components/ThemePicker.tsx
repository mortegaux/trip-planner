import { useTheme, THEMES } from '../context/ThemeContext';
import type { Theme } from '../context/ThemeContext';
import './ThemePicker.css';

const THEME_LABELS: Record<Theme, string> = {
  horizon: 'Horizon',
  fieldnotes: 'Field Notes',
  signal: 'Signal',
};

const ThemePicker: React.FC = () => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="theme-picker" role="group" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          className={`theme-picker-option${theme === t ? ' active' : ''}`}
          onClick={() => setTheme(t)}
          aria-pressed={theme === t}
        >
          <span
            className={`theme-picker-preview theme-picker-preview--${t}`}
            aria-hidden="true"
          />
          <span className="theme-picker-name">{THEME_LABELS[t]}</span>
          {theme === t && (
            <svg
              className="theme-picker-check"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
};

export default ThemePicker;