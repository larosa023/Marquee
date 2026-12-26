import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backend } from '../../../tests/setup';
import { boot, renderApp } from '../../../tests/render';
import { discoverPath, personFeature } from '@/lib/discover';
import Discover from './Discover';

describe('Discover', () => {
  it('shows the shelf, moods, favourites and people', async () => {
    await boot();
    renderApp(<Discover />);
    expect(await screen.findByRole('listbox', { name: 'Top picks' })).toBeInTheDocument();
    const moods = screen.getByRole('region', { name: 'Browse by mood' });
    expect(within(moods).getByRole('button', { name: /cozy vibes/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Because you loved Signal From Europa/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'People you keep coming back to' })).toBeInTheDocument();
  });

  it('opens a mood page from its tile', async () => {
    await boot();
    renderApp(<Discover />);
    await userEvent.click(await screen.findByRole('button', { name: /cozy vibes/ }));
    await waitFor(() => expect(location.hash).toBe(`#${discoverPath('t:cozy')}`));
  });

  it('a person page lists their work and filters by kind', async () => {
    await boot();
    renderApp(<Discover feature="c:test-director" />);
    expect(await screen.findByRole('heading', { name: 'Test Director', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/You rate them 4.5★ on average/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Games/ }));
    await waitFor(() => expect(backend.calls.filter((c) => c.method === 'discover.browse').at(-1)?.params.filters.media).toEqual(['game']));
  });

  it('names map to the same feature the engine uses', () => {
    expect(personFeature('Denis Villeneuve')).toBe('c:denis-villeneuve');
    expect(personFeature('  Hayao  Miyazaki ')).toBe('c:hayao-miyazaki');
    expect(personFeature('Björk')).toBe('c:björk');
    expect(personFeature('AC/DC')).toBe('c:ac-dc');
  });
});
