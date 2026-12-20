import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_KEY_STORAGE_KEY } from '@/lib/apiKeyStorage';
const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('./baseClient', () => ({ default: mocks }));
import charactersClient from './charactersClient';
import searchClient from './searchClient';

describe('batched character requests', () => {
  beforeEach(() => { mocks.post.mockReset(); });
  afterEach(() => { localStorage.removeItem(API_KEY_STORAGE_KEY); });

  it('stops before a second batch would use another API key', async () => {
    localStorage.setItem(API_KEY_STORAGE_KEY, 'first');
    mocks.post.mockImplementationOnce(async () => {
      localStorage.setItem(API_KEY_STORAGE_KEY, 'second');
      return { data: [] };
    });
    const ids = Array.from({ length: 201 }, (_, i) => `id-${i}`);
    await expect(charactersClient.getByIds(ids)).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it('does not retry a public owner query with a private key', async () => {
    localStorage.setItem(API_KEY_STORAGE_KEY, 'player');
    const read = charactersClient.getOwningCharacters('weapons', 'item', { apiKey: null });
    await expect(read).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it('rejects card and list retries after a key switch before sending either request', async () => {
    localStorage.setItem(API_KEY_STORAGE_KEY, 'second');
    const read = { apiKey: 'first' };
    await expect(searchClient.searchById('hero', undefined, read)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(searchClient.search(undefined, read)).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('deduplicates and splits large selections without discarding later characters', async () => {
    const ids = Array.from({ length: 217 }, (_, index) => `character-${index}`);
    mocks.post.mockImplementation(async (_path, body: { ids: string[] }) => ({ data: body.ids.map(id => ({ id })) }));
    const result = await charactersClient.getByIds([...ids, ids[0]]);
    expect(mocks.post.mock.calls.map(([, body]) => body.ids.length)).toEqual([200, 17]);
    expect(result.map(character => character.id)).toEqual(ids);
  });

  it('does not request an empty selection', async () => {
    expect(await charactersClient.getByIds([])).toEqual([]);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('fails instead of exposing a successful partial result if a later batch fails', async () => {
    mocks.post.mockResolvedValueOnce({ data: [{ id: 'visible' }] }).mockRejectedValueOnce(new Error('Forbidden'));
    await expect(charactersClient.getByIds(Array.from({ length: 201 }, (_, i) => `id-${i}`))).rejects.toThrow('Forbidden');
  });
});
