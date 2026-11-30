import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoJMAPClient } from '@/lib/demo/demo-client';
import type { Email } from '@/lib/jmap/types';
import { refreshMailView } from '@/lib/manual-mail-refresh';
import { useEmailStore } from '@/stores/email-store';
import { useSettingsStore } from '@/stores/settings-store';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/jmap/search-utils';

const message = (id: string, keywords: Email['keywords'] = {}): Email => ({
  id, threadId: id, mailboxIds: { inbox: true }, keywords, size: 10, hasAttachment: false,
  receivedAt: '2026-11-01T10:00:00Z', subject: id,
});

describe('manual mail refresh', () => {
  let client: DemoJMAPClient;

  beforeEach(async () => {
    client = new DemoJMAPClient();
    const [folder] = await client.getMailboxes();
    vi.spyOn(client, 'getAllMailboxes').mockResolvedValue([{ ...folder, id: 'inbox', role: 'inbox' }]);
    useEmailStore.setState(useEmailStore.getInitialState(), true);
    useEmailStore.setState({
      selectedMailbox: 'inbox', mailboxes: [{ ...folder, id: 'inbox', role: 'inbox' }],
      refreshScheduledMetadata: vi.fn(async () => {}),
      fetchThreadEmailCounts: vi.fn(async () => {}),
    });
    useSettingsStore.setState({ emailsPerPage: 2 });
  });

  afterEach(() => vi.restoreAllMocks());

  it('keeps rows, scroll pages and conversation state while refreshing, without a new-mail notification', async () => {
    const rows = ['a', 'b', 'c'].map(id => message(id));
    vi.spyOn(client, 'getEmails').mockResolvedValue({ emails: [message('new'), rows[0]], total: 4, hasMore: true });
    vi.spyOn(client, 'getThreadEmails').mockResolvedValue([rows[0]]);
    useEmailStore.setState({ emails: rows, totalEmails: 3, expandedThreadIds: new Set(['a']) });
    const loading: boolean[] = [];
    const stop = useEmailStore.subscribe(state => loading.push(state.isLoading));
    try {
      await refreshMailView(client);
    } finally {
      stop();
    }
    expect(loading).not.toContain(true);
    const state = useEmailStore.getState();
    expect(state.emails.map(email => email.id)).toEqual(['new', 'a', 'b', 'c']);
    expect(state.expandedThreadIds.has('a')).toBe(true);
    expect(state.newEmailNotification).toBeNull();
  });

  it('retains a just-read row and reruns the active unread filter rather than opening the folder', async () => {
    const read = message('read', { $seen: true });
    const unread = message('unread');
    const search = vi.spyOn(client, 'advancedSearchEmails').mockResolvedValue({ emails: [unread], total: 1, hasMore: false });
    const loadFolder = vi.spyOn(client, 'getEmails');
    useEmailStore.setState({
      emails: [read, unread], totalEmails: 2, retainedInViewIds: new Set(['read']),
      searchMailboxId: 'inbox', searchFilters: { ...DEFAULT_SEARCH_FILTERS, isUnread: true },
    });
    await refreshMailView(client);
    expect(search).toHaveBeenCalledOnce();
    expect(loadFolder).not.toHaveBeenCalled();
    expect(useEmailStore.getState().emails).toEqual([read, unread]);
    expect(useEmailStore.getState().retainedInViewIds.has('read')).toBe(true);
  });

  it('queries the tag across folders instead of replacing the tagged list', async () => {
    const tagged = message('tagged', { '$label:red': true });
    const load = vi.spyOn(client, 'getEmails').mockResolvedValue({ emails: [tagged], total: 1, hasMore: false });
    useEmailStore.setState({ selectedKeyword: 'red', emails: [tagged], totalEmails: 1 });
    await refreshMailView(client);
    expect(load).toHaveBeenCalledWith(undefined, undefined, 2, 0, '$label:red', true, undefined);
    expect(useEmailStore.getState().emails).toEqual([tagged]);
  });
});
