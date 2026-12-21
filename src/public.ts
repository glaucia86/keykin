function validHandle(handle: string) {
  return /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(handle) && !handle.includes('--');
}

/**
 * Count public GitHub issues and pull requests over inclusive UTC dates.
 * prs = authored PRs merged in the range. opened = authored PRs created in it.
 * issues = authored issues created in it. reviews = distinct non-draft PRs
 * opened by others in the range and reviewed by this user, regardless of review date.
 * A missing optional count is null. A successful empty search returns zero.
 */
async function githubActivity(
  handle: string,
  start: string,
  end: string,
  signal?: AbortSignal,
  request: typeof fetch = fetch,
): Promise<PublicActivity> {
  const login = typeof handle === 'string' ? handle.trim().replace(/^@/, '') : '';
  if (!validHandle(login)) {
    throw Error('Enter a valid GitHub username.');
  }
  function day(value: string): boolean {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
  }
  if (!day(start) || !day(end) || start > end) throw Error('Enter a valid GitHub date range.');

  const stop = new AbortController();
  const cancel = () => stop.abort();
  function checkCancel(): void {
    if (signal?.aborted) {
      const error = Error('GitHub search canceled.');
      error.name = 'AbortError';
      throw error;
    }
  }
  checkCancel();
  signal?.addEventListener('abort', cancel, { once: true });
  // Share a time budget across sequential queries. An optional timeout
  // must not discard a merge count we already verified.
  const timer = setTimeout(cancel, 18000);
  let limited = false;
  async function search(filters: string, required = false): Promise<number | null> {
    checkCancel();
    if (limited || stop.signal.aborted) return null;
    const url = new URL('https://api.github.com/search/issues');
    url.searchParams.set('q', 'is:public ' + filters);
    url.searchParams.set('per_page', '1');
    try {
      const res = await request(url.href, {
        method: 'GET',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        redirect: 'error',
        signal: stop.signal,
        headers: { Accept: 'application/vnd.github+json' },
      });
      checkCancel();
      limited =
        res.status === 403 || res.status === 429 || res.headers?.get?.('x-ratelimit-remaining') === '0';
      if (!res.ok) {
        if (limited) throw Error('GitHub search limit reached. Try again later.');
        if (res.status === 422) throw Error('GitHub could not verify this username or date range.');
        throw Error('GitHub search is unavailable. Try again later.');
      }
      // Keep only the count and completeness flag. Never inspect or retain items.
      const result: unknown = await res.json();
      checkCancel();
      if (
        typeof result !== 'object' ||
        result === null ||
        !('incomplete_results' in result) ||
        result.incomplete_results !== false ||
        !('total_count' in result) ||
        typeof result.total_count !== 'number' ||
        !Number.isSafeInteger(result.total_count) ||
        result.total_count < 0
      ) {
        throw Error('GitHub returned incomplete results. Please try again.');
      }
      return result.total_count;
    } catch (error) {
      checkCancel();
      if (!required) return null;
      if (stop.signal.aborted) throw Error('GitHub took too long to respond. Try again later.');
      if (error instanceof Error && error.name === 'Error' && error.message.startsWith('GitHub '))
        throw error;
      throw Error('Unable to reach GitHub. Check your connection and try again.');
    }
  }
  try {
    const range = start + '..' + end;
    const prs = await search('is:pr is:merged author:' + login + ' merged:' + range, true);
    if (prs === null) throw Error('GitHub search is unavailable. Try again later.');
    const opened = await search('is:pr author:' + login + ' created:' + range);
    const issues = await search('is:issue author:' + login + ' created:' + range);
    const reviews = await search(
      'is:pr reviewed-by:' + login + ' -author:' + login + ' draft:false created:' + range,
    );
    checkCancel();
    return { handle: login, prs, opened, issues, reviews };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
