import { ArrowRightIcon, SparklesIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Kbd } from '@/components/ui/kbd';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { extractRoomId } from '@/network/p2p';
import { createRoom, getSavedName, leaveRoom, saveName } from '@/stores/roomStore';

export function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState(getSavedName);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => {
    // The home screen means "not in a room".
    void leaveRoom();
  }, []);

  function requireName(): string | null {
    const clean = name.trim();
    if (clean === '') {
      setNameError('Pick a name so your friends know who to blame.');
      return null;
    }
    setNameError(null);
    saveName(clean);
    return clean;
  }

  async function handleCreate() {
    if (requireName() === null) {
      return;
    }
    setBusy(true);
    try {
      const roomId = await createRoom();
      await navigate(`/${roomId}`);
    } catch (error) {
      setNameError(error instanceof Error ? error.message : 'Could not create the room.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    if (requireName() === null) {
      return;
    }
    const roomId = extractRoomId(invite);
    if (roomId === null) {
      setInviteError('Type the 8-digit room code, or paste the invite link.');
      return;
    }
    setInviteError(null);
    await navigate(`/${roomId}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4 py-10">
      <header className="flex animate-rise flex-col gap-3 text-center">
        <h1 className="text-6xl font-semibold tracking-tight text-glow-gold">
          nash<span className="text-gold">party</span>
        </h1>
        <p className="text-balance text-muted-foreground">
          Ruin friendships with math. No servers, no accounts. Everyone joins from their phone.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Start or join a room</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <form
              className="flex flex-col gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                void handleCreate();
              }}
            >
              <Field data-invalid={nameError !== null}>
                <FieldLabel htmlFor="name">Your name</FieldLabel>
                <Input
                  id="name"
                  value={name}
                  maxLength={16}
                  autoComplete="nickname"
                  placeholder="Ada"
                  aria-invalid={nameError !== null}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                />
                {nameError !== null && <FieldError>{nameError}</FieldError>}
              </Field>
              <Button type="submit" size="lg" aria-keyshortcuts="Enter" disabled={busy}>
                {busy ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
                Create a room
                <Kbd>Enter</Kbd>
              </Button>
            </form>

            <FieldSeparator>or join one</FieldSeparator>

            <form
              className="flex flex-col gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                void handleJoin();
              }}
            >
              <Field data-invalid={inviteError !== null}>
              <FieldLabel htmlFor="invite">Room code</FieldLabel>
              <Input
                id="invite"
                value={invite}
                inputMode="text"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="48291736"
                aria-invalid={inviteError !== null}
                onChange={(event) => {
                  setInvite(event.target.value);
                }}
              />
              <FieldDescription>Eight digits. Type the code, or paste the invite link.</FieldDescription>
                {inviteError !== null && <FieldError>{inviteError}</FieldError>}
              </Field>
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                aria-keyshortcuts="Enter"
                disabled={invite.trim() === ''}
              >
                Join room
                <Kbd>Enter</Kbd>
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </form>
          </FieldGroup>
        </CardContent>
      </Card>
    </main>
  );
}
