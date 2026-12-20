import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import UpdatePrompt from '../components/UpdatePrompt';
import {
  resetServiceWorkerStateForTests,
  triggerNeedRefreshForTests,
} from '../hooks/useServiceWorker';

describe('UpdatePrompt', () => {
  beforeEach(() => {
    resetServiceWorkerStateForTests();
  });

  afterEach(() => {
    resetServiceWorkerStateForTests();
    cleanup();
  });

  it('renders nothing when no update is pending', () => {
    const { container } = render(<UpdatePrompt />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows banner when an update is pending', () => {
    triggerNeedRefreshForTests(vi.fn(async () => {}));
    render(<UpdatePrompt />);
    expect(screen.getByText(/A new version is available/i)).toBeTruthy();
  });

  it('clicking Update invokes the update callback with true', () => {
    const mockUpdate = vi.fn(async () => {});
    triggerNeedRefreshForTests(mockUpdate);
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: /update/i }));
    expect(mockUpdate).toHaveBeenCalledWith(true);
  });

  it('clicking Later hides the banner', () => {
    triggerNeedRefreshForTests(vi.fn(async () => {}));
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: /later/i }));
    expect(
      screen.queryByText(/A new version is available/i)
    ).toBeNull();
  });
});