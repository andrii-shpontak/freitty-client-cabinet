import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createCommentInputSchema, type CommentDto } from '@freitty/contracts';
import clsx from 'clsx';
import { Spinner } from '../../../../../components/ui/spinner';
import { ErrorState } from '../../../../../components/ui/error-state';
import { formatDate } from '../../../../../lib/order-display';
import { useAuth } from '../../../../auth/auth-context';
import { useCreateComment, useOrderComments } from '../../hooks/use-order-comments';

interface ChatDrawerProps {
  orderNumber: string;
  open: boolean;
  onClose: () => void;
}

function ChatMessage({ comment, mine }: { comment: CommentDto; mine: boolean }) {
  return (
    <li className={clsx('flex flex-col', mine && 'items-end')}>
      <div className="mb-1 text-[10px] text-fc-muted">
        {mine ? 'You' : comment.author.name} · {formatDate(comment.createdAt, { withTime: true })}
      </div>
      <div
        className={clsx(
          'max-w-[85%] rounded-[14px] px-3 py-2 text-[12px] leading-relaxed',
          mine
            ? 'rounded-br-[4px] bg-fc-blue text-white'
            : 'rounded-bl-[4px] bg-fc-border text-fc-sidebar',
        )}
      >
        {comment.body}
      </div>
    </li>
  );
}

/** Fed by GET/POST /orders/:number/comments; mirrors the timeline drawer's shell. */
export function ChatDrawer({ orderNumber, open, onClose }: ChatDrawerProps) {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useOrderComments(orderNumber, open);
  const createComment = useCreateComment(orderNumber);
  const [body, setBody] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [data]);

  if (!open) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createCommentInputSchema.safeParse({ body });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Comment is not valid.');
      return;
    }
    setValidationError(null);
    createComment.mutate(parsed.data, {
      onSuccess: () => setBody(''),
    });
  };

  const sendError = createComment.isError
    ? createComment.error instanceof Error
      ? createComment.error.message
      : 'Could not send the message.'
    : null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close chat" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <aside className="relative z-10 flex h-full w-full flex-col border-l border-fc-border bg-white shadow-xl sm:w-[360px]">
        <div className="flex min-w-0 items-center justify-between border-b border-fc-border px-4 py-3.5">
          <h2 className="flex min-w-0 items-center gap-2.5 text-[14px] font-bold text-fc-sidebar">
            <span className="h-2 w-2 shrink-0 rounded-full bg-fc-green" aria-hidden />
            <span className="truncate">Chat · {orderNumber}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fc-muted hover:bg-fc-bg-alt hover:text-fc-ink"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-fc-bg p-3.5">
          {isLoading && (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          )}

          {isError && <ErrorState message="Couldn't load the conversation." onRetry={() => void refetch()} />}

          {data && data.length === 0 && (
            <div className="py-8 text-center text-[13px] text-fc-muted">
              No messages yet. Start the conversation.
            </div>
          )}

          {data && data.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {data.map((comment) => (
                <ChatMessage
                  key={comment.id}
                  comment={comment}
                  mine={user !== null && comment.author.shortCode === user.shortCode}
                />
              ))}
            </ul>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="border-t border-fc-border p-2.5">
          <div className="flex gap-2">
            <input
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write a message…"
              aria-label="Message"
              className="flex-1 rounded-full bg-fc-bg-alt px-3 py-2 text-[13px] text-fc-ink"
            />
            <button
              type="submit"
              disabled={createComment.isPending}
              className="inline-flex items-center justify-center rounded-full bg-fc-blue px-4 text-[13px] font-semibold text-white transition-colors hover:bg-fc-blue-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createComment.isPending ? <Spinner size="sm" /> : 'Send'}
            </button>
          </div>
          {(validationError ?? sendError) && (
            <p className="mt-1.5 text-[11px] font-medium text-fc-red">{validationError ?? sendError}</p>
          )}
        </form>
      </aside>
    </div>
  );
}
