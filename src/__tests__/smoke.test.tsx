import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../App';

describe('App', () => {
  it('renders the dashboard heading', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );
    expect(await screen.findByText('My Adventures')).toBeInTheDocument();
  });
});

describe('TripDetails', () => {
  it('shows trip not found for invalid id', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/trip/99999']}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
  });
});

describe('NotFound', () => {
  it('renders page not found with link back home for unknown routes', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/does-not-exist']}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Back to My Adventures' });
    expect(link).toHaveAttribute('href', '/');
  });
});
