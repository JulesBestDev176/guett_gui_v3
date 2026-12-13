import { describe, expect, it } from 'vitest';
import { renderInvitationEmail, renderPasswordResetEmail } from '../src/modules/email/application/email-templates';

describe('templates d’e-mail', () => {
  it('échappe les données dynamiques du HTML d’invitation et conserve le lien dans le texte', () => {
    const link = 'https://example.test/accept?token=secret&source=invite';
    const message = renderInvitationEmail({
      farmName: '<script>alert(1)</script>',
      roleLabel: '<img src=x onerror=alert(1)>',
      link,
    });

    expect(message.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(message.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(message.html).not.toContain('<script>');
    expect(message.html).not.toContain('<img');
    expect(message.html).toContain('href="https://example.test/accept?token=secret&amp;source=invite"');
    expect(message.text).toContain(link);
  });

  it('inclut le lien de récupération dans les versions HTML et texte', () => {
    const link = 'https://example.test/reset?token=secret&source=email';
    const message = renderPasswordResetEmail({ link });

    expect(message.text).toContain(link);
    expect(message.html).toContain('href="https://example.test/reset?token=secret&amp;source=email"');
  });
});
