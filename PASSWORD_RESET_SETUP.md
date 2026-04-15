# Password Reset & Forgot Password Setup Guide

This guide explains how to set up the password reset functionality with email notifications for PixelWind.

## Features Implemented

✅ Forgot Password functionality for Admins and Students
✅ Password Reset with Email Verification
✅ Email notifications for password reset requests
✅ Email confirmation when password is successfully changed
✅ Token-based reset links (expiry: 1 hour)
✅ Secure token generation and validation

## Backend Implementation

### 1. Update User Model
- Added `resetPasswordToken` field to store hashed reset token
- Added `resetPasswordExpires` field to track token expiration (1 hour validity)

### 2. Email Service
Created `src/utils/emailService.ts` with two main functions:
- `sendPasswordResetEmail()` - Sends password reset link email
- `sendPasswordResetConfirmationEmail()` - Sends confirmation email after successful reset

### 3. Authentication Routes
New API endpoints added:

#### POST `/api/auth/forgot-password`
Request body:
```json
{
  "email": "user@example.com",
  "role": "STUDENT" | "ADMIN"
}
```
Response: Generic success message (for security, doesn't reveal if email exists)

#### POST `/api/auth/reset-password`
Request body:
```json
{
  "token": "reset_token_from_email",
  "newPassword": "newPassword123"
}
```
Response: Success message with redirect to login

## Frontend Implementation

### 1. New Pages Created

#### ForgotPasswordPage (`/forgot-password`)
- Email and role selection
- Email validation
- Loading states
- Success confirmation screen
- Redirect to login after 3 seconds

#### ResetPasswordPage (`/reset-password`)
- Token validation from URL query parameter
- Password and confirm password fields
- Show/hide password toggle
- Password strength validation
- Success confirmation screen
- Error handling for expired tokens

### 2. Updated LoginPage
- Added "Forgot password?" link under password field in each login card
- Links to `/forgot-password` page

### 3. Routes Updated
Added routes in `App.tsx`:
- `/forgot-password` → ForgotPasswordPage
- `/reset-password` → ResetPasswordPage

## Email Configuration

### Prerequisites
- Gmail Account (or another SMTP service)
- For Gmail: Generate App Password (not regular password)

### Setup Instructions

#### Option 1: Using Gmail

1. **Enable 2-Factor Authentication on Google Account**
   - Go to `myaccount.google.com`
   - Select Security
   - Enable 2-Step Verification

2. **Generate App Password**
   - Go to `myaccount.google.com/apppasswords`
   - Select "Mail" and "Windows Computer" (or your device)
   - Google will generate a 16-character password
   - Copy this password

3. **Update `.env` file**
```env
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=your-email@gmail.com
MAIL_PASSWORD=xxxx xxxx xxxx xxxx (16-char app password)
MAIL_FROM=your-email@gmail.com
```

#### Option 2: Using SendGrid

1. **Create SendGrid Account**
   - Go to `sendgrid.com`
   - Create account and verify domain

2. **Generate API Key**
   - Navigate to Settings → API Keys
   - Create new API Key

3. **Update `.env` file**
```env
MAIL_HOST=smtp.sendgrid.net
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=apikey
MAIL_PASSWORD=SG.xxxxxxxxxxxxx (your API key)
MAIL_FROM=noreply@yourdomain.com
```

#### Option 3: Using Mailgun

1. **Create Mailgun Account**
   - Go to `mailgun.com`
   - Set up account and domain

2. **Get SMTP Credentials**
   - Navigate to domain settings
   - Copy SMTP credentials

3. **Update `.env` file**
```env
MAIL_HOST=smtp.mailgun.org
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=postmaster@yourdomain.mailgun.org
MAIL_PASSWORD=your-mailgun-password
MAIL_FROM=noreply@yourdomain.com
```

## Installation

### Backend
```bash
cd backend
npm install
# (nodemailer and @types/nodemailer are already added to package.json)
```

### Frontend
No additional packages needed (already installed)

## Testing

### Manual Testing Flow

1. **Test Forgot Password**
   - Navigate to `/forgot-password`
   - Enter your test email
   - Select role (Student/Admin)
   - Submit form
   - Check email inbox for reset link

2. **Test Reset Password**
   - Click reset link from email
   - Enter new password
   - Confirm password
   - Submit
   - Verify success message
   - Try login with new password

### Test Email Accounts
Create test accounts using `/api/seed` or admin panel:
```
Email: test.student@pixelwind.com
Role: STUDENT
Password: initialPassword123

Email: test.admin@pixelwind.com
Role: ADMIN
Password: initialPassword123
```

## Security Considerations

1. **Token Security**
   - Tokens are hashed before storage
   - Tokens expire after 1 hour
   - One-time use (token cleared after successful reset)

2. **Email Security**
   - Never reveals if email exists (prevents username enumeration)
   - Links are unique per request
   - Reset link includes frontend domain check

3. **Password Security**
   - Minimum 6 characters (can be increased in `auth.ts`)
   - Passwords are hashed with bcryptjs (12 salt rounds)
   - Original password is never sent in responses

## Troubleshooting

### "Failed to send reset email"
- Check `.env` file has correct MAIL_* variables
- Verify email service credentials
- Check internet connection
- For Gmail: Ensure App Password is 16 characters (spaces included)

### "Invalid or expired reset token"
- Token expired (valid for 1 hour only)
- User already reset password with this token
- User ID mismatch
- Request new reset link

### Emails going to spam
- Add domain verification (SPF, DKIM, DMARC records)
- Use dedicated email service (SendGrid, Mailgun)
- Check email service reputation

### "Email not received"
- Check spam/junk folder
- Verify email address is correct
- Confirm SMTP credentials are valid
- Check email service logs

## API Response Examples

### Forgot Password - Success
```json
{
  "message": "If email exists, password reset link has been sent"
}
```

### Reset Password - Success
```json
{
  "message": "Password has been reset successfully. Please login with your new password."
}
```

### Reset Password - Error
```json
{
  "message": "Invalid or expired reset token"
}
```

## Future Enhancements

- [ ] Social login (Google, GitHub)
- [ ] SMS-based password reset
- [ ] Backup codes for account recovery
- [ ] Password reset history
- [ ] Email change verification
- [ ] Two-factor authentication
- [ ] Rate limiting on forgot password endpoint
- [ ] Admin dashboard for user account recovery

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review error messages in browser console
3. Check backend logs for email sending errors
4. Verify all environment variables are set correctly
