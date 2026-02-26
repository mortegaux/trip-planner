import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../context/ThemeContext';
import ThemeToggle from '../components/ThemeToggle';

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>
  );
}

describe('ThemeToggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders three theme options', () => {
    renderToggle();
    expect(screen.getByRole('button', { name: /light/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dark/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /system/i })).toBeInTheDocument();
  });

  it('defaults to system theme', () => {
    renderToggle();
    expect(screen.getByRole('button', { name: /system/i })).toHaveClass('active');
  });

  it('switches to dark theme on click', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /dark/i })).toHaveClass('active');
  });

  it('switches to light theme on click', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /light/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('persists theme to localStorage', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(window.localStorage.getItem('theme')).toBe('dark');
  });

  it('reads persisted theme on mount', () => {
    window.localStorage.setItem('theme', 'light');
    renderToggle();
    expect(screen.getByRole('button', { name: /light/i })).toHaveClass('active');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
