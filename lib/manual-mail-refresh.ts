import type { IJMAPClient } from '@/lib/jmap/client-interface';
import { SCHEDULED_MAILBOX_ID } from '@/lib/deep-links';
import { useAuthStore } from '@/stores/auth-store';
import { useEmailStore } from '@/stores/email-store';

export async function refreshMailView(client: IJMAPClient): Promise<void> {
  const state = useEmailStore.getState();
  const activeAccountId = useAuthStore.getState().activeAccountId;
  if (state.isScheduledView || state.selectedMailbox === SCHEDULED_MAILBOX_ID) {
    await Promise.all([state.fetchMailboxes(client), state.fetchScheduledEmails(client)]);
    return;
  }

  await state.fetchMailboxes(client);
  const isSameAccount = () => useAuthStore.getState().activeAccountId === activeAccountId
    && useEmailStore.getState().viewingAccountId === state.viewingAccountId;
  if (!isSameAccount()) {
    return;
  }
  await state.refreshScheduledMetadata(client);
  if (isSameAccount()) {
    await useEmailStore.getState().refreshCurrentMailbox(client, { notifyNewMail: false });
  }
}
