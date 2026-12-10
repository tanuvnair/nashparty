import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { saveName } from '@/stores/roomStore';

interface NameGateProps {
  onDone: () => void;
}

/** Shown when someone opens an invite link without a saved name. */
export function NameGate({ onDone }: NameGateProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (name.trim() === '') {
      setError('Pick a name first.');
      return;
    }
    saveName(name);
    onDone();
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <h1 className="sr-only">nashparty invitation</h1>
      <Card>
        <CardHeader>
          <CardTitle>You were invited</CardTitle>
          <CardDescription>Choose the name your friends will see.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <FieldGroup>
              <Field data-invalid={error !== null}>
                <FieldLabel htmlFor="gate-name">Your name</FieldLabel>
                <Input
                  id="gate-name"
                  value={name}
                  maxLength={16}
                  autoFocus
                  aria-invalid={error !== null}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                />
                {error !== null && <FieldError>{error}</FieldError>}
              </Field>
              <Button type="submit" size="lg" aria-keyshortcuts="Enter">
                Join the room
                <Kbd>Enter</Kbd>
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
