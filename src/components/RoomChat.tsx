import { cn } from 'cn';
import { MessageCircleIcon, SendIcon, XIcon } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Badge } from '@/components/ui/badge';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Marker, MarkerContent } from '@/components/ui/marker';
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from '@/components/ui/message';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { Separator } from '@/components/ui/separator';
import { cleanChatBody, EMOTE_GLYPH, EMOTE_LABEL, unreadChatCount, type ChatLine } from '@/network/chat';
import { sendChat, sendQuickReply, type RoomSnapshot } from '@/stores/roomStore';
import { EMOTE_IDS } from '@/types/game';

interface ChatGroup {
  id: string;
  userId: string;
  name: string;
  hue: number;
  self: boolean;
  lines: ChatLine[];
}

function groupLines(lines: readonly ChatLine[], selfId: string): ChatGroup[] {
  const groups: ChatGroup[] = [];
  for (const line of lines) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.userId === line.userId) {
      last.lines.push(line);
      continue;
    }
    groups.push({
      id: line.id,
      userId: line.userId,
      name: line.name,
      hue: line.hue,
      self: line.userId === selfId,
      lines: [line],
    });
  }
  return groups;
}

function formatChatTime(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function QuickReplies() {
  return (
    <div role="group" aria-label="Quick replies" className="flex items-center justify-between gap-2">
      {EMOTE_IDS.map((id) => (
        <Button
          key={id}
          type="button"
          variant="secondary"
          size="icon"
          className="shrink-0"
          aria-label={`Send ${EMOTE_LABEL[id]}`}
          onClick={() => {
            sendQuickReply(id);
          }}
        >
          <span className="text-lg leading-none">{EMOTE_GLYPH[id]}</span>
        </Button>
      ))}
    </div>
  );
}

function Composer({
  id,
  inputRef,
  draft,
  onDraft,
  onSent,
}: {
  id: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  draft: string;
  onDraft: (value: string) => void;
  onSent: () => void;
}) {
  const ready = cleanChatBody(draft) !== null;

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sendChat(draft)) {
          return;
        }
        onDraft('');
        onSent();
      }}
    >
      <FieldGroup className="min-w-0 flex-1">
        <Field>
          <FieldLabel htmlFor={id} className="sr-only">
            Message
          </FieldLabel>
          <Input
            ref={inputRef}
            id={id}
            value={draft}
            maxLength={160}
            placeholder="Message the room"
            autoComplete="off"
            enterKeyHint="send"
            onChange={(event) => {
              onDraft(event.target.value);
            }}
          />
        </Field>
      </FieldGroup>
      <Button type="submit" size="icon" aria-label="Send message" disabled={!ready}>
        <SendIcon />
      </Button>
    </form>
  );
}

function Transcript({ room }: { room: RoomSnapshot }) {
  const groups = groupLines(room.chat, room.selfId);
  const lastId = room.chat[room.chat.length - 1]?.id ?? '';

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <div className="flex min-h-0 flex-1 px-4">
        <MessageScroller className="min-h-0 w-full flex-1">
        <MessageScrollerViewport role="log" aria-label="Messages">
          <MessageScrollerContent>
            <MessageScrollerItem messageId="room-notice">
              <Marker variant="separator">
                <MarkerContent>Only people in this room can see this</MarkerContent>
              </Marker>
            </MessageScrollerItem>
            {groups.length === 0 ? (
              <MessageScrollerItem messageId="room-empty">
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Nothing said yet</EmptyTitle>
                    <EmptyDescription>Send a reaction or type a message.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </MessageScrollerItem>
            ) : (
              groups.map((group) => {
                const last = group.lines[group.lines.length - 1];
                return (
                  <MessageScrollerItem
                    key={group.id}
                    messageId={group.id}
                    scrollAnchor={group.lines.some((item) => item.id === lastId)}
                  >
                    <Message align={group.self ? 'end' : 'start'}>
                      {!group.self && (
                        <MessageAvatar>
                          <PlayerAvatar player={group} />
                        </MessageAvatar>
                      )}
                      <MessageContent>
                        {!group.self && <MessageHeader>{group.name}</MessageHeader>}
                        {group.lines.map((item) => (
                          <Bubble
                            key={item.id}
                            variant={group.self ? 'default' : 'secondary'}
                            align={group.self ? 'end' : 'start'}
                          >
                            <BubbleContent>{item.body}</BubbleContent>
                          </Bubble>
                        ))}
                        {last !== undefined && <MessageFooter>{formatChatTime(last.at)}</MessageFooter>}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                );
              })
            )}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
      </div>
    </MessageScrollerProvider>
  );
}

/** Live room chat. Quick reactions stay one tap; the thread opens on demand. */
export function RoomChat({ room }: { room: RoomSnapshot }) {
  const [open, setOpen] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const lastId = room.chat[room.chat.length - 1]?.id ?? null;
  const seen = open ? (lastId ?? seenId) : seenId;
  const unread = unreadChatCount(room.chat, seen, room.selfId);
  const chatLabel = unread > 0 ? `Open room chat, ${unread} new` : 'Open room chat';

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [open]);

  function close(next: boolean): void {
    if (!next && lastId !== null) {
      setSeenId(lastId);
    }
    setOpen(next);
  }

  const composer = (id: string, focused: boolean) => (
    <Composer
      id={id}
      inputRef={focused ? inputRef : undefined}
      draft={draft}
      onDraft={setDraft}
      onSent={() => {
        setOpen(true);
      }}
    />
  );

  return (
    <>
      <div
        className={cn('shrink-0 bg-background', open && 'invisible')}
        inert={open}
        aria-hidden={open}
      >
        <Separator />
        <div className="flex flex-col gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="relative shrink-0"
              aria-label={chatLabel}
              onClick={() => {
                setOpen(true);
              }}
            >
              <MessageCircleIcon />
              {unread > 0 && (
                <Badge variant="crimson" className="absolute -top-1 -end-1">
                  {unread > 9 ? '9+' : unread}
                </Badge>
              )}
            </Button>
            <div className="min-w-0 flex-1">
              <QuickReplies />
            </div>
          </div>
          {composer('room-chat', !open)}
        </div>
      </div>

      <Drawer open={open} onOpenChange={close} shouldScaleBackground={false}>
        <DrawerContent className="mx-auto h-[70svh] w-full max-w-xl">
          <DrawerHeader>
            <div className="flex w-full items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1 text-left">
                <DrawerTitle>Room chat</DrawerTitle>
                <DrawerDescription>
                  Everyone here can read this. It is gone when you leave.
                </DrawerDescription>
              </div>
              <DrawerClose asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Close chat">
                  <XIcon />
                </Button>
              </DrawerClose>
            </div>
          </DrawerHeader>
          <Transcript room={room} />
          <DrawerFooter>
            {open && <QuickReplies />}
            {open && composer('room-chat-sheet', true)}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
