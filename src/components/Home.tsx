import { ArrowRightIcon, SparklesIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
    if (roomId === null || !roomId.includes('~')) {
      setInviteError('Paste the full invite link from your host.');
      return;
    }
    setInviteError(null);
    await navigate(`/${roomId}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4 py-10">
      <header className="flex animate-rise flex-col gap-3 text-center">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
          Game theory party games
        </p>
        <h1 className="text-6xl font-semibold tracking-tight text-glow-gold">
          nash<span className="text-gold">.</span>party
        </h1>
        <p className="text-balance text-muted-foreground">
          Ruin friendships with math. No servers, no accounts. Everyone joins from their phone.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Start or join a room</CardTitle>
          <CardDescription>
            Games run peer to peer in your browsers. Moves stay hidden behind a cryptographic
            commitment until everyone has locked in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={nameError !== null}>
              <FieldLabel htmlFor="name">Your name</FieldLabel>
              <Input
                id="name"
                value={name}
                maxLength={16}
                autoComplete="nickname"
                placeholder="Tanuv"
                aria-invalid={nameError !== null}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
              {nameError !== null && <FieldError>{nameError}</FieldError>}
            </Field>

            <Button
              size="lg"
              disabled={busy}
              onClick={() => {
                void handleCreate();
              }}
            >
              {busy ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
              Create a room
            </Button>

            <FieldSeparator>or join one</FieldSeparator>

            <Field data-invalid={inviteError !== null}>
              <FieldLabel htmlFor="invite">Invite link</FieldLabel>
              <Input
                id="invite"
                value={invite}
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="https://nash.party/#/ABCD~..."
                aria-invalid={inviteError !== null}
                onChange={(event) => {
                  setInvite(event.target.value);
                }}
              />
              <FieldDescription>
                Rooms are 4 letters, but the link also carries the host&apos;s key so nobody can
                impersonate them.
              </FieldDescription>
              {inviteError !== null && <FieldError>{inviteError}</FieldError>}
            </Field>
            <Button
              variant="secondary"
              size="lg"
              disabled={invite.trim() === ''}
              onClick={() => {
                void handleJoin();
              }}
            >
              Join room
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </FieldGroup>
        </CardContent>
      </Card>
    </main>
  );
}
