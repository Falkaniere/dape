import { expect, it } from 'vitest';
import { inviteMailto, inviteMessage } from '@/components/invites/invite-message';

it('says where to enter and with which e-mail', () => {
  expect(inviteMessage('a@b.co')).toContain('https://dape.app/sign-in com o e-mail a@b.co');
});
it('an address cannot add fields to the message', () => {
  expect(inviteMailto('a&bcc=z@b.co').split('?')[0]).toBe('mailto:a%26bcc%3Dz%40b.co');
});
