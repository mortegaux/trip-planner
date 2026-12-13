/**
 * WCAG 2.2 new-AA criteria, scripted checks (wcag-audit T3).
 *
 * Covers the criteria axe/jsdom cannot fully verify on their own:
 *  - 2.5.7 Dragging Movements: itinerary reorder has a keyboard alternative
 *    that is focusable, instructed, and announced.
 *  - 3.3.8 Accessible Authentication (Min): the auth form uses password-
 *    manager-friendly tokens, labelled fields, and no cognitive challenge.
 *  - 3.3.7 Redundant Entry: quick-add pre-fills the day, and no flow asks
 *    for information the user already provided.
 *
 * 2.5.8 (target size) and 2.4.11 (focus not obscured) are layout-dependent:
 * the declared-size gate lives in touchTargets.test.ts and the real-browser
 * measurement is recorded in spec/audits/wcag-2.2-aa.md. 3.2.6 (consistent
 * help) passes by absence: the app ships no help mechanism; if one is added
 * it must appear in a consistent place on every page.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DayTimeline from '../components/DayTimeline';
import ActivityForm from '../components/ActivityForm';
import AccountDialog from '../components/AccountDialog';
import { ToastProvider } from '../context/ToastContext';
import { db } from '../db';
import type { Activity } from '../db';
import { clearServerUrl, setServerUrl } from '../utils/cloudConfig';
import * as authClient from '../utils/authClient';

vi.mock('../utils/authClient', () => ({
  getSession: vi.fn(),
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  signOut: vi.fn(),
  resetSignedOut: vi.fn(),
  resetAuthClient: vi.fn(),
}));
const mocked = vi.mocked(authClient);

afterEach(() => {
  cleanup();
});

/* ------------------------------------------------------------------ */
/* 2.5.7 Dragging Movements - keyboard alternative + announcements    */
/* ------------------------------------------------------------------ */

const act = (over: Partial<Activity> & { id: string; date: string }): Activity => ({
  tripId: 'trip-1',
  title: 'x',
  status: 'confirmed',
  source: 'user',
  ...over,
});

describe('2.5.7 Dragging Movements (itinerary reorder)', () => {
  const trip = { startDate: '2027-04-02', endDate: '2027-04-04' };
  const activities = [
    act({ id: 'a1', date: '2027-04-02', title: 'Museum' }),
    act({ id: 'a2', date: '2027-04-02', title: 'Lunch' }),
  ];

  const renderTimeline = () =>
    render(
      <DayTimeline
        trip={trip}
        activities={activities}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
        onReorder={vi.fn()}
        onQuickAdd={vi.fn()}
      />,
    );

  it('every drag handle is keyboard-focusable with sortable semantics', () => {
    renderTimeline();
    const handles = screen.getAllByRole('button', { name: /reorder activity/i });
    expect(handles).toHaveLength(2);
    for (const handle of handles) {
      expect(handle).toHaveAttribute('tabindex', '0');
      expect(handle).toHaveAttribute('aria-roledescription', 'sortable');
    }
  });

  it('handles carry screen-reader instructions via aria-describedby', () => {
    renderTimeline();
    const handle = screen.getAllByRole('button', { name: /reorder activity/i })[0];
    const describedBy = handle.getAttribute('aria-describedby');
    expect(describedBy, 'no aria-describedby on the drag handle').toBeTruthy();
    const instruction = document.getElementById(describedBy!.split(' ')[0]);
    expect(instruction, 'instruction element not found').toBeTruthy();
    expect(instruction!.textContent).toMatch(/space|enter|arrow/i);
  });

  it('announces drag state in a live region when keyboard drag starts', async () => {
    renderTimeline();
    const liveRegions = document.querySelectorAll('[aria-live]');
    expect(liveRegions.length, 'no aria-live announcement region').toBeGreaterThan(0);

    const handle = screen.getAllByRole('button', { name: /reorder activity/i })[0];
    handle.focus();
    // dnd-kit's KeyboardSensor activates on event.code (not event.key).
    fireEvent.keyDown(handle, { key: ' ', code: 'Space' });

    // dnd-kit announces the lift through its assertive live region.
    await waitFor(() => {
      const announced = [...document.querySelectorAll('[aria-live]')]
        .map((el) => el.textContent?.trim() ?? '')
        .join(' ');
      expect(announced).toMatch(/lift|drag|pick/i);
    });

    // Drop cleanly so the component tears down without errors. The sensor
    // attaches its document keydown listener asynchronously (setTimeout 0),
    // so yield a macrotask first.
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.keyDown(document, { key: ' ', code: 'Space' });
  });
});

