import { expect, type Locator, type Page, test } from '@playwright/test';

/** Click without waiting on a navigation the control may start. */
async function press(locator: Locator): Promise<void> {
  await locator.click({ noWaitAfter: true });
}

async function createRoom(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Your name').fill('Ada');
  await press(page.getByRole('button', { name: /Create a room/ }));
  await expect(page.getByRole('heading', { name: "Who's here" })).toBeVisible();
}

async function addBots(page: Page): Promise<void> {
  await press(page.getByRole('button', { name: 'Add bots' }));
  await expect(page.getByText('Chaos Bot')).toBeVisible();
  await expect(page.getByText('Coward Bot')).toBeVisible();
  await expect(page.getByText('Greedy Bot')).toBeVisible();
  await expect(page.getByText('Needs 2 people')).toHaveCount(0);
}

/** Leave the rules screen. Bots are already ready; the host still has to read it. */
async function readTheRules(page: Page): Promise<void> {
  const ready = page.getByRole('button', { name: 'I am ready' });
  await expect(page.getByText('Read how it works, then tap ready.')).toBeVisible();
  await press(ready);
}

/** Act on whatever game is on screen so a commit round does not sit for 45 seconds. */
async function nudge(page: Page): Promise<void> {
  const ready = page.getByRole('button', { name: 'I am ready' });
  if (await ready.isVisible().catch(() => false)) {
    await press(ready);
  }
  const red = page.getByRole('radio', { name: 'Red' });
  const lock = page.getByRole('button', { name: /Lock it/ });
  if (await red.isVisible().catch(() => false)) {
    await press(red);
  }
  const guess = page.getByRole('button', { name: /^Lock \d+/ });
  if (await guess.isVisible().catch(() => false)) {
    await press(guess);
  }
  const shove = page.getByRole('button', { name: '+10' });
  if (await shove.isVisible().catch(() => false)) {
    await press(shove);
  }
  if (await lock.isVisible().catch(() => false) && await lock.isEnabled().catch(() => false)) {
    await press(lock);
  }
}

test('a solo visitor can seat bots and finish Red or Blue', async ({ page }) => {
  await createRoom(page);
  await expect(page.getByText('Needs 2 people')).toHaveCount(5);
  await expect(page.getByText('Type a word or blow')).toBeVisible();
  await expect(page.getByText('PANIC')).toBeVisible();
  await expect(page.getByText('BLUFF').first()).toBeVisible();
  await expect(page.getByText('GREED').first()).toBeVisible();
  await addBots(page);
  await press(page.getByRole('button', { name: 'Remove bots' }));
  await expect(page.getByText('Chaos Bot')).toHaveCount(0);
  await expect(page.getByText('Needs 2 people')).toHaveCount(5);
  await addBots(page);
  await press(page.getByRole('button', { name: 'Open room chat' }));
  const chat = page.getByRole('dialog', { name: 'Room chat' });
  await press(chat.getByRole('button', { name: 'Send Skull' }));
  await expect(chat.getByRole('log', { name: 'Messages' }).getByText('💀')).toBeVisible();
  await chat.getByRole('textbox', { name: 'Message' }).fill('nice try');
  await press(chat.getByRole('button', { name: 'Send message' }));
  await expect(chat.getByRole('log', { name: 'Messages' }).getByText('nice try')).toBeVisible();
  await press(chat.getByRole('button', { name: 'Close chat' }));
  await press(page.getByRole('button', { name: 'Play Red or Blue' }));
  await readTheRules(page);
  await expect(page.getByRole('button', { name: /Lock it/ })).toBeVisible();
  await press(page.getByRole('radio', { name: 'Red' }));
  await press(page.getByRole('button', { name: /Lock it/ }));
  await expect(page.getByRole('heading', { name: /of 4 went for it/ })).toBeVisible({
    timeout: 40_000,
  });
  await expect(page.getByRole('button', { name: 'Open room chat' })).toBeVisible();
});

test('the gauntlet opens on round 1 and continues into round 2', async ({ page }) => {
  await createRoom(page);
  await addBots(page);
  await press(page.getByRole('button', { name: 'Start 5-round gauntlet' }));
  await expect(page.getByText('Round 1 of 5')).toBeVisible();
  await expect(page.getByRole('heading', { name: "Who's here" })).toHaveCount(0);

  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    if (await page.getByText('Round 2 of 5').isVisible().catch(() => false)) {
      return;
    }
    await nudge(page);
    await page.waitForTimeout(400);
  }
  throw new Error('the gauntlet never reached round 2');
});

test('Overclock shows the shove order before the bids land', async ({ page }) => {
  await createRoom(page);
  await addBots(page);
  await press(page.getByRole('button', { name: 'Play Overclock' }));
  await readTheRules(page);
  await expect(page.getByText('This burst lands in this order')).toBeVisible();
  await expect(page.getByText(/\d\. Chaos Bot/)).toBeVisible();
  await press(page.getByRole('button', { name: '+10' }));
  await expect(page.getByText(/pushed it over|The core tripped|The core held/).first()).toBeVisible({
    timeout: 120_000,
  });
});
