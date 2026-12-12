import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../context/ThemeContext';
import ThemePicker from '../components/ThemePicker';

function renderPicker() {
  return render(
    <ThemeProvider>
      <ThemePicker />
    </ThemeProvider>
  );
}

describe('ThemePicker', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders three theme options', () => {
    renderPicker();
    expect(screen.getByRole('button', { name: /horizon/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /field notes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /signal/i })).toBeInTheDocument();
  });

  it('defaults to horizon', () => {
    renderPicker();
    expect(screen.getByRole('button', { name: /horizon/i })).toHaveClass('active');
    expect(document.documentElement.getAttribute('data-theme')).toBe('horizon');
  });

  it('switches to fieldnotes on click', async () => {
    renderPicker();
    await userEvent.click(screen.getByRole('button', { name: /field notes/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('fieldnotes');
    expect(screen.getByRole('button', { name: /field notes/i })).toHaveClass('active');
  });

  it('switches to signal on click', async () => {
    renderPicker();
    await userEvent.click(screen.getByRole('button', { name: /signal/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('signal');
    expect(screen.getByRole('button', { name: /signal/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /horizon/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('persists theme to localStorage under tp-theme', async () => {
    renderPicker();
    await userEvent.click(screen.getByRole('button', { name: /signal/i }));
    expect(window.localStorage.getItem('tp-theme')).toBe('signal');
  });

  it('reads persisted theme on mount', () => {
    window.localStorage.setItem('tp-theme', 'fieldnotes');
    renderPicker();
    expect(screen.getByRole('button', { name: /field notes/i })).toHaveClass('active');
    expect(document.documentElement.getAttribute('data-theme')).toBe('fieldnotes');
  });

  it('falls back to horizon on invalid stored value', () => {
    window.localStorage.setItem('tp-theme', 'neon-cats');
    renderPicker();
    expect(screen.getByRole('button', { name: /horizon/i })).toHaveClass('active');
    expect(document.documentElement.getAttribute('data-theme')).toBe('horizon');
  });

  it('migrates a legacy dark preference to horizon', () => {
    window.localStorage.setItem('theme', 'dark');
    renderPicker();
    expect(screen.getByRole('button', { name: /horizon/i })).toHaveClass('active');
  });

  it('migrates a legacy light preference to fieldnotes', () => {
    window.localStorage.setItem('theme', 'light');
    renderPicker();
    expect(screen.getByRole('button', { name: /field notes/i })).toHaveClass('active');
  });

  it('clears the legacy key when a theme is chosen', async () => {
    window.localStorage.setItem('theme', 'system');
    renderPicker();
    await userEvent.click(screen.getByRole('button', { name: /signal/i }));
    expect(window.localStorage.getItem('theme')).toBeNull();
    expect(window.localStorage.getItem('tp-theme')).toBe('signal');
  });
});