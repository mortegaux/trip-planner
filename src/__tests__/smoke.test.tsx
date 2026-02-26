import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';

describe('App', () => {
  it('renders the dashboard heading', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText('My Adventures')).toBeInTheDocument();
  });
});

describe('TripDetails', () => {
  it('shows trip not found for invalid id', () => {
    render(
      <MemoryRouter initialEntries={['/trip/99999']}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText('Trip not found')).toBeInTheDocument();
  });
});
