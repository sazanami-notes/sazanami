// 名前空間: auth
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en は英語 UI の文言。キーは "auth." で始める。
import type { MessageDict } from '../index';

export const auth: { ja: MessageDict; en: MessageDict } = {
	ja: {
		// 共通
		'auth.common.login': 'ログイン',
		'auth.common.register': '新規登録',
		'auth.common.untitled': '無題のノート',
		'auth.common.emptyBody': '本文はありません。',
		'auth.common.unexpectedError': '予期せぬエラーが発生しました。',
		'auth.common.emailRequired': 'メールアドレスを入力してください。',
		'auth.common.homeAria': 'Sazanami のトップへ',

		// ランディングページ（/）
		'auth.landing.title': 'Sazanami | 思考のさざなみを、すべて書き留める',
		'auth.landing.description':
			'思考のさざなみを、すべて書き留める。Markdownで書けるメモアプリ Sazanami。',
		'auth.landing.heroTitleBefore': 'Capture Every ',
		'auth.landing.heroTitleAccent': 'Ripple',
		'auth.landing.heroTitleAfter': ' of Thought',
		'auth.landing.heroSubtitle':
			'思考のさざなみを、すべて書き留める。あなたのアイデアが流れ、育つためのミニマルな空間。',
		'auth.landing.startFree': '無料で始める',
		'auth.landing.featuresHeading': '心地よいノート体験を',
		'auth.landing.featureSyncTitle': 'どこでも同期',
		'auth.landing.featureSyncBody':
			'デバイスを問わず、あなたの思考にいつでもアクセス。クラウド同期で安心です。',
		'auth.landing.featureThemesTitle': '多彩なテーマ',
		'auth.landing.featureThemesBody':
			'海のさざなみのように、心地よい複数のテーマを用意。あなたの気分に合わせて選べます。',
		'auth.landing.featureEditorTitle': 'ミニマルな編集',
		'auth.landing.featureEditorBody':
			'集中を妨げない、洗練されたエディタ。マークダウン形式で直感的に記述できます。',
		'auth.landing.featureSearchTitle': '強力な検索',
		'auth.landing.featureSearchBody':
			'溜まったノートも瞬時に検索。あなたの知識をいつでも引き出せます。',
		'auth.landing.ctaHeading': 'さあ、ノートを書き始めましょう',
		'auth.landing.ctaButton': '今すぐ登録',
		'auth.landing.aboutLink': 'Sazanamiについて',
		'auth.landing.copyright': '© 2024 Sazanami. All rights reserved.',

		// ログイン（/login）
		'auth.login.title': 'ログイン - Sazanami',
		'auth.login.description': 'Sazanamiにログイン、または新規登録する。',
		'auth.login.invalidLink': '無効なリンクです。',
		'auth.login.signInFailed': 'ログイン出来ませんでした。',
		'auth.login.passkeyFailed': 'パスキーによるログインに失敗しました。',
		'auth.login.guestFailed': 'ゲストログインに失敗しました。',
		'auth.login.guestName': 'ゲスト ({id})',
		'auth.login.guestStart': 'アカウント不要で始める (ゲスト)',
		'auth.login.passkeyLogin': 'パスキーでログイン',
		'auth.login.magicLinkLogin': 'マジックリンクでログイン',
		'auth.login.magicLinkRegister': 'マジックリンクで登録',
		'auth.login.googleLogin': 'Googleでログイン',
		'auth.login.googleRegister': 'Googleで登録',
		'auth.login.discordLogin': 'Discordでログイン',
		'auth.login.discordRegister': 'Discordで登録',
		'auth.login.passwordLogin': 'IDとパスワードでログイン',
		'auth.login.passwordRegister': 'IDとパスワードで登録',

		// 人間確認（Turnstile・任意）
		'auth.turnstile.required': '認証を完了してください。',
		'auth.turnstile.failed': '認証に失敗しました。もう一度お試しください。',

		// 二要素認証（/login/two-factor）
		'auth.twoFactor.title': '2要素認証',
		'auth.twoFactor.totpDescription':
			'認証アプリ（Google Authenticator等）に表示されている6桁のコードを入力してください。',
		'auth.twoFactor.backupDescription': '保存しておいたバックアップコードを入力してください。',
		'auth.twoFactor.codeLabel': '認証コード',
		'auth.twoFactor.backupCodeLabel': 'バックアップコード',
		'auth.twoFactor.backupPlaceholder': 'バックアップコードを入力',
		'auth.twoFactor.submit': '認証してログイン',
		'auth.twoFactor.useBackup': 'バックアップコードを使用する',
		'auth.twoFactor.useTotp': '認証アプリを使用する',
		'auth.twoFactor.backToLogin': 'ログインに戻る',
		'auth.twoFactor.failed': '認証に失敗しました。',

		// パスワード再設定（/reset-password）
		'auth.reset.title': 'パスワード再設定 - Sazanami',
		'auth.reset.heading': 'パスワードの再設定',
		'auth.reset.passwordMismatch': 'パスワードが一致しません。',
		'auth.reset.invalidToken': '無効なトークンです。',
		'auth.reset.failed': 'パスワードのリセットに失敗しました。',
		'auth.reset.success':
			'パスワードが正常にリセットされました。5秒後にログインページに移動します。',
		'auth.reset.invalidAccess': '無効なアクセスです。トークンが見つかりません。',
		'auth.reset.newPassword': '新しいパスワード',
		'auth.reset.confirmPassword': '新しいパスワード（確認）',
		'auth.reset.submit': 'パスワードを更新する',

		// Sazanamiについて（/about）
		'auth.about.title': 'Sazanamiについて - Sazanami',
		'auth.about.description':
			'Sazanamiは「Markdownで書けるScrapbox」を基本コンセプトにしたノートテイキングアプリです。',
		'auth.about.heading': 'Sazanamiについて',
		'auth.about.tagline': '思考のさざなみを、すべて書き留める。',
		'auth.about.whatIsHeading': 'Sazanamiとは',
		'auth.about.whatIsBefore':
			'Sazanamiは「Markdownで書けるScrapbox」を基本コンセプトにした、ノートテイキングアプリです。 思いついたことをタイムラインに素早く書き留め、ノート同士を',
		'auth.about.whatIsLink': '[[Wikiリンク]]',
		'auth.about.whatIsAfter': 'でつなぎ、Boxや検索からいつでも引き出せます。',
		'auth.about.markdownNote':
			'メモはMarkdownのまま保存されるので、書いた内容が特定のサービスに縛られることはありません。',
		'auth.about.gitlabDescription':
			'開発はGitLabで行っています。ソースコードの閲覧や、バグ報告・機能の要望はこちらからどうぞ。',
		'auth.about.gitlabProjectLabel': 'GitLab プロジェクト',
		'auth.about.gitlabProjectNote': 'ソースコードや開発の履歴を見る',
		'auth.about.gitlabIssuesLabel': '作業アイテム（Issue 一覧）',
		'auth.about.gitlabIssuesNote': 'バグ報告・要望の状況を確認する',
		'auth.about.gitlabNewIssueLabel': '新しい Issue を作成',
		'auth.about.gitlabNewIssueNote': 'バグ報告や機能の要望を送る',
		'auth.about.termsHeading': '利用規約・プライバシー',
		'auth.about.termsBody':
			'Sazanami の利用規約とプライバシーポリシーです。ご利用前にご確認ください。',
		'auth.about.termsLinkNote': 'サービスの利用条件を確認する',
		'auth.about.privacyLinkNote': '個人情報の取扱いを確認する',

		// 登録時の同意文言（LP・/login）
		'auth.consent.notice': '登録すると利用規約・プライバシーポリシーに同意したものとみなされます。',

		// 規約・プライバシー共通（/terms・/privacy）
		'auth.legal.backToAbout': 'Sazanamiについて',
		// TODO(公開前): 運営者名・連絡先メールアドレスを実データに差し替える
		'auth.legal.operatorLine': '運営者: 〔運営者名〕（※公開前に記入）',
		'auth.legal.contactLine': '連絡先: 〔連絡先メールアドレス〕（※公開前に記入）',

		// 利用規約（/terms）
		'auth.terms.title': '利用規約 - Sazanami',
		'auth.terms.description': 'Sazanami の利用規約です。サービスの利用条件について定めています。',
		'auth.terms.heading': '利用規約',
		// TODO(公開前): 制定日・最終更新日を実日付に差し替える
		'auth.terms.effectiveDate': '制定日: 〔YYYY年MM月DD日〕（※公開前に記入）',
		'auth.terms.lastUpdated': '最終更新日: 〔YYYY年MM月DD日〕（※公開前に記入）',
		'auth.terms.intro':
			'この利用規約（以下「本規約」といいます。）は、〔運営者名〕（※公開前に記入。以下「運営者」といいます。）が提供するメモ・ノートサービス「Sazanami」（以下「本サービス」といいます。）の利用条件を定めるものです。利用者は、本規約に同意したうえで本サービスを利用するものとします。',
		'auth.terms.scopeHeading': '第1条（適用）',
		'auth.terms.scopeBody':
			'本規約は、運営者が提供する本サービス（メモ・公開ノート機能その他これに付随する機能を含みます。）の利用に関し、運営者と利用者との間に適用されます。',
		'auth.terms.accountHeading': '第2条（アカウント）',
		'auth.terms.accountBody1':
			'利用者は、正確かつ最新の情報を用いてアカウントを登録するものとします。アカウントの認証情報およびパスキーの管理は利用者の責任で行うものとし、第三者に利用させてはなりません。利用者のアカウントを通じて行われた行為は、利用者本人によるものとみなします。',
		'auth.terms.accountBody2':
			'利用者は、設定画面または運営者への連絡により、いつでもアカウントを削除できます。アカウント削除後の情報の取扱いは、プライバシーポリシーに従います。',
		'auth.terms.contentHeading': '第3条（投稿コンテンツの権利）',
		'auth.terms.contentBody1':
			'利用者が本サービスに投稿したメモ・ノートその他のコンテンツ（以下「投稿コンテンツ」といいます。）の著作権その他の権利は、利用者に帰属します。',
		'auth.terms.contentBody2':
			'利用者は、本サービスの提供（保存、表示、検索、バックアップ、埋め込み生成等）に必要な範囲に限り、運営者が投稿コンテンツを利用することを許諾するものとします。',
		'auth.terms.contentBody3':
			'投稿コンテンツの公開設定（非公開／公開）は利用者自身の責任で行うものとします。利用者が公開設定にした投稿コンテンツは第三者が閲覧できるものとし、利用者は、投稿コンテンツが第三者の権利を侵害しないことを表明保証します。',
		'auth.terms.prohibitedHeading': '第4条（禁止事項）',
		'auth.terms.prohibitedIntro':
			'利用者は、本サービスの利用にあたり、次の行為をしてはなりません。',
		'auth.terms.prohibitedItem1': '法令または公序良俗に違反する行為',
		'auth.terms.prohibitedItem2': 'スパム、迷惑行為、その他他人の利用を妨げる行為',
		'auth.terms.prohibitedItem3':
			'第三者または運営者の著作権、プライバシーその他の権利を侵害する行為',
		'auth.terms.prohibitedItem4':
			'本サービスへの不正アクセス、過度な負荷をかける行為、その他運営を妨害する行為',
		'auth.terms.prohibitedItem5': 'マルウェアその他の有害なプログラムを送信または配布する行為',
		'auth.terms.prohibitedItem6': 'その他、運営者が不適切と合理的に判断する行為',
		'auth.terms.changesHeading': '第5条（サービスの変更・停止）',
		'auth.terms.changesBody1':
			'運営者は、利用者に事前に通知することにより、本サービスの内容を変更し、または提供を終了することができます。ただし、緊急の場合、メンテナンスその他やむを得ない場合は、事前の通知なく本サービスの全部または一部を停止できるものとします。',
		'auth.terms.changesBody2':
			'運営者は、本サービスの変更・停止・終了により利用者に生じた損害について、故意または重過失による場合を除き、責任を負いません。',
		'auth.terms.disclaimerHeading': '第6条（免責）',
		'auth.terms.disclaimerBody1':
			'本サービスは現状有姿で提供されます。運営者は、本サービスの完全性、正確性、有用性、特定目的への適合性、第三者権利の非侵害性、継続的な提供およびデータの保存について、明示または黙示を問わず保証しません。',
		'auth.terms.disclaimerBody2':
			'利用者は、投稿コンテンツのバックアップを自己の責任で行うものとします。運営者は、本サービスの利用により生じた利用者の損害について、運営者の故意または重過失による場合を除き、責任を負いません。',
		'auth.terms.modificationHeading': '第7条（本規約の変更）',
		'auth.terms.modificationBody':
			'運営者は、必要と判断した場合、本規約を変更することができます。変更後の本規約は、本サービス上での掲示その他適切な方法により告知した時点から効力を生じるものとします。変更後も本サービスを利用した場合、利用者は変更後の本規約に同意したものとみなされます。',
		'auth.terms.governingHeading': '第8条（準拠法・管轄）',
		'auth.terms.governingBody':
			'本規約は日本法に準拠し、日本法に従って解釈されるものとします。本サービスに関して運営者と利用者との間に紛争が生じた場合、運営者の所在地を管轄する裁判所を第一審の専属的合意管轄裁判所とします。',
		'auth.terms.contactHeading': '第9条（お問い合わせ）',
		'auth.terms.contactBody': '本規約に関するお問い合わせは、以下までご連絡ください。',

		// プライバシーポリシー（/privacy）
		'auth.privacy.title': 'プライバシーポリシー - Sazanami',
		'auth.privacy.description':
			'Sazanami のプライバシーポリシーです。取得する情報とその利用目的について定めています。',
		'auth.privacy.heading': 'プライバシーポリシー',
		// TODO(公開前): 制定日・最終更新日を実日付に差し替える
		'auth.privacy.effectiveDate': '制定日: 〔YYYY年MM月DD日〕（※公開前に記入）',
		'auth.privacy.lastUpdated': '最終更新日: 〔YYYY年MM月DD日〕（※公開前に記入）',
		'auth.privacy.intro':
			'本プライバシーポリシーは、〔運営者名〕（※公開前に記入。以下「運営者」といいます。）が提供するメモ・ノートサービス「Sazanami」（以下「本サービス」といいます。）において、利用者の情報をどのように取得・利用・管理するかを定めるものです。',
		'auth.privacy.collectHeading': '1. 取得する情報',
		'auth.privacy.collectIntro': '運営者は、本サービスの提供にあたり、以下の情報を取得します。',
		'auth.privacy.collectItem1':
			'メールアドレス、ユーザーID、表示名、プロフィール画像など、アカウント登録時または設定時に利用者が提供する情報',
		'auth.privacy.collectItem2':
			'Google や Discord 等のOAuthプロバイダを利用したログイン時に、当該プロバイダから提供されるプロフィール情報（氏名、メールアドレス、プロフィール画像等）',
		'auth.privacy.collectItem3':
			'利用者が本サービスに投稿したメモ・ノートの内容、公開設定、タグ、リンク等の情報',
		'auth.privacy.collectItem4':
			'IPアドレス、User-Agent、アクセス日時、リクエスト内容、エラーログ等のアクセスログ',
		'auth.privacy.collectItem5':
			'Cookie およびブラウザのローカルストレージに保存される情報（ロケール設定、テーマ設定、セッション等）',
		'auth.privacy.purposeHeading': '2. 利用目的',
		'auth.privacy.purposeIntro': '運営者は、取得した情報を次の目的で利用します。',
		'auth.privacy.purposeItem1': '本サービスの提供、認証およびアカウント管理のため',
		'auth.privacy.purposeItem2':
			'投稿コンテンツの保存、表示、検索、埋め込み（ベクトル）生成など、本サービスの機能を提供するため',
		'auth.privacy.purposeItem3': '本サービスの維持、改善、不具合の調査および不正利用の防止のため',
		'auth.privacy.purposeItem4': '利用者への通知およびお問い合わせへの対応のため',
		'auth.privacy.purposeItem5': '法令に基づく対応および規約違反への対処のため',
		'auth.privacy.providersHeading': '3. 委託先・外部サービス',
		'auth.privacy.providersIntro':
			'運営者は、上記の目的を達成するため、以下の外部サービスを利用しています。これらのサービスには、必要な範囲で利用者の情報が送信・保存されることがあります。',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — 本サービスの実行環境およびデータ・ファイルの保存',
		'auth.privacy.providerItem2': 'Turso — データベースの保存',
		'auth.privacy.providerItem3': 'Plunk — 確認メール、パスワード再設定メール等のメール送信',
		'auth.privacy.providerItem4':
			'OpenRouter — ノートの検索・関連付けのための埋め込み（ベクトル）生成',
		'auth.privacy.providerItem5':
			'Google / Discord 等のOAuthプロバイダ — これらを利用したログインを選択した場合の認証',
		'auth.privacy.providerItem6':
			'Google Analytics（Google LLC）— アクセス状況の統計分析（Cookie を使用）',
		'auth.privacy.thirdPartyHeading': '4. 第三者提供',
		'auth.privacy.thirdPartyBody':
			'運営者は、利用者の情報を、法令に基づく場合、人の生命・身体・財産の保護のために必要で本人の同意を得ることが困難な場合、または前条の委託先に必要な範囲で提供する場合を除き、第三者に提供しません。',
		'auth.privacy.securityHeading': '5. 安全管理',
		'auth.privacy.securityBody':
			'運営者は、取得した情報の漏えい、滅失または毀損の防止その他の安全管理のために必要かつ適切な措置を講じます。',
		'auth.privacy.retentionHeading': '6. 保管期間・削除',
		'auth.privacy.retentionBody1':
			'運営者は、利用目的の達成に必要な期間、利用者の情報を保管します。利用者は、設定画面または運営者への連絡によりアカウントを削除できます。アカウントが削除された場合、運営者は、法令上保存が必要なものを除き、合理的な期間内に当該アカウントに紐づく情報を削除します。',
		'auth.privacy.retentionBody2':
			'公開設定の投稿コンテンツは、削除または非公開化されるまで第三者から閲覧可能であることに留意してください。',
		'auth.privacy.requestsHeading': '7. 開示・訂正・削除等の請求',
		'auth.privacy.requestsBody':
			'利用者は、運営者が保有する自己の個人情報について、開示、訂正、追加、削除、利用停止または第三者提供の停止を求めることができます。請求は、下記の連絡先までご連絡ください。運営者は、本人確認を行ったうえで、法令に従い合理的な期間内に対応します。',
		'auth.privacy.cookiesHeading': '8. Cookie・ローカルストレージ',
		'auth.privacy.cookiesBody':
			'本サービスは、ロケール設定、テーマ設定、ログインセッションの維持および利便性の向上のために Cookie およびブラウザのローカルストレージを使用します。また、アクセス状況の統計分析のために Google Analytics を使用しており、Google が Cookie 等の識別子を用いて利用状況を収集します。利用者はブラウザの設定によりこれらを無効化できますが、その場合、本サービスの一部の機能が利用できなくなることがあります。',
		'auth.privacy.changesHeading': '9. 本ポリシーの改定',
		'auth.privacy.changesBody':
			'運営者は、必要に応じて本プライバシーポリシーを変更することがあります。変更後の内容は、本サービス上での掲示その他適切な方法により告知した時点から適用されます。',
		'auth.privacy.contactHeading': '10. お問い合わせ',
		'auth.privacy.contactBody':
			'本プライバシーポリシーおよび個人情報の取扱いに関するお問い合わせは、以下までご連絡ください。',

		// ログインフォーム（LoginForm）
		'auth.loginForm.loginFailed': 'ログインに失敗しました。',
		'auth.loginForm.registerFailed': '登録に失敗しました。',
		'auth.loginForm.registeredLoginPrompt':
			'登録が完了しました。作成したIDとパスワードでログインしてください。',
		'auth.loginForm.confirmEmailSent':
			'確認用メールを送信しました。メールのリンクをクリックし登録を完了してください。',
		'auth.loginForm.emailNotVerified':
			'メールアドレスの確認が完了していません。確認メールのリンクを開いてください。',
		'auth.loginForm.resendVerification': '確認メールを再送',
		'auth.loginForm.verificationResent':
			'確認メールを再送しました。メールのリンクをクリックし登録を完了してください。',
		'auth.loginForm.resendFailed': '確認メールの再送に失敗しました。',
		'auth.loginForm.displayNameLabel': '表示名（省略時はIDと同じ）',
		'auth.loginForm.displayNamePlaceholder': '例: たろう',
		'auth.loginForm.emailOrIdLabel': 'ユーザーID または メールアドレス',
		'auth.loginForm.emailOrIdPlaceholder': 'ユーザーID または email@example.com',
		'auth.loginForm.passwordLabel': 'Password',
		'auth.loginForm.submitRegister': '登録する',

		// 招待制ベータ（招待コード）
		'auth.invite.hint': '現在は招待制ベータのため、新規登録には招待コードが必要です。',
		'auth.invite.codeLabel': '招待コード',
		'auth.invite.codePlaceholder': '例: SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': '招待コードを入力してください。',
		'auth.invite.invalid': '招待コードが無効か、利用上限に達しています。',
		'auth.invite.redeemFailed': '招待コードの確認に失敗しました。時間をおいて再度お試しください。',

		// マジックリンク（MagicLinkModal）
		'auth.magicLink.nameRequired': 'ユーザーネームを入力してください。',
		'auth.magicLink.nameLabel': 'Name',
		'auth.magicLink.emailLabel': 'Email',
		'auth.magicLink.sent': 'メールを送信しました。メールのリンクからログインしてください。',
		'auth.magicLink.submitLogin': 'メールを受け取ってログイン',
		'auth.magicLink.submitRegister': 'メールを受け取って登録',

		// パスワードを忘れた場合（ForgotPasswordModal）
		'auth.forgot.title': 'パスワードを忘れた場合',
		'auth.forgot.emailLabel': 'Email',
		'auth.forgot.failed': 'パスワード再設定メールの送信に失敗しました。',
		'auth.forgot.sent': 'パスワード再設定用のメールを送信しました。',
		'auth.forgot.submit': '再設定メールを送信',

		// 公開ノート（/p/[id]）
		'auth.publicNote.notFound': 'Note not found',
		'auth.publicNote.updated': '更新:',
		'auth.publicNote.linkedNotes': 'このノートからのリンク',
		'auth.publicNote.sameAuthor': 'この人の関連ノート',
		'auth.publicNote.otherAuthors': 'ほかの人の関連ノート',
		'auth.publicNote.authorHeading': 'このノートを書いた人',

		// 公開プロフィール（/[username]）
		'auth.profile.userNotFound': 'User not found',
		'auth.profile.editProfile': 'プロフィールを編集',
		'auth.profile.noBio': '自己紹介はまだありません。',
		'auth.profile.yourNotes': 'あなたのノート',
		'auth.profile.publicNotes': '公開ノート',
		'auth.profile.noteCount': '{count}件',
		'auth.profile.noPublicNotesOwner': 'まだ公開しているノートがありません',
		'auth.profile.noPublicNotesVisitor': '公開されているノートがありません',
		'auth.profile.noPublicNotesOwnerHint':
			'ノートをBoxに移動して「公開」にすると、ここに並びます。',
		'auth.profile.noPublicNotesVisitorHint': 'このユーザーが公開したノートはまだありません。',
		'auth.profile.openBox': 'Boxを開く',

		// プロフィール編集（/[username]/edit）
		'auth.profileEdit.title': 'プロフィール編集 - Sazanami',
		'auth.profileEdit.heading': 'プロフィールの編集',
		'auth.profileEdit.cancel': 'キャンセル',
		'auth.profileEdit.imageLabel': 'プロフィール画像',
		'auth.profileEdit.imageAlt': 'プロフィールプレビュー',
		'auth.profileEdit.displayNameLabel': '表示名',
		'auth.profileEdit.displayNamePlaceholder': '表示名を入力',
		'auth.profileEdit.usernameLabel': 'ユーザー名 (@)',
		'auth.profileEdit.usernameHint': 'URLになります',
		'auth.profileEdit.usernamePatternTitle': '半角英数字と_-のみ使用できます',
		'auth.profileEdit.usernameNote': '※未設定の場合はシステムIDのURLになります',
		'auth.profileEdit.bioLabel': '自己紹介',
		'auth.profileEdit.bioPlaceholder': '自己紹介を書いてみましょう...',
		'auth.profileEdit.saving': '保存中...',
		'auth.profileEdit.save': '保存する',

		// 読者向けシェル（ReaderShell）
		'auth.readerShell.appAria': 'アプリへ戻る',
		'auth.readerShell.appLabel': 'アプリへ',
		'auth.readerShell.authorFallback': '著者',
		'auth.readerShell.authorProfileAria': '{name} のプロフィールへ',
		'auth.readerShell.footer': 'Sazanami — 思考のさざなみを書き留める',
		'auth.profileEdit.errorNameRequired': '名前は必須です',
		'auth.profileEdit.errorUsernameInvalid': 'ユーザー名は半角英数字と_-のみ使用できます',
		'auth.profileEdit.errorUsernameTaken': 'このユーザー名は既に使用されています',
		'auth.profileEdit.errorUpdateFailed': 'プロフィールの更新に失敗しました'
	},
	en: {
		// Common
		'auth.common.login': 'Log In',
		'auth.common.register': 'Sign Up',
		'auth.common.untitled': 'Untitled Note',
		'auth.common.emptyBody': 'No content.',
		'auth.common.unexpectedError': 'An unexpected error occurred.',
		'auth.common.emailRequired': 'Please enter your email address.',
		'auth.common.homeAria': 'Back to Sazanami Home',

		// Landing page (/)
		'auth.landing.title': 'Sazanami | Capture Every Ripple of Thought',
		'auth.landing.description':
			'Capture every ripple of thought. Sazanami is a Markdown note-taking app.',
		'auth.landing.heroTitleBefore': 'Capture Every ',
		'auth.landing.heroTitleAccent': 'Ripple',
		'auth.landing.heroTitleAfter': ' of Thought',
		'auth.landing.heroSubtitle':
			'Capture every ripple of thought. A minimal space where your ideas can flow and grow.',
		'auth.landing.startFree': 'Get Started Free',
		'auth.landing.featuresHeading': 'A Comfortable Note-Taking Experience',
		'auth.landing.featureSyncTitle': 'Sync Everywhere',
		'auth.landing.featureSyncBody':
			'Access your thoughts from any device, anytime. Cloud sync keeps everything safe.',
		'auth.landing.featureThemesTitle': 'Rich Themes',
		'auth.landing.featureThemesBody':
			'A selection of soothing themes inspired by ocean ripples. Pick the one that suits your mood.',
		'auth.landing.featureEditorTitle': 'Minimal Editing',
		'auth.landing.featureEditorBody':
			'A refined editor that stays out of your way. Write intuitively in Markdown.',
		'auth.landing.featureSearchTitle': 'Powerful Search',
		'auth.landing.featureSearchBody':
			'Search through all your notes in an instant. Your knowledge is always within reach.',
		'auth.landing.ctaHeading': 'Start Writing Your Notes Today',
		'auth.landing.ctaButton': 'Sign Up Now',
		'auth.landing.aboutLink': 'About Sazanami',
		'auth.landing.copyright': '© 2024 Sazanami. All rights reserved.',

		// Login (/login)
		'auth.login.title': 'Log In - Sazanami',
		'auth.login.description': 'Log in to Sazanami or create a new account.',
		'auth.login.invalidLink': 'This link is invalid.',
		'auth.login.signInFailed': 'Could not log in.',
		'auth.login.passkeyFailed': 'Passkey login failed.',
		'auth.login.guestFailed': 'Guest login failed.',
		'auth.login.guestName': 'Guest ({id})',
		'auth.login.guestStart': 'Start Without an Account (Guest)',
		'auth.login.passkeyLogin': 'Log In with a Passkey',
		'auth.login.magicLinkLogin': 'Log In with Magic Link',
		'auth.login.magicLinkRegister': 'Sign Up with Magic Link',
		'auth.login.googleLogin': 'Log In with Google',
		'auth.login.googleRegister': 'Sign Up with Google',
		'auth.login.discordLogin': 'Log In with Discord',
		'auth.login.discordRegister': 'Sign Up with Discord',
		'auth.login.passwordLogin': 'Log In with ID and Password',
		'auth.login.passwordRegister': 'Sign Up with ID and Password',

		// Human verification (Turnstile, optional)
		'auth.turnstile.required': 'Please complete the verification.',
		'auth.turnstile.failed': 'Verification failed. Please try again.',

		// Two-factor authentication (/login/two-factor)
		'auth.twoFactor.title': 'Two-Factor Authentication',
		'auth.twoFactor.totpDescription':
			'Enter the 6-digit code shown in your authenticator app (such as Google Authenticator).',
		'auth.twoFactor.backupDescription': 'Enter one of your saved backup codes.',
		'auth.twoFactor.codeLabel': 'Verification Code',
		'auth.twoFactor.backupCodeLabel': 'Backup Code',
		'auth.twoFactor.backupPlaceholder': 'Enter a backup code',
		'auth.twoFactor.submit': 'Verify and Log In',
		'auth.twoFactor.useBackup': 'Use a Backup Code',
		'auth.twoFactor.useTotp': 'Use an Authenticator App',
		'auth.twoFactor.backToLogin': 'Back to Log In',
		'auth.twoFactor.failed': 'Verification failed.',

		// Reset password (/reset-password)
		'auth.reset.title': 'Reset Password - Sazanami',
		'auth.reset.heading': 'Reset Password',
		'auth.reset.passwordMismatch': 'The passwords do not match.',
		'auth.reset.invalidToken': 'This token is invalid.',
		'auth.reset.failed': 'Failed to reset the password.',
		'auth.reset.success':
			'Your password has been reset. You will be redirected to the login page in 5 seconds.',
		'auth.reset.invalidAccess': 'Invalid access. No token was found.',
		'auth.reset.newPassword': 'New Password',
		'auth.reset.confirmPassword': 'Confirm New Password',
		'auth.reset.submit': 'Update Password',

		// About Sazanami (/about)
		'auth.about.title': 'About Sazanami - Sazanami',
		'auth.about.description':
			'Sazanami is a note-taking app built around the concept of a Scrapbox you can write in Markdown.',
		'auth.about.heading': 'About Sazanami',
		'auth.about.tagline': 'Capture every ripple of thought.',
		'auth.about.whatIsHeading': 'What Is Sazanami?',
		'auth.about.whatIsBefore':
			'Sazanami is a note-taking app built around the concept of a "Scrapbox you can write in Markdown." Quickly jot down ideas on your timeline and connect notes with',
		'auth.about.whatIsLink': '[[wiki links]]',
		'auth.about.whatIsAfter': 'to pull them up anytime from Box or search.',
		'auth.about.markdownNote':
			'Notes are stored as plain Markdown, so what you write is never locked into a particular service.',
		'auth.about.gitlabDescription':
			'Development happens on GitLab. Browse the source code or send bug reports and feature requests there.',
		'auth.about.gitlabProjectLabel': 'GitLab Project',
		'auth.about.gitlabProjectNote': 'Browse the source code and development history',
		'auth.about.gitlabIssuesLabel': 'Work Items (Issue List)',
		'auth.about.gitlabIssuesNote': 'Check the status of bug reports and feature requests',
		'auth.about.gitlabNewIssueLabel': 'Create a New Issue',
		'auth.about.gitlabNewIssueNote': 'Send a bug report or feature request',
		'auth.about.termsHeading': 'Terms of Service & Privacy',
		'auth.about.termsBody':
			'The Terms of Service and Privacy Policy for Sazanami. Please review them before using the Service.',
		'auth.about.termsLinkNote': 'Review the terms for using the Service',
		'auth.about.privacyLinkNote': 'See how we handle your information',

		// Consent notice on sign-up (landing / /login)
		'auth.consent.notice': 'By signing up, you agree to the Terms of Service and Privacy Policy.',

		// Shared by Terms and Privacy (/terms, /privacy)
		'auth.legal.backToAbout': 'About Sazanami',
		// TODO(before publishing): replace with the real operator name and contact email
		'auth.legal.operatorLine': 'Operator: [Operator name] (to be filled in before publication)',
		'auth.legal.contactLine':
			'Contact: [Contact email address] (to be filled in before publication)',

		// Terms of Service (/terms)
		'auth.terms.title': 'Terms of Service - Sazanami',
		'auth.terms.description':
			'The Terms of Service for Sazanami, setting out the conditions for using the Service.',
		'auth.terms.heading': 'Terms of Service',
		// TODO(before publishing): replace with the actual effective date and last-updated date
		'auth.terms.effectiveDate': 'Effective date: [YYYY-MM-DD] (to be filled in before publication)',
		'auth.terms.lastUpdated': 'Last updated: [YYYY-MM-DD] (to be filled in before publication)',
		'auth.terms.intro':
			'These Terms of Service (these "Terms") set out the conditions for using "Sazanami" (the "Service"), a memo and note-taking service provided by [Operator name] (to be filled in before publication) (the "Operator"). By using the Service, you agree to these Terms.',
		'auth.terms.scopeHeading': 'Article 1 (Scope)',
		'auth.terms.scopeBody':
			'These Terms apply between the Operator and each user with respect to the use of the Service, including its memo and public note features and any related features.',
		'auth.terms.accountHeading': 'Article 2 (Accounts)',
		'auth.terms.accountBody1':
			'You must register your account using accurate and current information. You are responsible for managing your credentials and passkeys and must not allow any third party to use them. Actions taken through your account are deemed to be your own.',
		'auth.terms.accountBody2':
			'You may delete your account at any time through the settings screen or by contacting the Operator. Handling of information after account deletion is governed by the Privacy Policy.',
		'auth.terms.contentHeading': 'Article 3 (Rights in User Content)',
		'auth.terms.contentBody1':
			'You retain all copyrights and other rights in the memos, notes, and other content you post to the Service ("User Content").',
		'auth.terms.contentBody2':
			'You grant the Operator permission to use User Content only to the extent necessary to provide the Service (storage, display, search, backup, embedding generation, and similar functions).',
		'auth.terms.contentBody3':
			'You are solely responsible for the visibility settings (private or public) of your User Content. User Content you make public may be viewed by third parties, and you represent and warrant that your User Content does not infringe any third-party rights.',
		'auth.terms.prohibitedHeading': 'Article 4 (Prohibited Conduct)',
		'auth.terms.prohibitedIntro':
			'When using the Service, you must not engage in any of the following:',
		'auth.terms.prohibitedItem1': 'Violating laws, regulations, or public order and morals',
		'auth.terms.prohibitedItem2':
			"Spamming, harassment, or otherwise obstructing others' use of the Service",
		'auth.terms.prohibitedItem3':
			'Infringing the copyrights, privacy, or other rights of third parties or the Operator',
		'auth.terms.prohibitedItem4':
			'Unauthorized access to the Service, placing excessive load on it, or otherwise interfering with its operation',
		'auth.terms.prohibitedItem5': 'Transmitting or distributing malware or other harmful programs',
		'auth.terms.prohibitedItem6':
			'Any other conduct that the Operator reasonably deems inappropriate',
		'auth.terms.changesHeading': 'Article 5 (Changes to and Suspension of the Service)',
		'auth.terms.changesBody1':
			'The Operator may change the content of the Service or discontinue its provision after giving prior notice to users. However, in cases of emergency, maintenance, or other unavoidable circumstances, the Operator may suspend all or part of the Service without prior notice.',
		'auth.terms.changesBody2':
			'The Operator is not liable for damages arising from any change, suspension, or termination of the Service, except in cases of willful misconduct or gross negligence.',
		'auth.terms.disclaimerHeading': 'Article 6 (Disclaimer)',
		'auth.terms.disclaimerBody1':
			'The Service is provided "as is." The Operator makes no warranties, express or implied, as to the completeness, accuracy, usefulness, fitness for a particular purpose, non-infringement of third-party rights, continuous availability, or preservation of data.',
		'auth.terms.disclaimerBody2':
			'You are responsible for backing up your own User Content. The Operator is not liable for damages arising from your use of the Service, except in cases of willful misconduct or gross negligence.',
		'auth.terms.modificationHeading': 'Article 7 (Changes to These Terms)',
		'auth.terms.modificationBody':
			'The Operator may modify these Terms when it deems necessary. The modified Terms take effect when announced on the Service or by other appropriate means. If you continue to use the Service after the modification, you are deemed to have agreed to the modified Terms.',
		'auth.terms.governingHeading': 'Article 8 (Governing Law and Jurisdiction)',
		'auth.terms.governingBody':
			"These Terms are governed by and construed in accordance with the laws of Japan. Any dispute arising between the Operator and a user in connection with the Service shall be subject to the exclusive jurisdiction of the court having jurisdiction over the Operator's location as the court of first instance.",
		'auth.terms.contactHeading': 'Article 9 (Contact)',
		'auth.terms.contactBody': 'For inquiries regarding these Terms, please contact us at:',

		// Privacy Policy (/privacy)
		'auth.privacy.title': 'Privacy Policy - Sazanami',
		'auth.privacy.description':
			'The Privacy Policy for Sazanami, describing the information we collect and how we use it.',
		'auth.privacy.heading': 'Privacy Policy',
		// TODO(before publishing): replace with the actual effective date and last-updated date
		'auth.privacy.effectiveDate':
			'Effective date: [YYYY-MM-DD] (to be filled in before publication)',
		'auth.privacy.lastUpdated': 'Last updated: [YYYY-MM-DD] (to be filled in before publication)',
		'auth.privacy.intro':
			'This Privacy Policy describes how [Operator name] (to be filled in before publication) (the "Operator") collects, uses, and manages user information in connection with "Sazanami" (the "Service"), a memo and note-taking service.',
		'auth.privacy.collectHeading': '1. Information We Collect',
		'auth.privacy.collectIntro':
			'In providing the Service, the Operator collects the following information:',
		'auth.privacy.collectItem1':
			'Information you provide when registering or configuring your account, such as your email address, user ID, display name, and profile image',
		'auth.privacy.collectItem2':
			'Profile information (name, email address, profile image, etc.) provided by OAuth providers such as Google or Discord when you log in through them',
		'auth.privacy.collectItem3':
			'The content of memos and notes you post to the Service, together with visibility settings, tags, links, and similar information',
		'auth.privacy.collectItem4':
			'Access logs such as IP address, User-Agent, access time, request details, and error logs',
		'auth.privacy.collectItem5':
			'Information stored in cookies and browser local storage (locale settings, theme settings, session, etc.)',
		'auth.privacy.purposeHeading': '2. How We Use Information',
		'auth.privacy.purposeIntro':
			'The Operator uses the collected information for the following purposes:',
		'auth.privacy.purposeItem1': 'To provide the Service, authenticate users, and manage accounts',
		'auth.privacy.purposeItem2':
			'To provide Service features such as storing, displaying, and searching User Content and generating embeddings (vectors)',
		'auth.privacy.purposeItem3':
			'To maintain and improve the Service, investigate bugs, and prevent misuse',
		'auth.privacy.purposeItem4': 'To send notifications to users and respond to inquiries',
		'auth.privacy.purposeItem5':
			'To comply with laws and regulations and respond to violations of the Terms',
		'auth.privacy.providersHeading': '3. Service Providers and External Services',
		'auth.privacy.providersIntro':
			'To achieve the purposes described above, the Operator uses the following external services. User information may be transmitted to and stored by these services to the extent necessary.',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — runtime environment for the Service and storage of data and files',
		'auth.privacy.providerItem2': 'Turso — database storage',
		'auth.privacy.providerItem3':
			'Plunk — sending emails such as confirmation and password reset emails',
		'auth.privacy.providerItem4':
			'OpenRouter — generating embeddings (vectors) for note search and linking',
		'auth.privacy.providerItem5':
			'OAuth providers such as Google and Discord — authentication when you choose to log in using them',
		'auth.privacy.providerItem6':
			'Google Analytics (Google LLC) — statistical analysis of access trends (using cookies)',
		'auth.privacy.thirdPartyHeading': '4. Disclosure to Third Parties',
		'auth.privacy.thirdPartyBody':
			"The Operator will not provide user information to third parties except when required by law, when necessary to protect a person's life, body, or property and it is difficult to obtain the user's consent, or when providing it to the service providers listed in the preceding section to the extent necessary.",
		'auth.privacy.securityHeading': '5. Security',
		'auth.privacy.securityBody':
			'The Operator takes necessary and appropriate measures to prevent the leakage, loss, or damage of collected information and to otherwise manage it securely.',
		'auth.privacy.retentionHeading': '6. Retention and Deletion',
		'auth.privacy.retentionBody1':
			'The Operator retains user information for the period necessary to fulfill the purposes of use. You may delete your account through the settings screen or by contacting the Operator. When an account is deleted, the Operator will delete the information associated with that account within a reasonable period, except for information that must be retained by law.',
		'auth.privacy.retentionBody2':
			'Please note that publicly visible User Content may be viewed by third parties until it is deleted or made private.',
		'auth.privacy.requestsHeading': '7. Requests for Disclosure, Correction, and Deletion',
		'auth.privacy.requestsBody':
			'You may request the disclosure, correction, addition, deletion, suspension of use, or suspension of third-party provision of your personal information held by the Operator. Please contact us at the address below. The Operator will verify your identity and respond within a reasonable period in accordance with applicable laws.',
		'auth.privacy.cookiesHeading': '8. Cookies and Local Storage',
		'auth.privacy.cookiesBody':
			'The Service uses cookies and browser local storage to remember locale and theme settings, maintain login sessions, and improve usability. The Service also uses Google Analytics to analyze access trends, and Google collects usage data using identifiers such as cookies. You can disable these through your browser settings, but some features of the Service may become unavailable if you do.',
		'auth.privacy.changesHeading': '9. Changes to This Policy',
		'auth.privacy.changesBody':
			'The Operator may update this Privacy Policy as necessary. The updated policy applies from the time it is announced on the Service or by other appropriate means.',
		'auth.privacy.contactHeading': '10. Contact',
		'auth.privacy.contactBody':
			'For inquiries regarding this Privacy Policy or the handling of personal information, please contact us at:',

		// Login form (LoginForm)
		'auth.loginForm.loginFailed': 'Failed to log in.',
		'auth.loginForm.registerFailed': 'Failed to sign up.',
		'auth.loginForm.registeredLoginPrompt':
			'Registration complete. Log in with the ID and password you created.',
		'auth.loginForm.confirmEmailSent':
			'A confirmation email has been sent. Click the link in the email to complete registration.',
		'auth.loginForm.emailNotVerified':
			'Your email address has not been verified yet. Please open the link in the confirmation email.',
		'auth.loginForm.resendVerification': 'Resend Confirmation Email',
		'auth.loginForm.verificationResent':
			'Confirmation email resent. Click the link in the email to complete registration.',
		'auth.loginForm.resendFailed': 'Failed to resend the confirmation email.',
		'auth.loginForm.displayNameLabel': 'Display Name (defaults to your ID)',
		'auth.loginForm.displayNamePlaceholder': 'e.g. Taro',
		'auth.loginForm.emailOrIdLabel': 'User ID or Email Address',
		'auth.loginForm.emailOrIdPlaceholder': 'User ID or email@example.com',
		'auth.loginForm.passwordLabel': 'Password',
		'auth.loginForm.submitRegister': 'Sign Up',

		// Invite-only beta (invite code)
		'auth.invite.hint':
			'Sazanami is currently in invite-only beta. An invite code is required to sign up.',
		'auth.invite.codeLabel': 'Invite Code',
		'auth.invite.codePlaceholder': 'e.g. SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': 'Please enter an invite code.',
		'auth.invite.invalid': 'This invite code is invalid or has reached its usage limit.',
		'auth.invite.redeemFailed': 'Failed to verify the invite code. Please try again later.',

		// Magic link (MagicLinkModal)
		'auth.magicLink.nameRequired': 'Please enter a username.',
		'auth.magicLink.nameLabel': 'Name',
		'auth.magicLink.emailLabel': 'Email',
		'auth.magicLink.sent': 'Email sent. Use the link in the email to log in.',
		'auth.magicLink.submitLogin': 'Send Email and Log In',
		'auth.magicLink.submitRegister': 'Send Email and Sign Up',

		// Forgot password (ForgotPasswordModal)
		'auth.forgot.title': 'Forgot Password',
		'auth.forgot.emailLabel': 'Email',
		'auth.forgot.failed': 'Failed to send the password reset email.',
		'auth.forgot.sent': 'A password reset email has been sent.',
		'auth.forgot.submit': 'Send Reset Email',

		// Public note (/p/[id])
		'auth.publicNote.notFound': 'Note not found',
		'auth.publicNote.updated': 'Updated:',
		'auth.publicNote.linkedNotes': 'Links from This Note',
		'auth.publicNote.sameAuthor': 'More from This Author',
		'auth.publicNote.otherAuthors': 'Related Notes from Others',
		'auth.publicNote.authorHeading': 'About the Author',

		// Public profile (/[username])
		'auth.profile.userNotFound': 'User not found',
		'auth.profile.editProfile': 'Edit Profile',
		'auth.profile.noBio': 'No bio yet.',
		'auth.profile.yourNotes': 'Your Notes',
		'auth.profile.publicNotes': 'Public Notes',
		'auth.profile.noteCount': '{count} notes',
		'auth.profile.noPublicNotesOwner': 'You have no public notes yet',
		'auth.profile.noPublicNotesVisitor': 'No public notes',
		'auth.profile.noPublicNotesOwnerHint':
			'Move a note to Box and mark it as public, and it will appear here.',
		'auth.profile.noPublicNotesVisitorHint': 'This user has not published any notes yet.',
		'auth.profile.openBox': 'Open Box',

		// Profile edit (/[username]/edit)
		'auth.profileEdit.title': 'Edit Profile - Sazanami',
		'auth.profileEdit.heading': 'Edit Profile',
		'auth.profileEdit.cancel': 'Cancel',
		'auth.profileEdit.imageLabel': 'Profile Image',
		'auth.profileEdit.imageAlt': 'Profile Preview',
		'auth.profileEdit.displayNameLabel': 'Display Name',
		'auth.profileEdit.displayNamePlaceholder': 'Enter a display name',
		'auth.profileEdit.usernameLabel': 'Username (@)',
		'auth.profileEdit.usernameHint': 'Used in your profile URL',
		'auth.profileEdit.usernamePatternTitle':
			'Only letters, numbers, underscores, and hyphens are allowed',
		'auth.profileEdit.usernameNote':
			'* If left blank, your profile will use the system ID in the URL',
		'auth.profileEdit.bioLabel': 'Bio',
		'auth.profileEdit.bioPlaceholder': 'Tell us a little about yourself...',
		'auth.profileEdit.saving': 'Saving...',
		'auth.profileEdit.save': 'Save',

		// Reader shell (ReaderShell)
		'auth.readerShell.appAria': 'Back to App',
		'auth.readerShell.appLabel': 'App',
		'auth.readerShell.authorFallback': 'Author',
		'auth.readerShell.authorProfileAria': "View {name}'s profile",
		'auth.readerShell.footer': 'Sazanami — Capture every ripple of thought',
		'auth.profileEdit.errorNameRequired': 'Name is required',
		'auth.profileEdit.errorUsernameInvalid':
			'Username may only contain letters, numbers, underscores, and hyphens',
		'auth.profileEdit.errorUsernameTaken': 'This username is already taken',
		'auth.profileEdit.errorUpdateFailed': 'Failed to update profile'
	}
};
