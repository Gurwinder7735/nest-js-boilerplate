import * as nodemailer from 'nodemailer';
import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { EmailService } from './email.service';
import { buildPasswordResetEmailTemplate, buildVerificationEmailTemplate } from './email.templates';

describe('EmailService & templates', () => {
  it('escapes HTML characters in templates', () => {
    const verify = buildVerificationEmailTemplate({
      name: '<script>alert(1)</script>',
      verificationUrl: 'https://app.test/verify?t=123',
    });
    expect(verify.html).not.toContain('<script>');
    expect(verify.html).toContain('&lt;script&gt;');

    const reset = buildPasswordResetEmailTemplate({
      name: 'Ada',
      resetUrl: 'https://app.test/reset?t=abc',
    });
    expect(reset.subject).toContain('Reset');
  });

  it('logs email in MAIL_DRIVER=log mode without SMTP server', async () => {
    const logger = { log: jest.fn() } as unknown as AppLoggerService;
    const service = new EmailService(
      {
        driver: 'log',
        from: 'no-reply@example.com',
        smtpHost: undefined,
        smtpPort: 587,
        smtpSecure: false,
        smtpUser: undefined,
        smtpPassword: undefined,
      },
      logger,
    );

    await service.sendVerificationEmail('ada@example.com', 'Ada', 'https://app.test/v');
    await service.sendPasswordResetEmail('ada@example.com', 'Ada', 'https://app.test/r');
    expect(logger.log).toHaveBeenCalledTimes(2);
  });

  it('uses nodemailer transporter when MAIL_DRIVER=smtp', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: 'm1' });
    const createTransportSpy = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as never);

    const logger = { log: jest.fn() } as unknown as AppLoggerService;
    const service = new EmailService(
      {
        driver: 'smtp',
        from: 'no-reply@example.com',
        smtpHost: 'smtp.example.com',
        smtpPort: 587,
        smtpSecure: false,
        smtpUser: 'smtp-user',
        smtpPassword: 'smtp-password',
      },
      logger,
    );

    await service.sendVerificationEmail('ada@example.com', 'Ada', 'https://app.test/v');
    expect(createTransportSpy).toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ada@example.com',
        from: 'no-reply@example.com',
      }),
    );
    createTransportSpy.mockRestore();
  });
});
