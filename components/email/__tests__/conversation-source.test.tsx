import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { JMAPClient } from '@/lib/jmap/client';
import type { Email } from '@/lib/jmap/types';
import { groupEmailsByThread } from '@/lib/thread-utils';
import { resolveOriginalEmailSource, type OriginalEmailSource } from '@/lib/original-email-source';
import { useAuthStore } from '@/stores/auth-store';
import { useEmailStore } from '@/stores/email-store';
import { EmailSourceDialog } from '../email-source-dialog';
import { ThreadConversationView } from '../thread-conversation-view';

function message(id: string, sourceClientAccountId = 'delegating-login'): Email {
  return { id, sourceClientAccountId, sourceAccountId: 'shared-owner', blobId: `blob-${id}`,
    subject: 'A conversation', threadId: 'thread', mailboxIds: { inbox: true }, keywords: {},
    hasAttachment: false, size: 10, receivedAt: '2026-11-02T12:00:00Z', from: [{ email: `${id}@example.test` }] };
}

describe('original source for conversation messages', () => {
  let active: JMAPClient;
  let delegating: JMAPClient;

  beforeEach(() => {
    active = new JMAPClient('https://active.example.test', 'user@example.test', 'test');
    delegating = new JMAPClient('https://owner.example.test', 'user@example.test', 'test');
    vi.spyOn(delegating, 'getAccountId').mockReturnValue('primary');
    useEmailStore.setState(useEmailStore.getInitialState(), true);
    useEmailStore.setState({ isUnifiedView: true });
    useAuthStore.setState({ client: active, activeAccountId: 'active',
      getClientForAccount: id => id === 'delegating-login' ? delegating : undefined });
  });

  it('opens the older message’s raw data in the shared account, as inert text', async () => {
    const raw = 'Received: from relay.example.test\r\nSubject: older\r\n\r\n<strong>literal</strong>';
    const fetchBlob = vi.spyOn(delegating, 'fetchBlob').mockResolvedValue(new Blob([raw]));
    const activeFetch = vi.spyOn(active, 'fetchBlob');
    const emails = [message('newer'), message('older')];
    function Conversation() {
      const [source, setSource] = useState<OriginalEmailSource>();
      return <>
        <ThreadConversationView thread={groupEmailsByThread(emails)[0]}
          emails={emails} onBack={() => {}}
          onViewSource={email => setSource(resolveOriginalEmailSource(email, active))} />
        {source && <EmailSourceDialog original={source} onClose={() => setSource(undefined)} />}
      </>;
    }
    render(<Conversation />);
    fireEvent.click(screen.getAllByRole('button', { name: 'email_viewer.view_source' })[1]);
    const dialog = screen.getByRole('dialog');
    const sourceText = await within(dialog).findByText(/Received: from relay\.example\.test/);
    expect(sourceText).toHaveTextContent('<strong>literal</strong>');
    expect(sourceText).toHaveAttribute('dir', 'ltr');
    expect(dialog.querySelector('strong')).toBeNull();
    expect(fetchBlob).toHaveBeenCalledExactlyOnceWith('blob-older', 'message.eml', 'message/rfc822', 'shared-owner');
    expect(activeFetch).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not fetch the same id from the active account when the owning login is disconnected', () => {
    const fetchBlob = vi.spyOn(active, 'fetchBlob');
    expect(() => resolveOriginalEmailSource(message('older', 'offline-login'), active)).toThrow('Account is not connected');
    expect(fetchBlob).not.toHaveBeenCalled();
  });

  it('refuses unstamped messages in an aggregate view', () => {
    expect(() => resolveOriginalEmailSource({ ...message('older'), sourceAccountId: undefined }, active))
      .toThrow('Message account cannot be determined');
  });
});
