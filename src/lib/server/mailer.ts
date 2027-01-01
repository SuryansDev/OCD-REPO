import nodemailer from 'nodemailer';

/**
 * Sends through any SMTP account, so a free Gmail or Brevo one is enough.
 * Nothing is sent until SMTP_USER and SMTP_PASS are set.
 */
export function isMailerConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function createMailer() {
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    // Never the password or a mail over a line that stayed open
    requireTLS: port !== 465,
    pool: true,
    maxConnections: 3,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const from = process.env.EMAIL_FROM || `OCD <${process.env.SMTP_USER}>`;

  return {
    send: (mail: { to: string; subject: string; text: string; html: string }) => transport.sendMail({ from, ...mail }),
    close: () => transport.close(),
  };
}
