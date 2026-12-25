import { env } from '$env/dynamic/private';
import { escapeHtml } from '../../utils/sanitize';
import type { EmailDriver } from './types';
import { createPlunkDriver } from './plunk';
import { createCloudflareDriver } from './cloudflare';

// ---------------------------------------------------------------------------
// Noop driver (fallback when no email config)
// ---------------------------------------------------------------------------

function createNoopDriver(): EmailDriver {
	return {
		async send({ to, subject, text }) {
			console.log('================================================================');
			console.log('Email sending is disabled (no credentials). Logging email instead:');
			console.log(`To: ${to}`);
			console.log(`Subject: ${subject}`);
			console.log(`Text Body:\n${text}`);
			console.log('================================================================');
			return { messageId: 'noop' };
		}
	};
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

let driverPromise: Promise<EmailDriver> | null = null;

async function getEmailDriver(): Promise<EmailDriver> {
	if (driverPromise) return driverPromise;

	driverPromise = (async () => {
		const driverName = env.EMAIL_DRIVER || 'auto';
		const envRecord = env as unknown as Record<string, string | undefined>;

		if (driverName === 'smtp' || driverName === 'auto') {
			const { createSmtpDriver } = await import('./smtp.js').catch(() => ({
				createSmtpDriver: null
			}));
			if (createSmtpDriver) {
				const driver = await createSmtpDriver(envRecord);
				if (driver) return driver;
			}
		}
		if (driverName === 'plunk' || driverName === 'auto') {
			const driver = await createPlunkDriver(envRecord);
			if (driver) return driver;
		}
		if (driverName === 'cloudflare') {
			const driver = await createCloudflareDriver(envRecord);
			if (driver) return driver;
		}
		return createNoopDriver();
	})();

	return driverPromise;
}

// ---------------------------------------------------------------------------
// Public API (exact same signatures as before)
// ---------------------------------------------------------------------------

export async function sendEmail(to: string, subject: string, text: string, html: string) {
	const driver = await getEmailDriver();
	const from = env.SMTP_FROM || env.RESEND_FROM_EMAIL || 'noreply@sazanami.local';
	return driver.send({ to, subject, text, html, from });
}

export async function sendVerificationEmail(user: { name: string; email: string }, url: string) {
	const username = user.name || '';
	const safeUsername = escapeHtml(username);
	const safeUrl = escapeHtml(url);
	const subject = '【Sazanami】メールアドレスの確認';
	const text =
		`こんにちは ${username}。\n` +
		`メールアドレスを確認するには、以下のリンクをクリックしてください：\n` +
		`${url}\n` +
		`もしこの操作に心当たりがない場合は、このメールを無視してください。`;

	const html = `
        <p>こんにちは ${safeUsername}。</p>
        <p>以下のボタンをクリックしてメールアドレスを確認してください。</p>
        <p><a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;">メールアドレスを確認する</a></p>
        <p>リンクが機能しない場合はこちらの URL をコピーしてブラウザに貼り付けてください：</p>
        <p>${safeUrl}</p>
        <p>もしこの操作に心当たりがない場合は、このメールを無視してください。</p>`;

	return sendEmail(user.email, subject, text, html);
}

export async function sendMagicLink({ email, url }: { email: string; url: string }) {
	const safeUrl = escapeHtml(url);
	const subject = '【Sazanami】ログインしてください';
	const text =
		`ログインするには、以下のリンクをクリックしてください：\n` +
		`${url}\n` +
		`もしこの操作に心当たりがない場合は、このメールを無視してください。`;

	const html = `
        <p>以下のボタンをクリックしてログインしてください。</p>
        <p><a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;">ログインする</a></p>
        <p>リンクが機能しない場合はこちらの URL をコピーしてブラウザに貼り付けてください：</p>
        <p>${safeUrl}</p>
        <p>もしこの操作に心当たりがない場合は、このメールを無視してください。</p>`;

	return sendEmail(email, subject, text, html);
}

export async function sendOtpEmail({
	email,
	otp,
	type
}: {
	email: string;
	otp: string;
	type: 'sign-in' | 'email-verification' | 'forget-password' | 'change-email';
}) {
	const action =
		type === 'email-verification'
			? 'メールアドレスの確認'
			: type === 'forget-password'
				? 'パスワードの再設定'
				: type === 'change-email'
					? 'メールアドレスの変更'
					: 'ログイン';
	const subject = `【Sazanami】${action}用のワンタイムコード`;
	const safeOtp = escapeHtml(otp);
	const text =
		`Sazanami の${action}用ワンタイムコードです：\n` +
		`${otp}\n` +
		`有効期限は5分です。このコードは他人に教えないでください。\n` +
		`もしこの操作に心当たりがない場合は、このメールを無視してください。`;
	const html = `
        <p>Sazanami の${escapeHtml(action)}用ワンタイムコードです。</p>
        <p style="font-size:28px;font-weight:bold;letter-spacing:0.3em;">${safeOtp}</p>
        <p>有効期限は5分です。このコードは他人に教えないでください。</p>
        <p>もしこの操作に心当たりがない場合は、このメールを無視してください。</p>`;

	return sendEmail(email, subject, text, html);
}

export async function sendResetPasswordEmail(user: { name: string; email: string }, url: string) {
	const username = user.name || '';
	const safeUsername = escapeHtml(username);
	const safeUrl = escapeHtml(url);
	const subject = '【Sazanami】パスワードの再設定';
	const text =
		`こんにちは ${username}。\n` +
		`パスワードを再設定するには、以下のリンクをクリックしてください：\n` +
		`${url}\n` +
		`もしこの操作に心当たりがない場合は、このメールを無視してください。`;

	const html = `
        <p>こんにちは ${safeUsername}。</p>
        <p>以下のボタンをクリックしてパスワードを再設定してください。</p>
        <p><a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;">パスワードを再設定する</a></p>
        <p>リンクが機能しない場合はこちらの URL をコピーしてブラウザに貼り付けてください：</p>
        <p>${safeUrl}</p>
        <p>もしこの操作に心当たりがない場合は、このメールを無視してください。</p>`;

	return sendEmail(user.email, subject, text, html);
}

/** メールアドレス変更の確認リンクを「新しいメールアドレス」に送る */
export async function sendEmailChangeVerificationEmail(
	user: { name: string; newEmail: string },
	url: string
) {
	const username = user.name || '';
	const safeUsername = escapeHtml(username);
	const safeUrl = escapeHtml(url);
	const subject = '【Sazanami】メールアドレスの変更の確認';
	const text =
		`こんにちは ${username}。\n` +
		`Sazanami のメールアドレス変更を完了するには、以下のリンクをクリックしてください：\n` +
		`${url}\n` +
		`このリンクの有効期限は1時間で、1回限り有効です。\n` +
		`もしこの操作に心当たりがない場合は、このメールを無視してください。メールアドレスは変更されません。`;

	const html = `
        <p>こんにちは ${safeUsername}。</p>
        <p>以下のボタンをクリックして、メールアドレスの変更を確認してください。</p>
        <p><a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;">メールアドレスの変更を確認する</a></p>
        <p>リンクが機能しない場合はこちらの URL をコピーしてブラウザに貼り付けてください：</p>
        <p>${safeUrl}</p>
        <p>このリンクの有効期限は1時間で、1回限り有効です。</p>
        <p>もしこの操作に心当たりがない場合は、このメールを無視してください。メールアドレスは変更されません。</p>`;

	return sendEmail(user.newEmail, subject, text, html);
}

/** メールアドレス変更が完了したことを「旧メールアドレス」に通知する（ベストエフォート） */
export async function sendEmailChangedNotificationEmail(user: {
	name: string;
	oldEmail: string;
	newEmail: string;
}) {
	const username = user.name || '';
	const safeUsername = escapeHtml(username);
	const safeOld = escapeHtml(user.oldEmail);
	const safeNew = escapeHtml(user.newEmail);
	const subject = '【Sazanami】メールアドレスが変更されました';
	const text =
		`こんにちは ${username}。\n` +
		`Sazanami アカウントのメールアドレスが変更されました。\n` +
		`変更前: ${user.oldEmail}\n` +
		`変更後: ${user.newEmail}\n` +
		`もしこの操作に心当たりがない場合は、パスワードの再設定を行ってください。`;

	const html = `
        <p>こんにちは ${safeUsername}。</p>
        <p>Sazanami アカウントのメールアドレスが変更されました。</p>
        <p>変更前: ${safeOld}<br />変更後: ${safeNew}</p>
        <p>もしこの操作に心当たりがない場合は、パスワードの再設定を行ってください。</p>`;

	return sendEmail(user.oldEmail, subject, text, html);
}
