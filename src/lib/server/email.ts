// Re-export from the driver-based email module
export {
	sendEmail,
	sendVerificationEmail,
	sendMagicLink,
	sendResetPasswordEmail,
	sendOtpEmail,
	sendEmailChangeVerificationEmail,
	sendEmailChangedNotificationEmail
} from './email/index';
