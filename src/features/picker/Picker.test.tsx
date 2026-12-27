import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backend } from '../../../tests/setup';
import { boot, renderApp } from '../../../tests/render';
import Picker from './Picker';

const lastPick = () => backend.calls.filter((c) => c.method === 'pick').at(-1)?.params;

describe('Pick for me', () => {
  // The reel spins for about two seconds; with motion off the pick lands at once.
  beforeEach(() => (document.documentElement.dataset.motion = 'off'));
  afterEach(() => delete document.documentElement.dataset.motion);

  it('spins on open and shows the pick', async () => {
    await boot();
    renderApp(<Picker initial="movie" />);
    await waitFor(() => expect(lastPick()?.kind).toBe('movie'));
    expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument();
  });

  it('filters change what it picks from', async () => {
    await boot();
    renderApp(<Picker initial="tv" />);
    await screen.findByRole('button', { name: 'Open' });
    await userEvent.click(screen.getByRole('button', { name: 'Mini-series' }));
    await waitFor(() => expect(lastPick()?.length).toBe('short'));
    await userEvent.click(screen.getByRole('button', { name: /Loved before/ }));
    await waitFor(() => expect(lastPick()?.mode).toBe('again'));
  });

  it('offers the genres and moods of the chosen kind, and filters by both', async () => {
    await boot();
    renderApp(<Picker initial="movie" />);
    await userEvent.click(await screen.findByRole('button', { name: /horror/i }));
    await waitFor(() => expect(lastPick()?.genres).toEqual(['g:horror']));
    expect(screen.queryByRole('button', { name: /groove/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Album' }));
    expect(await screen.findByRole('button', { name: /funk/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /horror/i })).not.toBeInTheDocument();
    await waitFor(() => expect(lastPick()).toMatchObject({ kind: 'album', genres: [] }));
  });

  it('shows the cast of a movie pick, and a name opens their page', async () => {
    await boot();
    renderApp(<Picker initial="movie" />);
    const lead = await screen.findByRole('button', { name: /Ada Lead/ });
    expect(screen.getByText('The Hero')).toBeInTheDocument();
    await userEvent.click(lead);
    await waitFor(() => expect(location.hash).toContain(encodeURIComponent('c:ada-lead')));
  });

  it('a song pick names the track and offers to play it', async () => {
    await boot();
    renderApp(<Picker initial="song" />);
    expect(await screen.findByRole('heading', { name: 'A Walk', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play on Spotify' })).toBeInTheDocument();
  });

  it('a new spin skips recent picks', async () => {
    await boot();
    renderApp(<Picker initial="movie" />);
    await screen.findByRole('button', { name: 'Open' });
    await userEvent.click(screen.getByRole('button', { name: /Spin again/ }));
    await waitFor(() => expect(lastPick()?.skip.length).toBeGreaterThan(0));
  });
});
