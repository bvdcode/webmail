"use client";

import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Code, Copy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { debug } from '@/lib/debug';
import type { OriginalEmailSource } from '@/lib/original-email-source';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast-store';

type EmailSourceDialogProps = {
  onClose: () => void;
  paneScoped?: boolean;
} & ({ original: OriginalEmailSource; source?: never } | { original?: never; source: string });

export function EmailSourceDialog({ original, source, onClose, paneScoped }: EmailSourceDialogProps) {
  const t = useTranslations();
  const titleId = useId();
  const dialogRef = useFocusTrap({ isActive: true, onEscape: onClose });
  const [result, setResult] = useState<{ original: OriginalEmailSource; text: string | null }>();

  useEffect(() => {
    if (!original) {
      return;
    }
    let closed = false;
    original.client.fetchBlob(original.blobId, 'message.eml', 'message/rfc822', original.accountId)
      .then(blob => blob.text())
      .then(text => {
        if (!closed) {
          setResult({ original, text });
        }
      })
      .catch(error => {
        debug.error('Failed to load original message:', error);
        if (!closed) {
          setResult({ original, text: null });
        }
      });
    return () => { closed = true; };
  }, [original]);

  const text = original ? (result?.original === original ? result.text : undefined) : source;
  const copy = async () => {
    if (typeof text !== 'string') {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('notifications.source_copied'));
    } catch (error) {
      debug.error('Failed to copy message source:', error);
      toast.error(t('email_viewer.contact_sidebar.copy_failed'));
    }
  };

  return (
    <div
      className={cn('inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm',
        paneScoped ? 'absolute' : 'fixed')}
      onClick={onClose}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="flex max-h-[90%] w-full max-w-4xl flex-col rounded-lg border border-border bg-background shadow-2xl"
        onClick={event => event.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
          <div className="flex min-w-0 items-center gap-2">
            <Code className="h-5 w-5 shrink-0 text-primary" />
            <h2 id={titleId} className="break-words text-lg font-semibold text-foreground">{t('email_viewer.email_source')}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={copy} disabled={typeof text !== 'string'} className="gap-1.5">
              <Copy className="h-4 w-4 shrink-0" />
              {t('email_viewer.copy_source')}
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('common.close')}
              className="h-10 w-10 lg:h-8 lg:w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/30 p-4">
          {typeof text === 'string' && (
            <pre dir="ltr" className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-4 text-start font-mono text-xs text-foreground">
              {text}
            </pre>
          )}
          {text === null && <p role="alert" className="text-sm text-destructive">{t('files.download_error')}</p>}
          {text === undefined && <p role="status" className="text-sm text-muted-foreground">{t('email_viewer.loading')}</p>}
        </div>
      </div>
    </div>
  );
}
