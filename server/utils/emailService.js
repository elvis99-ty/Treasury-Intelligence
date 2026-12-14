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

export const sendOtpEmail = async (toEmail, otp, purpose = 'Verification') => {
  // Always log to terminal for local debugging / backup
  console.log("------------------------------------------");
  console.log(`[SECURITY PROTOCOL] ${purpose.toUpperCase()} FOR: ${toEmail}`);
  console.log(`VERIFICATION CODE (OTP): ${otp}`);
  console.log("------------------------------------------");

  if (!transporter) {
    return { sent: false, reason: 'Email transporter not configured' };
  }

  const subject = purpose === 'Password Recovery' 
    ? 'Treasury Intelligence - Password Recovery Sequence'
    : 'Treasury Intelligence - Node Activation Code';

  const htmlContent = `
    <div style="background-color: #020617; color: #ffffff; padding: 40px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 16px; border: 1px solid #1e293b;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="color: #3b82f6; font-size: 24px; letter-spacing: -0.05em; margin: 0; text-transform: uppercase;">Treasury Intelligence</h1>
        <p style="color: #64748b; font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; margin-top: 6px;">Secure Financial Ledger</p>
      </div>

      <div style="background-color: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
        <p style="color: #94a3b8; font-size: 14px; margin-top: 0;">Use the following 6-digit security sequence to complete your ${purpose.toLowerCase()}:</p>
        <div style="font-size: 36px; font-weight: 800; letter-spacing: 0.3em; color: #10b981; padding: 16px 0; font-family: monospace;">
          ${otp}
        </div>
        <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">This code is valid for 10 minutes. Never share this code with anyone.</p>
      </div>

      <div style="text-align: center; color: #475569; font-size: 11px;">
        <p style="margin: 0;">If you did not request this sequence, please ignore this transmission.</p>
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
    console.log(`✉️ Dispatch confirmed: Email sent to ${toEmail} (${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error("⚠️ Email dispatch failure (check SMTP credentials in .env):", error.message);
    return { sent: false, error: error.message };
  }
};
