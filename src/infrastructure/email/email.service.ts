import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { mailConfig } from '@/config/storage.config';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { buildPasswordResetEmailTemplate, buildVerificationEmailTemplate } from './email.templates';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

@Injectable()
export class EmailService {
  private readonly transporter: Transporter | null = null;

  constructor(
    @Inject(mailConfig.KEY)
    private readonly config: ConfigType<typeof mailConfig>,
    private readonly logger: AppLoggerService,
  ) {
    if (config.driver === 'smtp' && config.smtpHost) {
      this.transporter = nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpSecure,
        ...(config.smtpUser && config.smtpPassword
          ? {
              auth: {
                user: config.smtpUser,
                pass: config.smtpPassword,
              },
            }
          : {}),
      });
    }
  }

  async send(input: SendEmailInput): Promise<void> {
    if (!this.transporter) {
      this.logger.log(
        `[MAIL_DRIVER=log] Email to=${input.to} subject="${input.subject}"`,
        EmailService.name,
      );
      return;
    }

    await this.transporter.sendMail({
      from: this.config.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
  }

  async sendVerificationEmail(to: string, name: string, verificationUrl: string): Promise<void> {
    const template = buildVerificationEmailTemplate({ name, verificationUrl });
    await this.send({ to, ...template });
  }

  async sendPasswordResetEmail(to: string, name: string, resetUrl: string): Promise<void> {
    const template = buildPasswordResetEmailTemplate({ name, resetUrl });
    await this.send({ to, ...template });
  }
}
