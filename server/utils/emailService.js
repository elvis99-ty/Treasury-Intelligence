import nodemailer from 'nodemailer';

let transporter = null;

const initializeTransporter = () => {
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
};

initializeTransporter();

export const sendOtpEmail = async (toEmail, otp, purpose = 'Account Verification') => {
  // Log OTP only in local development (never print live user codes to production server logs)
  if (process.env.NODE_ENV !== 'production') {
    console.log('------------------------------------------');
    console.log(`[DEV OTP] ${purpose.toUpperCase()} FOR: ${toEmail}`);
    console.log(`VERIFICATION CODE (OTP): ${otp}`);
    console.log('------------------------------------------');
  }

  if (!transporter) {
    return { sent: false, reason: 'Email transporter not configured' };
  }

  const isRecovery = purpose === 'Password Recovery';
  const subject = isRecovery
    ? 'Treasury Intelligence — Password Reset Code'
    : 'Treasury Intelligence — Verify Your Email Address';

  const heading = isRecovery ? 'Password Reset Request' : 'Verify Your Email Address';
  const bodyCopy = isRecovery
    ? 'Use the 6-digit verification code below to reset your Treasury Intelligence password:'
    : 'Welcome to Treasury Intelligence. Enter the 6-digit code below to activate your private financial workspace:';

  const htmlContent = `
    <div style="background-color: #f8fafc; padding: 36px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <div style="background-color: #ffffff; color: #0f172a; max-width: 540px; margin: 0 auto; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="padding: 28px 32px 20px; border-bottom: 1px solid #f1f5f9; text-align: center;">
          <h1 style="color: #0f172a; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; margin: 0;">
            TREASURY <span style="color: #2563eb;">INTELLIGENCE</span>
          </h1>
          <p style="color: #64748b; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; margin: 6px 0 0;">
            Double-Entry Financial Platform · By Victech
          </p>
        </div>

        <div style="padding: 28px 32px; text-align: center;">
          <h2 style="color: #0f172a; font-size: 16px; font-weight: 700; margin: 0 0 10px;">${heading}</h2>
          <p style="color: #475569; font-size: 13px; line-height: 1.6; margin: 0 0 22px;">
            ${bodyCopy}
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 24px; margin: 0 auto 20px; display: inline-block;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 0.28em; color: #2563eb; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
              ${otp}
            </span>
          </div>

          <p style="color: #64748b; font-size: 12px; margin: 0;">
            This code expires in <strong>10 minutes</strong>. Never share it with anyone.
          </p>
        </div>

        <div style="background-color: #f8fafc; padding: 16px 32px; border-top: 1px solid #f1f5f9; text-align: center;">
          <p style="color: #94a3b8; font-size: 11px; margin: 0;">
            If you did not request this email, you can safely ignore it.
          </p>
        </div>
      </div>
    </div>
  `;

  try {
    const info = await transporter.sendMail({
      from: `"Treasury Intelligence" <${process.env.EMAIL_USER}>`,
      to: toEmail,
      subject,
      html: htmlContent,
    });
    console.log(`Email dispatched to ${toEmail} (${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email dispatch failure (check SMTP credentials):', error.message);
    return { sent: false, error: error.message };
  }
};
