import nodemailer from 'nodemailer';

const getTransporter = () => {
  const mailUser = process.env.MAIL_USER?.trim();
  const mailPassword = process.env.MAIL_PASSWORD?.trim();
  const mailHost = process.env.MAIL_HOST?.trim() || 'smtp.gmail.com';
  const mailPort = parseInt(process.env.MAIL_PORT || '587', 10);
  const mailSecure = process.env.MAIL_SECURE === 'true';

  if (!mailUser || !mailPassword) {
    throw new Error('Missing MAIL_USER or MAIL_PASSWORD in environment variables. Please configure your backend .env file.');
  }

  return nodemailer.createTransport({
    host: mailHost,
    port: mailPort,
    secure: mailSecure,
    auth: {
      user: mailUser,
      pass: mailPassword,
    },
  });
};

export const sendPasswordResetEmail = async (
  email: string,
  resetToken: string,
  fullName: string,
  frontendUrl: string = 'http://localhost:5173'
): Promise<void> => {
  const transporter = getTransporter();
  const resetLink = `${frontendUrl}/reset-password?token=${resetToken}`;

  const mailOptions = {
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to: email,
    subject: 'Password Reset Request - PixelWind',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Password Reset Request</h2>
        <p>Hi ${fullName},</p>
        <p>We received a request to reset your password for your PixelWind account.</p>
        <p>Click the button below to reset your password. This link will expire in 1 hour.</p>
        <div style="margin: 30px 0;">
          <a href="${resetLink}" style="background-color: #2563eb; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a>
        </div>
        <p style="color: #666; font-size: 14px;">If you didn't request this, please ignore this email.</p>
        <p style="color: #666; font-size: 12px; margin-top: 30px;">This link will expire in 1 hour.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="color: #999; font-size: 12px;">© 2024 PixelWind. All rights reserved.</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
};

export const sendPasswordResetConfirmationEmail = async (
  email: string,
  fullName: string
): Promise<void> => {
  const transporter = getTransporter();

  const mailOptions = {
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to: email,
    subject: 'Password Changed Successfully - PixelWind',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Password Changed Successfully</h2>
        <p>Hi ${fullName},</p>
        <p>Your password has been successfully changed.</p>
        <p>If you did not make this change, please contact support immediately.</p>
        <p style="color: #666; font-size: 14px; margin-top: 30px;">For security reasons, we recommend:</p>
        <ul style="color: #666; font-size: 14px;">
          <li>Using a strong password</li>
          <li>Not sharing your password with anyone</li>
          <li>Logging out from other devices if necessary</li>
        </ul>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="color: #999; font-size: 12px;">© 2024 PixelWind. All rights reserved.</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
};
