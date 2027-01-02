/** A row as the second brain's `GET /list` returns it, cut to the fields that matter here. */
export type Memory = { id: string; content: string; source: string; created_at: number; tags: string };

export const memory = (fields: Partial<Memory> & { id: string; created_at: number }): Memory => ({
  content: `Note ${fields.id}`,
  source: 'api',
  tags: '[]',
  ...fields,
});

/** Answers `GET /list` the way the real one does: newest first, both ends of the range included, 100 at most. */
export function fakeSecondBrain(memories: Memory[]) {
  const requests: Request[] = [];
  const fetcher = {
    async fetch(input: RequestInfo | URL, init?: RequestInit) {
      const request = new Request(input, init);
      requests.push(request);
      const { pathname, searchParams } = new URL(request.url);
      if (pathname !== '/list') return new Response('Not found', { status: 404 });
      const number = (name: string, fallback: number) => Number(searchParams.get(name) ?? fallback);
      return Response.json(
        memories
          .filter((m) => m.created_at >= number('after', 0) && m.created_at <= number('before', Infinity))
          .toSorted((a, b) => b.created_at - a.created_at)
          .slice(0, Math.min(number('n', 20), 100)),
      );
    },
  } as unknown as Fetcher;
  return { fetcher, requests };
}
