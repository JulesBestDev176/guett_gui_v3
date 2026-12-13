import type { EmailMessage } from '../domain/email-provider';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

export function renderInvitationEmail(input: {
  farmName: string;
  roleLabel: string;
  link: string;
}): Omit<EmailMessage, 'to'> {
  const farmName = escapeHtml(input.farmName);
  const roleLabel = escapeHtml(input.roleLabel);
  const link = escapeHtml(input.link);

  return {
    subject: `Invitation à rejoindre ${input.farmName} sur GuetteGui`,
    text: `Bonjour,\n\nVous êtes invité(e) à rejoindre l’élevage « ${input.farmName} » en tant que ${input.roleLabel}.\n\nAccepter l’invitation : ${input.link}\n`,
    html: `<p>Bonjour,</p><p>Vous êtes invité(e) à rejoindre l’élevage « ${farmName} » en tant que ${roleLabel}.</p><p><a href="${link}">Accepter l’invitation</a></p>`,
  };
}

export function renderPasswordResetEmail(input: { link: string }): Omit<EmailMessage, 'to'> {
  const link = escapeHtml(input.link);
  return {
    subject: 'Réinitialisation de votre mot de passe GuetteGui',
    text: `Bonjour,\n\nVous avez demandé à réinitialiser votre mot de passe.\n\nChoisir un nouveau mot de passe : ${input.link}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.\n`,
    html: `<p>Bonjour,</p><p>Vous avez demandé à réinitialiser votre mot de passe.</p><p><a href="${link}">Choisir un nouveau mot de passe</a></p><p>Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p>`,
  };
}
