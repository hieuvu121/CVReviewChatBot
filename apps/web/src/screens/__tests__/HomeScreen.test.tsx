import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchHealth } from '../../api/health';
import { HomeScreen } from '../HomeScreen';

vi.mock('../../api/health', () => ({ fetchHealth: vi.fn() }));

describe('HomeScreen', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('shows the loading state first', () => {
    vi.mocked(fetchHealth).mockReturnValue(new Promise(() => {}));

    render(<HomeScreen />);

    expect(screen.getByRole('status')).toHaveTextContent('Checking the API…');
  });

  it('shows that the API is up', async () => {
    vi.mocked(fetchHealth).mockResolvedValue({ status: 'ok' });

    render(<HomeScreen />);

    expect(await screen.findByText('API is up.')).toBeInTheDocument();
  });

  it('shows an error when the API cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchHealth).mockRejectedValue(new Error('network down'));

    render(<HomeScreen />);

    expect(await screen.findByText('Could not reach the API.')).toBeInTheDocument();
  });
});