/* ------------------------------------------------------------------ */
/* 3.3.8 Accessible Authentication (Min)                              */
/* ------------------------------------------------------------------ */

describe('3.3.8 Accessible Authentication (account dialog)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearServerUrl();
    await db.trips.clear();
    mocked.getSession.mockResolvedValue(null);
    setServerUrl('https://trip.example.com');
  });

  const renderDialog = () =>
    render(
      <ToastProvider>
        <AccountDialog open onClose={vi.fn()} />
      </ToastProvider>,
    );

  it('sign-in fields are labelled with password-manager autocomplete tokens', async () => {
    renderDialog();
    const email = await screen.findByLabelText('Email');
    const password = screen.getByLabelText('Password');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
  });

  it('sign-up switches the password token to new-password and labels name', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByLabelText('Email');

    await user.click(screen.getByRole('tab', { name: /create account/i }));
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    const name = screen.getByLabelText('Name');
    expect(name).toHaveAttribute('autocomplete', 'name');
  });

  it('requires no cognitive-function test (no challenge inputs)', async () => {
    renderDialog();
    await screen.findByLabelText('Email');

    const form = document.querySelector('form.account-form') as HTMLFormElement;
    const inputs = [...form.querySelectorAll('input')];
    // Only known-information fields: name, email, password. Nothing that
    // demands a puzzle, transcription, or memory test (3.3.8).
    const allowed = new Set(['text', 'email', 'password']);
    for (const input of inputs) {
      expect(allowed.has((input as HTMLInputElement).type)).toBe(true);
      const nameAttr = input.getAttribute('name') ?? '';
      expect(nameAttr).not.toMatch(/captcha|puzzle|otp|solve/i);
    }
    expect(
      document.body.textContent?.match(/captcha|puzzle|transcribe|spell the/i),
    ).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* 3.3.7 Redundant Entry                                              */
/* ------------------------------------------------------------------ */

describe('3.3.7 Redundant Entry (activity form)', () => {
  const defaultProps = {
    tripStartDate: '2027-04-02',
    tripEndDate: '2027-04-04',
    selectedLocation: undefined as { lat: number; lng: number } | undefined,
    onSubmit: vi.fn(),
  };

  it('quick-add pre-fills the day instead of asking for it again', () => {
    // DayTimeline hands the clicked day's date to TripDetails, which passes
    // it here as initialDate (chain asserted in DayTimeline/TripDetails tests).
    render(<ActivityForm {...defaultProps} initialDate="2027-04-03" />);
    const dateInput = screen.getByLabelText('Date') as HTMLInputElement;
    expect(dateInput.value).toBe('2027-04-03');
  });

  it('never re-asks for trip identity the user already provided', () => {
    render(<ActivityForm {...defaultProps} initialDate="2027-04-03" />);
    expect(screen.queryByLabelText(/trip name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/trip title/i)).not.toBeInTheDocument();
    // The form is activity-scoped: every visible field is an activity property.
    const labels = [...document.querySelectorAll('form label')].map((l) =>
      l.textContent?.trim().toLowerCase() ?? '',
    );
    for (const label of labels) {
      expect(label).not.toMatch(/trip/);
    }
  });
});
