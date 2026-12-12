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
          className={`theme-picker-btn theme-picker-btn--${t}${theme === t ? ' active' : ''}`}
          onClick={() => setTheme(t)}
          aria-label={`${THEME_LABELS[t]} theme`}
          aria-pressed={theme === t}
          title={THEME_LABELS[t]}
        >
          <span className="theme-picker-swatch" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
};

export default ThemePicker;