const nodemailer = require('nodemailer');

function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.SMTP_FROM
  );
}

async function sendPasswordResetCode(email, code) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP email settings are not configured.');
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: 'Student Management System password reset',
    text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`
  });
}

module.exports = { isEmailConfigured, sendPasswordResetCode };
