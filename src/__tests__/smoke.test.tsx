import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';

describe('App', () => {
  it('renders the dashboard heading', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(screen.getByText('My Adventures')).toBeInTheDocument();
  });
});

describe('TripDetails', () => {
  it('shows trip not found for invalid id', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/trip/99999']}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(screen.getByText('Trip not found')).toBeInTheDocument();
  });
});
