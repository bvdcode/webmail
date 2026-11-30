import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { Email } from '@/lib/jmap/types';
import { resolveEmailActionContext, useEmailStore } from '@/stores/email-store';

export interface OriginalEmailSource {
  client: Pick<IJMAPClient, 'fetchBlob'>;
  accountId?: string;
  blobId: string;
}

export function resolveOriginalEmailSource(email: Email, client: IJMAPClient): OriginalEmailSource | undefined {
  if (!email.blobId) {
    return;
  }
  if (useEmailStore.getState().isUnifiedView && (!email.sourceClientAccountId || !email.sourceAccountId)) {
    throw new Error('Message account cannot be determined');
  }
  const route = resolveEmailActionContext(email, client);
  return { client: route.client, accountId: route.accountId, blobId: email.blobId };
}
