import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from '@resend/node';
import sgMail from '@sendgrid/mail';
import { SendEmailCommand, SESClient } from '@aws-sdk/client-ses';

export type MailerProvider = 'log' | 'resend' | 'sendgrid' | 'ses';

export interface MailMessage {
  to: string;
  subject: string;
  template: string;
  context: Record<string, unknown>;
}

interface Renderer {
  html: string;
  text: string;
}

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly provider: MailerProvider;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly appUrl: string;
  private readonly resend: Resend | null = null;
  private readonly ses: SESClient | null = null;

  constructor(config: ConfigService) {
    this.provider = (config.get<string>('MAIL_PROVIDER', 'log') as MailerProvider) ?? 'log';
    this.fromEmail = config.get<string>('MAIL_FROM_EMAIL', 'no-reply@psyber.co');
    this.fromName = config.get<string>('MAIL_FROM_NAME', 'Psyber');
    this.appUrl = config.get<string>('NEXT_PUBLIC_APP_URL', 'http://localhost:3000');

    switch (this.provider) {
      case 'resend': {
        const key = config.get<string>('RESEND_API_KEY');
        this.resend = key ? new Resend(key) : null;
        break;
      }
      case 'sendgrid': {
        const key = config.get<string>('SENDGRID_API_KEY');
        if (key) sgMail.setApiKey(key);
        break;
      }
      case 'ses': {
        this.ses = new SESClient({
          region: config.get<string>('AWS_REGION', 'us-east-1'),
          credentials:
            config.get<string>('AWS_ACCESS_KEY_ID') && config.get<string>('AWS_SECRET_ACCESS_KEY')
              ? {
                  accessKeyId: config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
                  secretAccessKey: config.getOrThrow<string>('AWS_SECRET_ACCESS_KEY'),
                }
              : undefined,
        });
        break;
      }
      default:
        break;
    }
  }

  async send(message: MailMessage): Promise<void> {
    const rendered = this.render(message);
    const from = `${this.fromName} <${this.fromEmail}>`;

    try {
      switch (this.provider) {
        case 'resend':
          if (!this.resend) throw new Error('resend not configured');
          await this.resend.emails.send({
            from,
            to: message.to,
            subject: message.subject,
            html: rendered.html,
            text: rendered.text,
          });
          break;
        case 'sendgrid':
          await sgMail.send({
            from,
            to: message.to,
            subject: message.subject,
            html: rendered.html,
            text: rendered.text,
          });
          break;
        case 'ses':
          if (!this.ses) throw new Error('ses not configured');
          await this.ses.send(
            new SendEmailCommand({
              Source: from,
              Destination: { ToAddresses: [message.to] },
              Message: {
                Subject: { Data: message.subject, Charset: 'UTF-8' },
                Body: {
                  Html: { Data: rendered.html, Charset: 'UTF-8' },
                  Text: { Data: rendered.text, Charset: 'UTF-8' },
                },
              },
            }),
          );
          break;
        default:
          this.logger.log(`[mail:log] to=${message.to} template=${message.template}`);
          this.logger.debug(rendered.text);
      }
    } catch (err) {
      this.logger.error(`mailer ${this.provider} send failed: ${(err as Error).message}`);
      throw err;
    }
  }

  async sendVerificationEmail(to: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Verify your email',
      template: 'verify-email',
      context: { verifyUrl: `${this.appUrl}/verify-email?token=${token}` },
    });
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Reset your password',
      template: 'reset-password',
      context: { resetUrl: `${this.appUrl}/reset-password?token=${token}` },
    });
  }

  async sendInvitationEmail(
    to: string,
    args: { token: string; organizationName: string; inviterEmail: string; roleName: string },
  ): Promise<void> {
    await this.send({
      to,
      subject: `You're invited to ${args.organizationName}`,
      template: 'invitation',
      context: {
        ...args,
        acceptUrl: `${this.appUrl}/invitations/accept?token=${args.token}`,
      },
    });
  }

  private render(message: MailMessage): Renderer {
    const ctx = message.context;
    const url = (ctx.verifyUrl ?? ctx.resetUrl ?? ctx.acceptUrl ?? '') as string;
    const cta =
      message.template === 'verify-email'
        ? 'Verify email'
        : message.template === 'reset-password'
          ? 'Reset password'
          : message.template === 'invitation'
            ? 'Accept invitation'
            : 'Open';

    const html = `<!doctype html>
<html><body style="font-family:system-ui,sans-serif;background:#f5f5f7;padding:40px">
  <table role="presentation" style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <tr><td>
      <h1 style="margin:0 0 16px 0;font-size:20px">${escapeHtml(message.subject)}</h1>
      <p style="color:#374151;line-height:1.5">
        ${this.renderTemplateBody(message)}
      </p>
      ${
        url
          ? `<p style="margin:24px 0"><a href="${url}" style="background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${cta}</a></p>
             <p style="color:#6b7280;font-size:12px;word-break:break-all">${url}</p>`
          : ''
      }
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0" />
      <p style="color:#9ca3af;font-size:12px">Psyber Marketing OS · ${this.fromEmail}</p>
    </td></tr>
  </table>
</body></html>`;

    const text = `${message.subject}\n\n${this.renderTemplateBody(message, true)}${url ? `\n\n${cta}: ${url}` : ''}`;
    return { html, text };
  }

  private renderTemplateBody(message: MailMessage, plain = false): string {
    const ctx = message.context as Record<string, string>;
    switch (message.template) {
      case 'verify-email':
        return plain
          ? 'Confirm your email to activate your account.'
          : 'Confirm your email to activate your account.';
      case 'reset-password':
        return 'Someone requested a password reset for your account. This link expires in 60 minutes. Ignore this email if you did not request it.';
      case 'invitation':
        return `${ctx.inviterEmail ?? 'A teammate'} invited you to join ${ctx.organizationName ?? 'their workspace'} as ${ctx.roleName ?? 'a member'}.`;
      default:
        return 'Open the link below to continue.';
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
