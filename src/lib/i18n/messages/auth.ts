// 名前空間: auth
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en / ko / zh-TW / zh-CN / es は各言語の UI 文言。キーは "auth." で始める。
import type { Locale, MessageDict } from '../index';

export const auth: Record<Locale, MessageDict> = {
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
		'auth.landing.title': 'Sazanami | リンクでつながる、シンプルなNotionライクメモアプリ',
		'auth.landing.description':
			'リンクでつながる、シンプルなNotionライクのメモアプリ。Wikiリンクとバックリンク、タグ、検索で、書いたメモがつながって育つ。',
		'auth.landing.heroTitleBefore': 'Capture Every ',
		'auth.landing.heroTitleAccent': 'Ripple',
		'auth.landing.heroTitleAfter': ' of Thought',
		'auth.landing.heroSubtitle':
			'リンクでつながる、シンプルなNotionライクのメモアプリ。書いたメモがWikiリンクとバックリンクでつながり、タグと検索でいつでも見つかる。',
		'auth.landing.startFree': '無料で始める',
		'auth.landing.featuresHeading': 'シンプルで、リンクが強い',
		'auth.landing.featureLinksTitle': 'リンクでつながる',
		'auth.landing.featureLinksBody':
			'「[[ノート名]]」と書くだけでWikiリンクが張れる。バックリンクと2ホップリンクから、関連するノートが自動で見つかる。',
		'auth.landing.featureEditorTitle': 'Notionライクに書ける',
		'auth.landing.featureEditorBody':
			'見出し・リスト・チェックリスト・表・コード・引用を、スラッシュコマンドからすぐ挿入。URLを貼るだけでブックマークカードになる。',
		'auth.landing.featureTagsTitle': 'タグで整理',
		'auth.landing.featureTagsBody':
			'ノートにタグを付けて分類し、よく使うタグはピン留め。書き溜めたメモを、自分らしい切り口で整理できる。',
		'auth.landing.featureSearchTitle': '強力な検索',
		'auth.landing.featureSearchBody':
			'キーワード検索に加えて、意味の近さで探せる検索にも対応。溜まったノートから必要な知識をすぐに引き出せる。',
		'auth.landing.faqHeading': 'よくある質問',
		'auth.landing.faqIntro': 'Sazanami についてよく寄せられる質問と回答です。',
		'auth.landing.faqFreeQ': '無料で使えますか？',
		'auth.landing.faqFreeA':
			'はい、無料で始められます。メールアドレスや Google・Discord アカウント、パスキーで登録でき、クレジットカードは不要です。',
		'auth.landing.faqMarkdownQ': 'どんなふうに書けますか？',
		'auth.landing.faqMarkdownA':
			'見出し・箇条書き・チェックリスト・表・コードブロック・画像・数式を、スラッシュコマンドからすぐ挿入できます。[[Wikiリンク]] と ![[埋め込み]] にも対応しています。',
		'auth.landing.faqCompareQ': 'Scrapbox や Obsidian と何が違うの？',
		'auth.landing.faqCompareA':
			'Sazanami は「リンクが強く、シンプルな Notion ライクのメモアプリ」です。[[Wikiリンク]] とバックリンク、1-hop / 2-hop のリンク探索、![[埋め込み]] を備え、ブラウザだけでスマホからも PC からも使えます。Cosense（Scrapbox）・Obsidian・Notion のデータを取り込めるので、既存のノートを移行して続けられます。',
		'auth.landing.faqPublicQ': '書いたノートは公開できますか？',
		'auth.landing.faqPublicA':
			'はい。ノートを公開設定にして Box に置くと、公開ページとプロフィールページに表示され、ログインなしで読めるようになります。公開されるのは「公開」かつ Box のノートだけで、Inbox の下書きや非公開ノートは表示されません。',
		'auth.landing.faqAiQ': 'AI に読ませられますか？',
		'auth.landing.faqAiA':
			'はい。公開 API v1 と MCP サーバーがあり、AI やスクリプトからノートの検索・読み出し・作成・更新ができます。設定画面で API トークン（read / write）を発行し、Hermes や Claude Desktop などの MCP クライアントに登録してください。キーワード検索と意味検索、リンク取得、画像の alt 更新など 11 個のツールを利用できます。API の仕様は /docs で公開しています。',
		'auth.landing.faqExportQ': 'データはエクスポートできますか？',
		'auth.landing.faqExportA':
			'はい。設定の「インポート・エクスポート」から、Sazanami 形式のバックアップ JSON と Obsidian 形式（.md ファイルをまとめた ZIP、画像は _attachments/ に同梱）をダウンロードできます。Sazanami 形式はそのまま再インポートして復元でき、Obsidian 形式も Sazanami に取り込めます。API v1 の export / import も利用できます。',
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
		'auth.login.passkeyLogin': 'パスキーでログイン',
		'auth.login.magicLinkLogin': 'マジックリンクでログイン',
		'auth.login.otpLogin': 'ワンタイムコードでログイン',
		'auth.login.magicLinkRegister': 'マジックリンクで登録',
		'auth.login.googleLogin': 'Googleでログイン',
		'auth.login.googleRegister': 'Googleで登録',
		'auth.login.discordLogin': 'Discordでログイン',
		'auth.login.discordRegister': 'Discordで登録',
		'auth.login.passwordLogin': 'IDとパスワードでログイン',
		'auth.login.passwordRegister': 'IDとパスワードで登録',
		'auth.login.signupRequired': '初回の方は「新規登録」タブから進めてください。',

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
		'auth.reset.showPassword': 'パスワードを表示',
		'auth.reset.back': '戻る',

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
		'auth.otp.title': 'ワンタイムコードでログイン',
		'auth.otp.description': '登録済みのメールアドレスに6桁のコードを送ります。',
		'auth.otp.emailLabel': 'Email',
		'auth.otp.emailRequired': 'メールアドレスを入力してください。',
		'auth.otp.sendCode': 'コードを送信',
		'auth.otp.sent': 'コードを送信しました。届いた6桁のコードを入力してください。',
		'auth.otp.codeLabel': '6桁のコード',
		'auth.otp.codeRequired': '6桁のコードを入力してください。',
		'auth.otp.submit': 'ログイン',
		'auth.otp.resend': 'コードを再送',
		'auth.otp.back': 'メールアドレスを変更',
		'auth.otp.invalid': 'コードが正しくないか、有効期限が切れています。',
		'auth.otp.sendFailed': 'コードを送信できませんでした。',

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
		'auth.publicNote.backlinks': '被リンク',
		'auth.publicNote.twoHop': '2ホップリンク',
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
		'auth.landing.title': 'Sazanami | Simple, Link-First Note-Taking',
		'auth.landing.description':
			'A simple, Notion-like note app built around links. Wiki links, backlinks, tags, and search connect and grow everything you write.',
		'auth.landing.heroTitleBefore': 'Capture Every ',
		'auth.landing.heroTitleAccent': 'Ripple',
		'auth.landing.heroTitleAfter': ' of Thought',
		'auth.landing.heroSubtitle':
			'A simple, Notion-like note app built around links. Wiki links and backlinks tie your notes together, and tags and search keep them within reach.',
		'auth.landing.startFree': 'Get Started Free',
		'auth.landing.featuresHeading': 'Simple, and strong on links',
		'auth.landing.featureLinksTitle': 'Connected by Links',
		'auth.landing.featureLinksBody':
			'Type [[Note Title]] to create a wiki link. Backlinks and two-hop links surface related notes automatically.',
		'auth.landing.featureEditorTitle': 'Write Like Notion',
		'auth.landing.featureEditorBody':
			'Insert headings, lists, checklists, tables, code, and quotes from the slash menu. Paste a URL and it becomes a bookmark card.',
		'auth.landing.featureTagsTitle': 'Organize with Tags',
		'auth.landing.featureTagsBody':
			'Tag your notes and pin the tags you use most. Keep everything you write organized the way you think.',
		'auth.landing.featureSearchTitle': 'Powerful Search',
		'auth.landing.featureSearchBody':
			'Beyond keyword search, you can also search by meaning. Pull the knowledge you need out of all your notes in an instant.',
		'auth.landing.faqHeading': 'Frequently Asked Questions',
		'auth.landing.faqIntro': 'Answers to common questions about Sazanami.',
		'auth.landing.faqFreeQ': 'Is Sazanami free to use?',
		'auth.landing.faqFreeA':
			'Yes. You can get started for free with an email address, a Google or Discord account, or a passkey, and no credit card is required.',
		'auth.landing.faqMarkdownQ': 'How do I write notes?',
		'auth.landing.faqMarkdownA':
			'Headings, lists, checklists, tables, code blocks, images, and math can be inserted straight from the slash command. [[wiki links]] and ![[embeds]] are supported too.',
		'auth.landing.faqCompareQ': 'How is it different from Scrapbox or Obsidian?',
		'auth.landing.faqCompareA':
			'Sazanami is a simple, Notion-like note-taking app with strong linking. It has [[wiki links]], backlinks, 1-hop / 2-hop link exploration, and ![[embeds]], and works in the browser on both phones and PCs. You can import data from Cosense (Scrapbox), Obsidian, and Notion, so you can bring your existing notes along.',
		'auth.landing.faqPublicQ': 'Can I publish the notes I write?',
		'auth.landing.faqPublicA':
			'Yes. When you mark a note as public and move it to Box, it appears on its own public page and on your profile, readable without logging in. Only notes that are both public and in Box are shown; Inbox drafts and private notes stay hidden.',
		'auth.landing.faqAiQ': 'Can I let AI read and write my notes?',
		'auth.landing.faqAiA':
			'Yes. A public API v1 and an MCP server let AI and scripts search, read, create, and update notes. Issue an API token (read / write) in Settings and add it to an MCP client such as Hermes or Claude Desktop. It provides 11 tools, including keyword and semantic search, link lookup, and image alt updates. The API reference is published at /docs.',
		'auth.landing.faqExportQ': 'Can I export my data?',
		'auth.landing.faqExportA':
			'Yes. From Import & Export in Settings, you can download a Sazanami backup JSON or Obsidian format (a ZIP of .md files with images bundled in _attachments/). The Sazanami JSON can be re-imported to restore your data, and Obsidian-format files can also be imported into Sazanami. The API v1 export / import endpoints are available too.',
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
		'auth.login.passkeyLogin': 'Log In with a Passkey',
		'auth.login.magicLinkLogin': 'Log In with Magic Link',
		'auth.login.otpLogin': 'Log In with One-Time Code',
		'auth.login.magicLinkRegister': 'Sign Up with Magic Link',
		'auth.login.googleLogin': 'Log In with Google',
		'auth.login.googleRegister': 'Sign Up with Google',
		'auth.login.discordLogin': 'Log In with Discord',
		'auth.login.discordRegister': 'Sign Up with Discord',
		'auth.login.passwordLogin': 'Log In with ID and Password',
		'auth.login.passwordRegister': 'Sign Up with ID and Password',
		'auth.login.signupRequired': 'First-time users: please continue from the Sign up tab.',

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
		'auth.reset.showPassword': 'Show password',
		'auth.reset.back': 'Back',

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
		'auth.otp.title': 'Log In with One-Time Code',
		'auth.otp.description': 'We will send a 6-digit code to your registered email address.',
		'auth.otp.emailLabel': 'Email',
		'auth.otp.emailRequired': 'Please enter your email address.',
		'auth.otp.sendCode': 'Send Code',
		'auth.otp.sent': 'Code sent. Enter the 6-digit code from the email.',
		'auth.otp.codeLabel': '6-digit code',
		'auth.otp.codeRequired': 'Please enter the 6-digit code.',
		'auth.otp.submit': 'Log In',
		'auth.otp.resend': 'Resend Code',
		'auth.otp.back': 'Change Email',
		'auth.otp.invalid': 'The code is incorrect or has expired.',
		'auth.otp.sendFailed': 'Could not send the code.',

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
		'auth.publicNote.backlinks': 'Backlinks',
		'auth.publicNote.twoHop': '2-Hop Links',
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
	},
	ko: {
		'auth.common.login': '로그인',
		'auth.common.register': '회원가입',
		'auth.common.untitled': '제목 없는 노트',
		'auth.common.emptyBody': '본문이 없습니다.',
		'auth.common.unexpectedError': '예기치 않은 오류가 발생했습니다.',
		'auth.common.emailRequired': '이메일 주소를 입력해 주세요.',
		'auth.common.homeAria': 'Sazanami 홈으로',
		'auth.landing.title': 'Sazanami | 링크로 이어지는 심플한 노션 스타일 메모 앱',
		'auth.landing.description':
			'링크로 이어지는 심플한 노션 스타일 메모 앱. 위키 링크와 백링크, 태그, 검색으로 쓴 메모가 이어지고 자라납니다.',
		'auth.landing.heroTitleBefore': '생각의 ',
		'auth.landing.heroTitleAccent': '잔물결',
		'auth.landing.heroTitleAfter': '을 모두 기록하세요',
		'auth.landing.heroSubtitle':
			'링크로 이어지는 심플한 노션 스타일 메모 앱. 위키 링크와 백링크가 메모를 연결하고, 태그와 검색으로 언제든 찾을 수 있습니다.',
		'auth.landing.startFree': '무료로 시작하기',
		'auth.landing.featuresHeading': '심플하고, 링크가 강한',
		'auth.landing.featureLinksTitle': '링크로 연결',
		'auth.landing.featureLinksBody':
			'[[노트 이름]]이라고 쓰면 위키 링크가 만들어집니다. 백링크와 2단계 링크로 관련 노트를 자동으로 찾아 줍니다.',
		'auth.landing.featureEditorTitle': '노션처럼 작성',
		'auth.landing.featureEditorBody':
			'제목, 목록, 체크리스트, 표, 코드, 인용을 슬래시 명령으로 바로 삽입. URL을 붙여 넣으면 북마크 카드가 됩니다.',
		'auth.landing.featureTagsTitle': '태그로 정리',
		'auth.landing.featureTagsBody':
			'노트에 태그를 달고 자주 쓰는 태그는 고정하세요. 쌓아 둔 메모를 내 방식대로 정리할 수 있습니다.',
		'auth.landing.featureSearchTitle': '강력한 검색',
		'auth.landing.featureSearchBody':
			'키워드 검색에 더해 의미로 찾는 검색도 지원합니다. 쌓여 있는 노트에서 필요한 지식을 바로 꺼낼 수 있습니다.',
		'auth.landing.faqHeading': '자주 묻는 질문',
		'auth.landing.faqIntro': 'Sazanami에 대해 자주 묻는 질문과 답변입니다.',
		'auth.landing.faqFreeQ': '무료로 사용할 수 있나요?',
		'auth.landing.faqFreeA':
			'네. 이메일 주소나 Google·Discord 계정, 패스키로 무료로 시작할 수 있으며 신용카드는 필요 없습니다.',
		'auth.landing.faqMarkdownQ': '어떻게 쓰나요?',
		'auth.landing.faqMarkdownA':
			'제목, 목록, 체크리스트, 표, 코드 블록, 이미지, 수식을 슬래시 명령으로 바로 넣을 수 있습니다. [[위키 링크]]와 ![[노트 임베드]]도 지원합니다.',
		'auth.landing.faqCompareQ': 'Scrapbox나 Obsidian과 무엇이 다른가요?',
		'auth.landing.faqCompareA':
			'Sazanami는 "링크가 강한, 심플한 Notion 라이크 노트 앱"입니다. [[위키 링크]]와 백링크, 1-hop / 2-hop 링크 탐색, ![[임베드]]를 갖추고 있으며 브라우저만으로 스마트폰과 PC에서 사용할 수 있습니다. Cosense(Scrapbox)·Obsidian·Notion 데이터를 가져올 수 있어 기존 노트를 이어서 쓸 수 있습니다.',
		'auth.landing.faqPublicQ': '작성한 노트를 공개할 수 있나요?',
		'auth.landing.faqPublicA':
			'네. 노트를 공개로 설정하고 Box에 두면 공개 페이지와 프로필 페이지에 표시되어 로그인 없이 읽을 수 있습니다. 공개되는 것은 공개 설정이면서 Box에 있는 노트뿐이며, Inbox 초안과 비공개 노트는 표시되지 않습니다.',
		'auth.landing.faqAiQ': 'AI가 노트를 읽고 쓰게 할 수 있나요?',
		'auth.landing.faqAiA':
			'네. 공개 API v1과 MCP 서버가 있어 AI나 스크립트에서 노트를 검색·읽기·작성·수정할 수 있습니다. 설정 화면에서 API 토큰(read / write)을 발급해 Hermes나 Claude Desktop 같은 MCP 클라이언트에 등록하세요. 키워드 검색과 의미 검색, 링크 조회, 이미지 alt 업데이트 등 11개 도구를 쓸 수 있습니다. API 명세는 /docs에 공개되어 있습니다.',
		'auth.landing.faqExportQ': '데이터를 내보낼 수 있나요?',
		'auth.landing.faqExportA':
			'네. 설정의 "가져오기 및 내보내기"에서 Sazanami 형식의 백업 JSON과 Obsidian 형식(.md 파일을 묶은 ZIP, 이미지는 _attachments/에 동봉)을 내려받을 수 있습니다. Sazanami 형식은 그대로 다시 가져와 복원할 수 있고, Obsidian 형식도 Sazanami로 가져올 수 있습니다. API v1의 export / import도 사용할 수 있습니다.',
		'auth.landing.ctaHeading': '자, 노트를 쓰기 시작해 보세요',
		'auth.landing.ctaButton': '지금 가입하기',
		'auth.landing.aboutLink': 'Sazanami 소개',
		'auth.landing.copyright': '© 2024 Sazanami. 모든 권리 보유.',
		'auth.login.title': '로그인 - Sazanami',
		'auth.login.description': 'Sazanami에 로그인하거나 새 계정을 만드세요.',
		'auth.login.invalidLink': '유효하지 않은 링크입니다.',
		'auth.login.signInFailed': '로그인할 수 없습니다.',
		'auth.login.passkeyFailed': '패스키 로그인에 실패했습니다.',
		'auth.login.passkeyLogin': '패스키로 로그인',
		'auth.login.magicLinkLogin': '매직 링크로 로그인',
		'auth.login.otpLogin': '일회용 코드로 로그인',
		'auth.login.magicLinkRegister': '매직 링크로 가입',
		'auth.login.googleLogin': 'Google로 로그인',
		'auth.login.googleRegister': 'Google로 가입',
		'auth.login.discordLogin': 'Discord로 로그인',
		'auth.login.discordRegister': 'Discord로 가입',
		'auth.login.passwordLogin': 'ID와 비밀번호로 로그인',
		'auth.login.passwordRegister': 'ID와 비밀번호로 가입',
		'auth.login.signupRequired': "처음 이용하시는 분은 '회원가입' 탭에서 진행해 주세요.",
		'auth.turnstile.required': '인증을 완료해 주세요.',
		'auth.turnstile.failed': '인증에 실패했습니다. 다시 시도해 주세요.',
		'auth.twoFactor.title': '2단계 인증',
		'auth.twoFactor.totpDescription':
			'인증 앱(Google Authenticator 등)에 표시된 6자리 코드를 입력해 주세요.',
		'auth.twoFactor.backupDescription': '저장해 둔 백업 코드를 입력해 주세요.',
		'auth.twoFactor.codeLabel': '인증 코드',
		'auth.twoFactor.backupCodeLabel': '백업 코드',
		'auth.twoFactor.backupPlaceholder': '백업 코드 입력',
		'auth.twoFactor.submit': '인증하고 로그인',
		'auth.twoFactor.useBackup': '백업 코드 사용',
		'auth.twoFactor.useTotp': '인증 앱 사용',
		'auth.twoFactor.backToLogin': '로그인으로 돌아가기',
		'auth.twoFactor.failed': '인증에 실패했습니다.',
		'auth.reset.title': '비밀번호 재설정 - Sazanami',
		'auth.reset.heading': '비밀번호 재설정',
		'auth.reset.passwordMismatch': '비밀번호가 일치하지 않습니다.',
		'auth.reset.invalidToken': '유효하지 않은 토큰입니다.',
		'auth.reset.failed': '비밀번호 재설정에 실패했습니다.',
		'auth.reset.success': '비밀번호가 재설정되었습니다. 5초 후 로그인 페이지로 이동합니다.',
		'auth.reset.invalidAccess': '잘못된 접근입니다. 토큰을 찾을 수 없습니다.',
		'auth.reset.newPassword': '새 비밀번호',
		'auth.reset.confirmPassword': '새 비밀번호 확인',
		'auth.reset.submit': '비밀번호 변경',
		'auth.reset.showPassword': '비밀번호 표시',
		'auth.reset.back': '돌아가기',
		'auth.about.title': 'Sazanami 소개 - Sazanami',
		'auth.about.description':
			"Sazanami는 'Markdown으로 쓸 수 있는 Scrapbox'를 기본 콘셉트로 한 노트 앱입니다.",
		'auth.about.heading': 'Sazanami 소개',
		'auth.about.tagline': '생각의 잔물결을 모두 기록하세요.',
		'auth.about.whatIsHeading': 'Sazanami란?',
		'auth.about.whatIsBefore':
			"Sazanami는 'Markdown으로 쓸 수 있는 Scrapbox'를 기본 콘셉트로 한 노트 앱입니다. 떠오른 생각을 타임라인에 빠르게 적고, 노트끼리",
		'auth.about.whatIsLink': '[[위키 링크]]',
		'auth.about.whatIsAfter': '로 연결하고, Box나 검색에서 언제든 꺼내볼 수 있습니다.',
		'auth.about.markdownNote':
			'메모는 Markdown 그대로 저장되므로, 작성한 내용이 특정 서비스에 묶이지 않습니다.',
		'auth.about.gitlabDescription':
			'개발은 GitLab에서 진행하고 있습니다. 소스 코드 열람이나 버그 신고, 기능 요청은 이곳에서 해주세요.',
		'auth.about.gitlabProjectLabel': 'GitLab 프로젝트',
		'auth.about.gitlabProjectNote': '소스 코드와 개발 기록 보기',
		'auth.about.gitlabIssuesLabel': '작업 항목(Issue 목록)',
		'auth.about.gitlabIssuesNote': '버그 신고·요청 현황 확인하기',
		'auth.about.gitlabNewIssueLabel': '새 Issue 만들기',
		'auth.about.gitlabNewIssueNote': '버그 신고나 기능 요청 보내기',
		'auth.about.termsHeading': '이용약관·개인정보',
		'auth.about.termsBody':
			'Sazanami의 이용약관 및 개인정보 처리방침입니다. 서비스를 이용하기 전에 확인해 주세요.',
		'auth.about.termsLinkNote': '서비스 이용 조건 확인',
		'auth.about.privacyLinkNote': '개인정보 처리 방침 확인',
		'auth.consent.notice': '가입하면 이용약관 및 개인정보 처리방침에 동의한 것으로 간주됩니다.',
		'auth.legal.backToAbout': 'Sazanami 소개',
		'auth.legal.operatorLine': '운영자: 〔운영자명〕(※공개 전 기입)',
		'auth.legal.contactLine': '연락처: 〔연락처 이메일 주소〕(※공개 전 기입)',
		'auth.terms.title': '이용약관 - Sazanami',
		'auth.terms.description': 'Sazanami의 이용약관입니다. 서비스 이용 조건을 정하고 있습니다.',
		'auth.terms.heading': '이용약관',
		'auth.terms.effectiveDate': '제정일: 〔YYYY년 MM월 DD일〕(※공개 전 기입)',
		'auth.terms.lastUpdated': '최종 업데이트: 〔YYYY년 MM월 DD일〕(※공개 전 기입)',
		'auth.terms.intro':
			'본 이용약관(이하 "본 약관")은 〔운영자명〕(※공개 전 기입. 이하 "운영자")이 제공하는 메모·노트 서비스 "Sazanami"(이하 "본 서비스")의 이용 조건을 정하는 것입니다. 이용자는 본 약관에 동의한 후 본 서비스를 이용하는 것으로 합니다.',
		'auth.terms.scopeHeading': '제1조(적용)',
		'auth.terms.scopeBody':
			'본 약관은 운영자가 제공하는 본 서비스(메모·공개 노트 기능 및 이에 부수하는 기능을 포함합니다)의 이용과 관련하여 운영자와 이용자 사이에 적용됩니다.',
		'auth.terms.accountHeading': '제2조(계정)',
		'auth.terms.accountBody1':
			'이용자는 정확하고 최신의 정보로 계정을 등록해야 합니다. 계정의 인증 정보 및 패스키 관리는 이용자의 책임하에 이루어져야 하며, 제3자에게 이용하게 해서는 안 됩니다. 이용자의 계정을 통해 이루어진 행위는 이용자 본인의 행위로 간주됩니다.',
		'auth.terms.accountBody2':
			'이용자는 설정 화면 또는 운영자에게 연락하여 언제든지 계정을 삭제할 수 있습니다. 계정 삭제 후 정보의 처리는 개인정보 처리방침에 따릅니다.',
		'auth.terms.contentHeading': '제3조(게시 콘텐츠의 권리)',
		'auth.terms.contentBody1':
			'이용자가 본 서비스에 게시한 메모·노트 및 기타 콘텐츠(이하 "게시 콘텐츠")의 저작권 및 기타 권리는 이용자에게 귀속됩니다.',
		'auth.terms.contentBody2':
			'이용자는 본 서비스 제공(저장, 표시, 검색, 백업, 임베딩 생성 등)에 필요한 범위에 한하여 운영자가 게시 콘텐츠를 이용하는 것을 허락합니다.',
		'auth.terms.contentBody3':
			'게시 콘텐츠의 공개 설정(비공개/공개)은 이용자 본인의 책임하에 이루어져야 합니다. 이용자가 공개로 설정한 게시 콘텐츠는 제3자가 열람할 수 있으며, 이용자는 게시 콘텐츠가 제3자의 권리를 침해하지 않음을 진술 및 보증합니다.',
		'auth.terms.prohibitedHeading': '제4조(금지 행위)',
		'auth.terms.prohibitedIntro':
			'이용자는 본 서비스를 이용함에 있어 다음 행위를 해서는 안 됩니다.',
		'auth.terms.prohibitedItem1': '법령 또는 공서양속에 위반하는 행위',
		'auth.terms.prohibitedItem2': '스팸, 괴롭힘, 그 밖에 다른 이용자의 이용을 방해하는 행위',
		'auth.terms.prohibitedItem3':
			'제3자 또는 운영자의 저작권, 프라이버시, 그 밖의 권리를 침해하는 행위',
		'auth.terms.prohibitedItem4':
			'본 서비스에 대한 부정 접속, 과도한 부하를 가하는 행위, 그 밖에 운영을 방해하는 행위',
		'auth.terms.prohibitedItem5': '멀웨어나 그 밖의 유해한 프로그램을 전송 또는 배포하는 행위',
		'auth.terms.prohibitedItem6': '그 밖에 운영자가 부적절하다고 합리적으로 판단하는 행위',
		'auth.terms.changesHeading': '제5조(서비스의 변경·중단)',
		'auth.terms.changesBody1':
			'운영자는 이용자에게 사전에 통지함으로써 본 서비스의 내용을 변경하거나 제공을 종료할 수 있습니다. 다만, 긴급한 경우, 유지보수, 그 밖에 부득이한 경우에는 사전 통지 없이 본 서비스의 전부 또는 일부를 중단할 수 있습니다.',
		'auth.terms.changesBody2':
			'운영자는 본 서비스의 변경·중단·종료로 인해 이용자에게 발생한 손해에 대해 고의 또는 중대한 과실이 있는 경우를 제외하고 책임을 지지 않습니다.',
		'auth.terms.disclaimerHeading': '제6조(면책)',
		'auth.terms.disclaimerBody1':
			'본 서비스는 현상 유지(as is) 상태로 제공됩니다. 운영자는 본 서비스의 완전성, 정확성, 유용성, 특정 목적에 대한 적합성, 제3자 권리의 비침해성, 지속적인 제공 및 데이터 보존에 대해 명시적이든 묵시적이든 어떠한 보증도 하지 않습니다.',
		'auth.terms.disclaimerBody2':
			'이용자는 게시 콘텐츠의 백업을 자신의 책임으로 수행해야 합니다. 운영자는 본 서비스 이용으로 인해 이용자에게 발생한 손해에 대해 운영자의 고의 또는 중대한 과실이 있는 경우를 제외하고 책임을 지지 않습니다.',
		'auth.terms.modificationHeading': '제7조(본 약관의 변경)',
		'auth.terms.modificationBody':
			'운영자는 필요하다고 판단하는 경우 본 약관을 변경할 수 있습니다. 변경 후의 본 약관은 본 서비스 상에서의 게시 그 밖의 적절한 방법으로 고지한 시점부터 효력을 발생합니다. 변경 후에도 본 서비스를 이용한 경우, 이용자는 변경 후의 본 약관에 동의한 것으로 간주됩니다.',
		'auth.terms.governingHeading': '제8조(준거법·관할)',
		'auth.terms.governingBody':
			'본 약관은 일본법에 준거하며, 일본법에 따라 해석됩니다. 본 서비스와 관련하여 운영자와 이용자 사이에 분쟁이 발생한 경우, 운영자의 소재지를 관할하는 법원을 제1심의 전속적 합의 관할 법원으로 합니다.',
		'auth.terms.contactHeading': '제9조(문의)',
		'auth.terms.contactBody': '본 약관에 관한 문의는 아래로 연락해 주시기 바랍니다.',
		'auth.privacy.title': '개인정보 처리방침 - Sazanami',
		'auth.privacy.description':
			'Sazanami의 개인정보 처리방침입니다. 수집하는 정보와 그 이용 목적에 대해 정하고 있습니다.',
		'auth.privacy.heading': '개인정보 처리방침',
		'auth.privacy.effectiveDate': '제정일: 〔YYYY년 MM월 DD일〕(※공개 전 기입)',
		'auth.privacy.lastUpdated': '최종 업데이트: 〔YYYY년 MM월 DD일〕(※공개 전 기입)',
		'auth.privacy.intro':
			"본 개인정보 처리방침은 〔운영자명〕(※공개 전 기입. 이하 '운영자'라 합니다.)이 제공하는 메모·노트 서비스 'Sazanami'(이하 '본 서비스'라 합니다.)에서 이용자의 정보를 어떻게 수집·이용·관리하는지 정하는 것입니다.",
		'auth.privacy.collectHeading': '1. 수집하는 정보',
		'auth.privacy.collectIntro':
			'운영자는 본 서비스를 제공함에 있어 다음과 같은 정보를 수집합니다.',
		'auth.privacy.collectItem1':
			'이메일 주소, 사용자 ID, 표시 이름, 프로필 이미지 등 계정 등록 시 또는 설정 시 이용자가 제공하는 정보',
		'auth.privacy.collectItem2':
			'Google, Discord 등 OAuth 제공업체를 통해 로그인할 때 해당 제공업체로부터 제공되는 프로필 정보(이름, 이메일 주소, 프로필 이미지 등)',
		'auth.privacy.collectItem3':
			'이용자가 본 서비스에 게시한 메모·노트의 내용, 공개 설정, 태그, 링크 등의 정보',
		'auth.privacy.collectItem4':
			'IP 주소, User-Agent, 접속 일시, 요청 내용, 오류 로그 등의 접속 로그',
		'auth.privacy.collectItem5':
			'Cookie 및 브라우저 로컬 스토리지에 저장되는 정보(로케일 설정, 테마 설정, 세션 등)',
		'auth.privacy.purposeHeading': '2. 이용 목적',
		'auth.privacy.purposeIntro': '운영자는 수집한 정보를 다음 목적으로 이용합니다.',
		'auth.privacy.purposeItem1': '본 서비스의 제공, 인증 및 계정 관리를 위해',
		'auth.privacy.purposeItem2':
			'게시 콘텐츠의 저장, 표시, 검색, 임베딩(벡터) 생성 등 본 서비스의 기능을 제공하기 위해',
		'auth.privacy.purposeItem3': '본 서비스의 유지·개선, 오류 조사 및 부정 이용 방지를 위해',
		'auth.privacy.purposeItem4': '이용자에 대한 알림 및 문의 대응을 위해',
		'auth.privacy.purposeItem5': '법령에 따른 대응 및 약관 위반에 대한 조치를 위해',
		'auth.privacy.providersHeading': '3. 위탁 업체 및 외부 서비스',
		'auth.privacy.providersIntro':
			'운영자는 위 목적을 달성하기 위해 다음과 같은 외부 서비스를 이용하고 있습니다. 이러한 서비스에는 필요한 범위 내에서 이용자의 정보가 전송·저장될 수 있습니다.',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — 본 서비스의 실행 환경 및 데이터·파일 저장',
		'auth.privacy.providerItem2': 'Turso — 데이터베이스 저장',
		'auth.privacy.providerItem3': 'Plunk — 확인 메일, 비밀번호 재설정 메일 등의 발송',
		'auth.privacy.providerItem4': 'OpenRouter — 노트 검색·연관을 위한 임베딩(벡터) 생성',
		'auth.privacy.providerItem5':
			'Google / Discord 등 OAuth 제공업체 — 이를 이용한 로그인을 선택한 경우의 인증',
		'auth.privacy.providerItem6': 'Google Analytics(Google LLC) — 접속 현황 통계 분석(Cookie 사용)',
		'auth.privacy.thirdPartyHeading': '4. 제3자 제공',
		'auth.privacy.thirdPartyBody':
			'운영자는 이용자의 정보를 법령에 근거한 경우, 사람의 생명·신체·재산의 보호를 위해 필요하고 본인의 동의를 얻기 어려운 경우, 또는 전조의 위탁 업체에 필요한 범위 내에서 제공하는 경우를 제외하고는 제3자에게 제공하지 않습니다.',
		'auth.privacy.securityHeading': '5. 보안 관리',
		'auth.privacy.securityBody':
			'운영자는 수집한 정보의 유출, 멸실 또는 훼손을 방지하고 그 밖의 안전한 관리를 위해 필요하고 적절한 조치를 강구합니다.',
		'auth.privacy.retentionHeading': '6. 보관 기간 및 삭제',
		'auth.privacy.retentionBody1':
			'운영자는 이용 목적을 달성하는 데 필요한 기간 동안 이용자의 정보를 보관합니다. 이용자는 설정 화면 또는 운영자에게 연락하여 계정을 삭제할 수 있습니다. 계정이 삭제된 경우, 운영자는 법령상 보관이 필요한 정보를 제외하고 합리적인 기간 내에 해당 계정과 연결된 정보를 삭제합니다.',
		'auth.privacy.retentionBody2':
			'공개 설정된 게시 콘텐츠는 삭제되거나 비공개로 전환될 때까지 제3자가 열람할 수 있음을 유의하시기 바랍니다.',
		'auth.privacy.requestsHeading': '7. 공개·정정·삭제 등의 요청',
		'auth.privacy.requestsBody':
			'이용자는 운영자가 보유한 자신의 개인정보에 대해 공개, 정정, 추가, 삭제, 이용 정지 또는 제3자 제공 정지를 요구할 수 있습니다. 요청은 아래 연락처로 문의해 주시기 바랍니다. 운영자는 본인 확인을 거친 후 법령에 따라 합리적인 기간 내에 대응합니다.',
		'auth.privacy.cookiesHeading': '8. Cookie 및 로컬 스토리지',
		'auth.privacy.cookiesBody':
			'본 서비스는 로케일 설정, 테마 설정, 로그인 세션 유지 및 편의성 향상을 위해 Cookie와 브라우저 로컬 스토리지를 사용합니다. 또한 접속 현황의 통계 분석을 위해 Google Analytics를 사용하고 있으며, Google이 Cookie 등의 식별자를 이용해 이용 현황을 수집합니다. 이용자는 브라우저 설정을 통해 이를 비활성화할 수 있으나, 이 경우 본 서비스의 일부 기능을 이용하지 못할 수 있습니다.',
		'auth.privacy.changesHeading': '9. 본 방침의 개정',
		'auth.privacy.changesBody':
			'운영자는 필요에 따라 본 개인정보 처리방침을 변경할 수 있습니다. 변경된 내용은 본 서비스에 게시하거나 그 밖의 적절한 방법으로 고지한 시점부터 적용됩니다.',
		'auth.privacy.contactHeading': '10. 문의',
		'auth.privacy.contactBody':
			'본 개인정보 처리방침 및 개인정보 취급에 관한 문의는 아래로 연락해 주시기 바랍니다.',
		'auth.loginForm.loginFailed': '로그인에 실패했습니다.',
		'auth.loginForm.registerFailed': '가입에 실패했습니다.',
		'auth.loginForm.registeredLoginPrompt':
			'가입이 완료되었습니다. 생성한 ID와 비밀번호로 로그인해 주세요.',
		'auth.loginForm.confirmEmailSent':
			'확인 메일을 보냈습니다. 메일의 링크를 클릭하여 가입을 완료해 주세요.',
		'auth.loginForm.emailNotVerified':
			'이메일 주소 확인이 완료되지 않았습니다. 확인 메일의 링크를 열어 주세요.',
		'auth.loginForm.resendVerification': '확인 메일 재전송',
		'auth.loginForm.verificationResent':
			'확인 메일을 다시 보냈습니다. 메일의 링크를 클릭하여 가입을 완료해 주세요.',
		'auth.loginForm.resendFailed': '확인 메일 재전송에 실패했습니다.',
		'auth.loginForm.displayNameLabel': '표시 이름 (생략 시 ID와 동일)',
		'auth.loginForm.displayNamePlaceholder': '예: 홍길동',
		'auth.loginForm.emailOrIdLabel': '사용자 ID 또는 이메일 주소',
		'auth.loginForm.emailOrIdPlaceholder': '사용자 ID 또는 email@example.com',
		'auth.loginForm.passwordLabel': '비밀번호',
		'auth.loginForm.submitRegister': '가입하기',
		'auth.invite.hint': '현재 초대 전용 베타로 운영 중이며, 신규 가입에는 초대 코드가 필요합니다.',
		'auth.invite.codeLabel': '초대 코드',
		'auth.invite.codePlaceholder': '예: SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': '초대 코드를 입력해 주세요.',
		'auth.invite.invalid': '초대 코드가 유효하지 않거나 사용 한도에 도달했습니다.',
		'auth.invite.redeemFailed': '초대 코드 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.',
		'auth.magicLink.nameRequired': '사용자 이름을 입력해 주세요.',
		'auth.magicLink.nameLabel': '이름',
		'auth.magicLink.emailLabel': '이메일',
		'auth.magicLink.sent': '이메일을 보냈습니다. 이메일의 링크를 통해 로그인해 주세요.',
		'auth.magicLink.submitLogin': '이메일 받고 로그인',
		'auth.magicLink.submitRegister': '이메일 받고 가입하기',
		'auth.otp.title': '일회용 코드로 로그인',
		'auth.otp.description': '등록된 이메일 주소로 6자리 코드를 보내드립니다.',
		'auth.otp.emailLabel': '이메일',
		'auth.otp.emailRequired': '이메일 주소를 입력해 주세요.',
		'auth.otp.sendCode': '코드 전송',
		'auth.otp.sent': '코드를 보냈습니다. 이메일의 6자리 코드를 입력해 주세요.',
		'auth.otp.codeLabel': '6자리 코드',
		'auth.otp.codeRequired': '6자리 코드를 입력해 주세요.',
		'auth.otp.submit': '로그인',
		'auth.otp.resend': '코드 다시 보내기',
		'auth.otp.back': '이메일 변경',
		'auth.otp.invalid': '코드가 올바르지 않거나 만료되었습니다.',
		'auth.otp.sendFailed': '코드를 보낼 수 없습니다.',
		'auth.forgot.title': '비밀번호를 잊으셨나요?',
		'auth.forgot.emailLabel': '이메일',
		'auth.forgot.failed': '비밀번호 재설정 이메일 전송에 실패했습니다.',
		'auth.forgot.sent': '비밀번호 재설정 이메일을 보냈습니다.',
		'auth.forgot.submit': '재설정 이메일 보내기',
		'auth.publicNote.notFound': '노트를 찾을 수 없습니다',
		'auth.publicNote.updated': '업데이트:',
		'auth.publicNote.linkedNotes': '이 노트에서 연결된 링크',
		'auth.publicNote.backlinks': '백링크',
		'auth.publicNote.twoHop': '2홉 링크',
		'auth.publicNote.sameAuthor': '이 작성자의 다른 노트',
		'auth.publicNote.otherAuthors': '다른 사람의 관련 노트',
		'auth.publicNote.authorHeading': '작성자 소개',
		'auth.profile.userNotFound': '사용자를 찾을 수 없습니다',
		'auth.profile.editProfile': '프로필 편집',
		'auth.profile.noBio': '아직 자기소개가 없습니다.',
		'auth.profile.yourNotes': '내 노트',
		'auth.profile.publicNotes': '공개 노트',
		'auth.profile.noteCount': '{count}개',
		'auth.profile.noPublicNotesOwner': '아직 공개한 노트가 없습니다',
		'auth.profile.noPublicNotesVisitor': '공개된 노트가 없습니다',
		'auth.profile.noPublicNotesOwnerHint':
			"노트를 Box로 이동한 뒤 '공개'로 설정하면 여기에 표시됩니다.",
		'auth.profile.noPublicNotesVisitorHint': '이 사용자가 공개한 노트가 아직 없습니다.',
		'auth.profile.openBox': 'Box 열기',
		'auth.profileEdit.title': '프로필 편집 - Sazanami',
		'auth.profileEdit.heading': '프로필 편집',
		'auth.profileEdit.cancel': '취소',
		'auth.profileEdit.imageLabel': '프로필 이미지',
		'auth.profileEdit.imageAlt': '프로필 미리보기',
		'auth.profileEdit.displayNameLabel': '표시 이름',
		'auth.profileEdit.displayNamePlaceholder': '표시 이름을 입력하세요',
		'auth.profileEdit.usernameLabel': '사용자 이름 (@)',
		'auth.profileEdit.usernameHint': '프로필 URL로 사용됩니다',
		'auth.profileEdit.usernamePatternTitle': '영문, 숫자, 밑줄(_), 하이픈(-)만 사용할 수 있습니다',
		'auth.profileEdit.usernameNote': '※ 설정하지 않으면 시스템 ID가 URL로 사용됩니다',
		'auth.profileEdit.bioLabel': '소개',
		'auth.profileEdit.bioPlaceholder': '자기소개를 작성해 보세요...',
		'auth.profileEdit.saving': '저장 중...',
		'auth.profileEdit.save': '저장',
		'auth.readerShell.appAria': '앱으로 돌아가기',
		'auth.readerShell.appLabel': '앱으로',
		'auth.readerShell.authorFallback': '작성자',
		'auth.readerShell.authorProfileAria': '{name}님의 프로필 보기',
		'auth.readerShell.footer': 'Sazanami — 생각의 잔물결을 기록하다',
		'auth.profileEdit.errorNameRequired': '이름은 필수입니다',
		'auth.profileEdit.errorUsernameInvalid': '사용자 이름은 영문, 숫자, _, -만 사용할 수 있습니다',
		'auth.profileEdit.errorUsernameTaken': '이미 사용 중인 사용자 이름입니다',
		'auth.profileEdit.errorUpdateFailed': '프로필 업데이트에 실패했습니다'
	},
	'zh-TW': {
		'auth.common.login': '登入',
		'auth.common.register': '註冊',
		'auth.common.untitled': '無標題筆記',
		'auth.common.emptyBody': '沒有內容。',
		'auth.common.unexpectedError': '發生未預期的錯誤。',
		'auth.common.emailRequired': '請輸入電子郵件地址。',
		'auth.common.homeAria': '回到 Sazanami 首頁',
		'auth.landing.title': 'Sazanami | 以連結串起、簡潔的 Notion 風格筆記',
		'auth.landing.description':
			'以連結串起的簡潔 Notion 風格筆記應用程式。透過 Wiki 連結、反向連結、標籤與搜尋，讓寫下的筆記彼此串連、持續成長。',
		'auth.landing.heroTitleBefore': '捕捉',
		'auth.landing.heroTitleAccent': '每一道',
		'auth.landing.heroTitleAfter': '思緒的漣漪',
		'auth.landing.heroSubtitle':
			'以連結串起的簡潔 Notion 風格筆記應用程式。Wiki 連結與反向連結把筆記連在一起，標籤與搜尋讓你隨時找到需要的內容。',
		'auth.landing.startFree': '免費開始使用',
		'auth.landing.featuresHeading': '簡潔，而且連結強大',
		'auth.landing.featureLinksTitle': '用連結串起',
		'auth.landing.featureLinksBody':
			'輸入 [[筆記標題]] 就能建立 Wiki 連結。反向連結與兩步連結會自動找出相關的筆記。',
		'auth.landing.featureEditorTitle': '像 Notion 一樣書寫',
		'auth.landing.featureEditorBody':
			'透過斜線指令快速插入標題、清單、待辦清單、表格、程式碼與引用。貼上網址就會變成書籤卡片。',
		'auth.landing.featureTagsTitle': '用標籤整理',
		'auth.landing.featureTagsBody':
			'為筆記加上標籤，並把常用的標籤釘選起來。用適合自己的方式整理寫下的筆記。',
		'auth.landing.featureSearchTitle': '強大的搜尋',
		'auth.landing.featureSearchBody':
			'除了關鍵字搜尋，也支援依語意尋找。隨時從累積的筆記中取出需要的知識。',
		'auth.landing.faqHeading': '常見問題',
		'auth.landing.faqIntro': '關於 Sazanami 的常見問題與解答。',
		'auth.landing.faqFreeQ': '可以免費使用嗎？',
		'auth.landing.faqFreeA':
			'可以。使用電子郵件地址、Google 或 Discord 帳號、Passkey 即可免費開始，不需要信用卡。',
		'auth.landing.faqMarkdownQ': '可以怎麼書寫？',
		'auth.landing.faqMarkdownA':
			'可從斜線指令直接插入標題、清單、待辦清單、表格、程式碼區塊、圖片與數學式，也支援 [[Wiki 連結]] 與 ![[筆記嵌入]]。',
		'auth.landing.faqCompareQ': '和 Scrapbox 或 Obsidian 有什麼不同？',
		'auth.landing.faqCompareA':
			'Sazanami 是「連結強大、簡潔的 Notion 風格筆記應用程式」。具備 [[Wiki 連結]]、反向連結、1-hop / 2-hop 連結探索與 ![[嵌入]]，只需瀏覽器即可在手機與電腦上使用。也能匯入 Cosense（Scrapbox）、Obsidian、Notion 的資料，讓既有筆記無縫延續。',
		'auth.landing.faqPublicQ': '可以將筆記公開嗎？',
		'auth.landing.faqPublicA':
			'可以。將筆記設為公開並移到 Box 後，會顯示在公開頁面與個人檔案頁面，無需登入即可閱讀。只有「公開」且位於 Box 的筆記會顯示，Inbox 草稿與非公開筆記不會出現。',
		'auth.landing.faqAiQ': '可以讓 AI 讀取筆記嗎？',
		'auth.landing.faqAiA':
			'可以。我們提供公開 API v1 與 MCP 伺服器，讓 AI 或腳本搜尋、讀取、建立、更新筆記。在設定頁面發行 API 權杖（read / write），再註冊到 Hermes 或 Claude Desktop 等 MCP 用戶端即可。可使用關鍵字搜尋、語意搜尋、取得連結、更新圖片 alt 等 11 個工具。API 規格公開於 /docs。',
		'auth.landing.faqExportQ': '可以匯出資料嗎？',
		'auth.landing.faqExportA':
			'可以。在設定的「匯入與匯出」中，可以下載 Sazanami 格式的備份 JSON，以及 Obsidian 格式（.md 打包成 ZIP，圖片一併放入 _attachments/）。Sazanami 格式可直接重新匯入還原，Obsidian 格式也能匯入 Sazanami。API v1 的 export / import 也可使用。',
		'auth.landing.ctaHeading': '現在就開始寫筆記吧',
		'auth.landing.ctaButton': '立即註冊',
		'auth.landing.aboutLink': '關於 Sazanami',
		'auth.landing.copyright': '© 2024 Sazanami. 版權所有。',
		'auth.login.title': '登入 - Sazanami',
		'auth.login.description': '登入 Sazanami，或建立新帳號。',
		'auth.login.invalidLink': '此連結無效。',
		'auth.login.signInFailed': '無法登入。',
		'auth.login.passkeyFailed': 'Passkey 登入失敗。',
		'auth.login.passkeyLogin': '使用 Passkey 登入',
		'auth.login.magicLinkLogin': '使用魔法連結登入',
		'auth.login.otpLogin': '使用一次性驗證碼登入',
		'auth.login.magicLinkRegister': '使用魔法連結註冊',
		'auth.login.googleLogin': '使用 Google 登入',
		'auth.login.googleRegister': '使用 Google 註冊',
		'auth.login.discordLogin': '使用 Discord 登入',
		'auth.login.discordRegister': '使用 Discord 註冊',
		'auth.login.passwordLogin': '使用 ID 與密碼登入',
		'auth.login.passwordRegister': '使用 ID 與密碼註冊',
		'auth.login.signupRequired': '首次使用的使用者請從「註冊」分頁繼續。',
		'auth.turnstile.required': '請完成驗證。',
		'auth.turnstile.failed': '驗證失敗，請再試一次。',
		'auth.twoFactor.title': '雙因素驗證',
		'auth.twoFactor.totpDescription':
			'請輸入驗證器應用程式（例如 Google Authenticator）顯示的 6 位數代碼。',
		'auth.twoFactor.backupDescription': '請輸入你先前儲存的備用碼。',
		'auth.twoFactor.codeLabel': '驗證碼',
		'auth.twoFactor.backupCodeLabel': '備用碼',
		'auth.twoFactor.backupPlaceholder': '輸入備用碼',
		'auth.twoFactor.submit': '驗證並登入',
		'auth.twoFactor.useBackup': '使用備用碼',
		'auth.twoFactor.useTotp': '使用驗證器應用程式',
		'auth.twoFactor.backToLogin': '返回登入',
		'auth.twoFactor.failed': '驗證失敗。',
		'auth.reset.title': '重設密碼 - Sazanami',
		'auth.reset.heading': '重設密碼',
		'auth.reset.passwordMismatch': '密碼不一致。',
		'auth.reset.invalidToken': 'Token 無效。',
		'auth.reset.failed': '密碼重設失敗。',
		'auth.reset.success': '密碼已重設。5 秒後將前往登入頁面。',
		'auth.reset.invalidAccess': '無效的存取。找不到 Token。',
		'auth.reset.newPassword': '新密碼',
		'auth.reset.confirmPassword': '確認新密碼',
		'auth.reset.submit': '更新密碼',
		'auth.reset.showPassword': '顯示密碼',
		'auth.reset.back': '返回',
		'auth.about.title': '關於 Sazanami - Sazanami',
		'auth.about.description':
			'Sazanami 是以「可用 Markdown 書寫的 Scrapbox」為核心概念的筆記應用程式。',
		'auth.about.heading': '關於 Sazanami',
		'auth.about.tagline': '將思緒的漣漪，一一記下。',
		'auth.about.whatIsHeading': '什麼是 Sazanami？',
		'auth.about.whatIsBefore':
			'Sazanami 是以「可用 Markdown 書寫的 Scrapbox」為核心概念的筆記應用程式。 將想到的內容快速寫在時間軸上，並用',
		'auth.about.whatIsLink': '[[Wiki 連結]]',
		'auth.about.whatIsAfter': '串連起來，隨時都能從 Box 或搜尋中取出。',
		'auth.about.markdownNote': '筆記會以 Markdown 原樣儲存，因此你寫的內容不會被特定服務綁住。',
		'auth.about.gitlabDescription':
			'開發在 GitLab 上進行。歡迎在此瀏覽原始碼，或提交錯誤回報與功能建議。',
		'auth.about.gitlabProjectLabel': 'GitLab 專案',
		'auth.about.gitlabProjectNote': '查看原始碼與開發歷程',
		'auth.about.gitlabIssuesLabel': '工作項目（Issue 清單）',
		'auth.about.gitlabIssuesNote': '查看錯誤回報與建議的處理狀況',
		'auth.about.gitlabNewIssueLabel': '建立新的 Issue',
		'auth.about.gitlabNewIssueNote': '提交錯誤回報或功能建議',
		'auth.about.termsHeading': '服務條款與隱私權',
		'auth.about.termsBody': '這是 Sazanami 的服務條款與隱私權政策。使用服務前請先確認。',
		'auth.about.termsLinkNote': '查看服務使用條款',
		'auth.about.privacyLinkNote': '瞭解我們如何處理你的個人資料',
		'auth.consent.notice': '註冊即表示你同意服務條款與隱私權政策。',
		'auth.legal.backToAbout': '關於 Sazanami',
		'auth.legal.operatorLine': '營運者：〔營運者名稱〕（※公開前填寫）',
		'auth.legal.contactLine': '聯絡方式：〔聯絡電子郵件地址〕（※公開前填寫）',
		'auth.terms.title': '服務條款 - Sazanami',
		'auth.terms.description': 'Sazanami 的服務條款，說明服務的使用條件。',
		'auth.terms.heading': '服務條款',
		'auth.terms.effectiveDate': '制定日期：〔YYYY年MM月DD日〕（※公開前填寫）',
		'auth.terms.lastUpdated': '最後更新：〔YYYY年MM月DD日〕（※公開前填寫）',
		'auth.terms.intro':
			'本服務條款（以下稱「本條款」）係由〔營運者名稱〕（※公開前填寫，以下稱「營運者」）所提供之備忘錄與筆記服務「Sazanami」（以下稱「本服務」）的使用條件。使用者須同意本條款後方可使用本服務。',
		'auth.terms.scopeHeading': '第 1 條（適用）',
		'auth.terms.scopeBody':
			'本條款適用於使用者與營運者之間，就營運者所提供之本服務（包含備忘錄、公開筆記功能及其他附隨功能）之使用。',
		'auth.terms.accountHeading': '第 2 條（帳號）',
		'auth.terms.accountBody1':
			'使用者應以正確且最新的資訊註冊帳號。帳號的認證資訊與通行金鑰（passkey）應由使用者自行負責管理，不得讓第三方使用。透過使用者帳號所為之行為，視為使用者本人之行為。',
		'auth.terms.accountBody2':
			'使用者可隨時透過設定畫面或聯絡營運者來刪除帳號。帳號刪除後的資訊處理方式，依隱私權政策辦理。',
		'auth.terms.contentHeading': '第 3 條（投稿內容的權利）',
		'auth.terms.contentBody1':
			'使用者在本服務所投稿的備忘錄、筆記及其他內容（以下稱「投稿內容」）之著作權及其他權利，均歸屬於使用者。',
		'auth.terms.contentBody2':
			'使用者僅於提供本服務（儲存、顯示、搜尋、備份、產生嵌入向量等）所需範圍內，授權營運者使用投稿內容。',
		'auth.terms.contentBody3':
			'投稿內容的公開設定（不公開／公開）應由使用者自行負責。使用者設為公開的投稿內容，第三方得予瀏覽；使用者聲明並保證其投稿內容未侵害第三人之權利。',
		'auth.terms.prohibitedHeading': '第 4 條（禁止事項）',
		'auth.terms.prohibitedIntro': '使用者於使用本服務時，不得有下列行為：',
		'auth.terms.prohibitedItem1': '違反法令或公序良俗的行為',
		'auth.terms.prohibitedItem2': '發送垃圾訊息、騷擾，或其他妨礙他人使用本服務的行為',
		'auth.terms.prohibitedItem3': '侵害第三方或營運者的著作權、隱私或其他權利的行為',
		'auth.terms.prohibitedItem4': '對本服務進行未經授權的存取、施加過度負載，或其他妨礙營運的行為',
		'auth.terms.prohibitedItem5': '傳送或散布惡意程式或其他有害程式的行為',
		'auth.terms.prohibitedItem6': '其他營運者合理認定為不當的行為',
		'auth.terms.changesHeading': '第 5 條（服務的變更與停止）',
		'auth.terms.changesBody1':
			'營運者得事先通知使用者後，變更本服務的內容或終止提供。但於緊急情況、維護或其他不得已的情形下，得不經事前通知停止本服務的全部或一部。',
		'auth.terms.changesBody2':
			'對於因本服務的變更、停止或終止而對使用者造成的損害，除營運者有故意或重大過失的情形外，營運者不負任何責任。',
		'auth.terms.disclaimerHeading': '第 6 條（免責）',
		'auth.terms.disclaimerBody1':
			'本服務係以現狀提供。營運者不就本服務的完整性、正確性、實用性、特定目的的適用性、不侵害第三方權利、持續提供及資料保存，作出明示或默示的任何保證。',
		'auth.terms.disclaimerBody2':
			'使用者應自行負責備份其投稿內容。對於因使用本服務而對使用者造成的損害，除營運者有故意或重大過失的情形外，營運者不負任何責任。',
		'auth.terms.modificationHeading': '第 7 條（本條款的變更）',
		'auth.terms.modificationBody':
			'營運者於認為必要時，得變更本條款。變更後的本條款自於本服務上公告或以其他適當方式告知時起生效。使用者於變更後繼續使用本服務，即視為同意變更後的本條款。',
		'auth.terms.governingHeading': '第 8 條（準據法與管轄）',
		'auth.terms.governingBody':
			'本條款以日本法為準據法，並依日本法解釋。就本服務，營運者與使用者之間發生紛爭時，以營運者所在地管轄的法院為第一審的專屬合意管轄法院。',
		'auth.terms.contactHeading': '第 9 條（聯絡方式）',
		'auth.terms.contactBody': '如對本條款有任何疑問，請透過以下方式與我們聯絡。',
		'auth.privacy.title': '隱私權政策 - Sazanami',
		'auth.privacy.description': 'Sazanami 的隱私權政策。說明我們蒐集的資訊及其使用目的。',
		'auth.privacy.heading': '隱私權政策',
		'auth.privacy.effectiveDate': '制定日期：〔YYYY年MM月DD日〕（※公開前填寫）',
		'auth.privacy.lastUpdated': '最後更新日期：〔YYYY年MM月DD日〕（※公開前填寫）',
		'auth.privacy.intro':
			'本隱私權政策係規範〔營運者名稱〕（※公開前填寫。以下稱「營運者」）所提供的筆記服務「Sazanami」（以下稱「本服務」）如何蒐集、利用及管理使用者的資訊。',
		'auth.privacy.collectHeading': '1. 蒐集的資訊',
		'auth.privacy.collectIntro': '營運者為提供本服務，會蒐集下列資訊：',
		'auth.privacy.collectItem1':
			'註冊帳號或進行設定時由使用者提供的資訊，例如電子郵件地址、使用者 ID、顯示名稱、個人資料圖片等',
		'auth.privacy.collectItem2':
			'使用 Google、Discord 等 OAuth 供應商登入時，由該供應商提供的個人資料（姓名、電子郵件地址、個人資料圖片等）',
		'auth.privacy.collectItem3': '使用者在本服務張貼的備忘錄與筆記內容、公開設定、標籤、連結等資訊',
		'auth.privacy.collectItem4': 'IP 位址、User-Agent、存取時間、請求內容、錯誤記錄等存取記錄',
		'auth.privacy.collectItem5':
			'儲存於 Cookie 及瀏覽器本機儲存空間的資訊（語言地區設定、主題設定、工作階段等）',
		'auth.privacy.purposeHeading': '2. 使用目的',
		'auth.privacy.purposeIntro': '營運者會將蒐集到的資訊用於下列目的：',
		'auth.privacy.purposeItem1': '提供本服務、進行驗證及帳號管理',
		'auth.privacy.purposeItem2':
			'提供本服務的各項功能，例如儲存、顯示、搜尋張貼內容，以及產生嵌入（向量）等',
		'auth.privacy.purposeItem3': '維護及改善本服務、調查問題，以及防止不當使用',
		'auth.privacy.purposeItem4': '向使用者發送通知及回覆詢問',
		'auth.privacy.purposeItem5': '遵循法令要求，以及處理違反條款的行為',
		'auth.privacy.providersHeading': '3. 受託廠商與外部服務',
		'auth.privacy.providersIntro':
			'為達成上述目的，營運者使用下列外部服務。這些服務可能會在必要範圍內接收並儲存使用者的資訊。',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — 本服務的執行環境，以及資料與檔案的儲存',
		'auth.privacy.providerItem2': 'Turso — 資料庫儲存',
		'auth.privacy.providerItem3': 'Plunk — 寄送驗證郵件、密碼重設郵件等',
		'auth.privacy.providerItem4': 'OpenRouter — 為筆記搜尋與關聯產生嵌入（向量）',
		'auth.privacy.providerItem5': 'Google / Discord 等 OAuth 供應商 — 選擇使用這些服務登入時的驗證',
		'auth.privacy.providerItem6':
			'Google Analytics（Google LLC）— 存取狀況的統計分析（使用 Cookie）',
		'auth.privacy.thirdPartyHeading': '4. 提供給第三方',
		'auth.privacy.thirdPartyBody':
			'除依法令規定、為保護他人生命、身體或財產而有必要且難以取得本人同意，或於必要範圍內提供給前條所列受託廠商的情形外，營運者不會將使用者的資訊提供給第三方。',
		'auth.privacy.securityHeading': '5. 安全管理',
		'auth.privacy.securityBody':
			'營運者將採取必要且適當的措施，以防止所蒐集資訊外洩、滅失或毀損，並確保其他安全管理。',
		'auth.privacy.retentionHeading': '6. 保存期間與刪除',
		'auth.privacy.retentionBody1':
			'營運者將於達成使用目的所需期間內保存使用者資訊。使用者可透過設定畫面或聯繫營運者刪除帳號。帳號刪除後，除法令要求必須保存者外，營運者將於合理期間內刪除與該帳號相關的資訊。',
		'auth.privacy.retentionBody2':
			'請注意，設為公開的投稿內容在刪除或轉為非公開之前，第三人皆可瀏覽。',
		'auth.privacy.requestsHeading': '7. 揭露、更正、刪除等請求',
		'auth.privacy.requestsBody':
			'使用者可就營運者所持有的自身個人資料，要求查詢、更正、補充、刪除、停止利用或停止提供給第三人。請透過下列聯絡方式提出請求。營運者將於確認身分後，依法令於合理期間內處理。',
		'auth.privacy.cookiesHeading': '8. Cookie 與本機儲存空間',
		'auth.privacy.cookiesBody':
			'本服務使用 Cookie 及瀏覽器本機儲存空間，以記住語言與主題設定、維持登入工作階段並提升使用便利性。此外，本服務使用 Google Analytics 進行存取狀況的統計分析，Google 會使用 Cookie 等識別碼收集使用情形。使用者可透過瀏覽器設定停用這些功能，但屆時本服務的部分功能可能無法使用。',
		'auth.privacy.changesHeading': '9. 本政策之修訂',
		'auth.privacy.changesBody':
			'營運者得視需要變更本隱私權政策。變更後內容自於本服務上公告或以其他適當方式告知時起生效。',
		'auth.privacy.contactHeading': '10. 聯絡我們',
		'auth.privacy.contactBody':
			'如對本隱私權政策或個人資料的處理方式有任何疑問，請透過以下方式與我們聯絡。',
		'auth.loginForm.loginFailed': '登入失敗。',
		'auth.loginForm.registerFailed': '註冊失敗。',
		'auth.loginForm.registeredLoginPrompt': '註冊完成。請使用你建立的 ID 與密碼登入。',
		'auth.loginForm.confirmEmailSent': '已寄出確認信。請點擊信件中的連結完成註冊。',
		'auth.loginForm.emailNotVerified': '電子郵件地址尚未完成驗證。請開啟確認信中的連結。',
		'auth.loginForm.resendVerification': '重新寄送確認信',
		'auth.loginForm.verificationResent': '已重新寄送確認信。請點擊信件中的連結完成註冊。',
		'auth.loginForm.resendFailed': '重新寄送確認信失敗。',
		'auth.loginForm.displayNameLabel': '顯示名稱（省略時與 ID 相同）',
		'auth.loginForm.displayNamePlaceholder': '例如：小明',
		'auth.loginForm.emailOrIdLabel': '使用者 ID 或電子郵件地址',
		'auth.loginForm.emailOrIdPlaceholder': '使用者 ID 或 email@example.com',
		'auth.loginForm.passwordLabel': '密碼',
		'auth.loginForm.submitRegister': '註冊',
		'auth.invite.hint': '目前為邀請制 Beta，新註冊需要邀請碼。',
		'auth.invite.codeLabel': '邀請碼',
		'auth.invite.codePlaceholder': '例如：SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': '請輸入邀請碼。',
		'auth.invite.invalid': '邀請碼無效，或已達使用上限。',
		'auth.invite.redeemFailed': '邀請碼驗證失敗，請稍後再試。',
		'auth.magicLink.nameRequired': '請輸入使用者名稱。',
		'auth.magicLink.nameLabel': '名稱',
		'auth.magicLink.emailLabel': '電子郵件',
		'auth.magicLink.sent': '已寄送電子郵件，請透過信件中的連結登入。',
		'auth.magicLink.submitLogin': '寄送郵件並登入',
		'auth.magicLink.submitRegister': '寄送郵件並註冊',
		'auth.otp.title': '使用一次性驗證碼登入',
		'auth.otp.description': '系統會將 6 位數驗證碼寄送到您註冊的電子郵件地址。',
		'auth.otp.emailLabel': '電子郵件',
		'auth.otp.emailRequired': '請輸入電子郵件地址。',
		'auth.otp.sendCode': '寄送驗證碼',
		'auth.otp.sent': '已寄送驗證碼，請輸入郵件中的 6 位數驗證碼。',
		'auth.otp.codeLabel': '6 位數驗證碼',
		'auth.otp.codeRequired': '請輸入 6 位數驗證碼。',
		'auth.otp.submit': '登入',
		'auth.otp.resend': '重新寄送驗證碼',
		'auth.otp.back': '變更電子郵件',
		'auth.otp.invalid': '驗證碼不正確或已過期。',
		'auth.otp.sendFailed': '無法寄送驗證碼。',
		'auth.forgot.title': '忘記密碼',
		'auth.forgot.emailLabel': '電子郵件',
		'auth.forgot.failed': '密碼重設郵件寄送失敗。',
		'auth.forgot.sent': '已寄送密碼重設郵件。',
		'auth.forgot.submit': '寄送重設郵件',
		'auth.publicNote.notFound': '找不到筆記',
		'auth.publicNote.updated': '更新：',
		'auth.publicNote.linkedNotes': '此筆記的連結',
		'auth.publicNote.backlinks': '反向連結',
		'auth.publicNote.twoHop': '兩跳連結',
		'auth.publicNote.sameAuthor': '這位作者的其他筆記',
		'auth.publicNote.otherAuthors': '其他人的相關筆記',
		'auth.publicNote.authorHeading': '關於作者',
		'auth.profile.userNotFound': '找不到使用者',
		'auth.profile.editProfile': '編輯個人資料',
		'auth.profile.noBio': '尚未填寫個人簡介。',
		'auth.profile.yourNotes': '你的筆記',
		'auth.profile.publicNotes': '公開筆記',
		'auth.profile.noteCount': '{count} 則',
		'auth.profile.noPublicNotesOwner': '你還沒有公開的筆記',
		'auth.profile.noPublicNotesVisitor': '沒有公開的筆記',
		'auth.profile.noPublicNotesOwnerHint': '將筆記移至 Box 並設為「公開」，就會顯示在這裡。',
		'auth.profile.noPublicNotesVisitorHint': '這位使用者尚未公開任何筆記。',
		'auth.profile.openBox': '開啟 Box',
		'auth.profileEdit.title': '編輯個人資料 - Sazanami',
		'auth.profileEdit.heading': '編輯個人資料',
		'auth.profileEdit.cancel': '取消',
		'auth.profileEdit.imageLabel': '個人資料圖片',
		'auth.profileEdit.imageAlt': '個人資料預覽',
		'auth.profileEdit.displayNameLabel': '顯示名稱',
		'auth.profileEdit.displayNamePlaceholder': '輸入顯示名稱',
		'auth.profileEdit.usernameLabel': '使用者名稱 (@)',
		'auth.profileEdit.usernameHint': '將用於你的個人資料網址',
		'auth.profileEdit.usernamePatternTitle': '僅可使用半形英數字、底線與連字號',
		'auth.profileEdit.usernameNote': '※ 未設定時，網址將使用系統 ID',
		'auth.profileEdit.bioLabel': '自我介紹',
		'auth.profileEdit.bioPlaceholder': '寫點自我介紹吧...',
		'auth.profileEdit.saving': '儲存中...',
		'auth.profileEdit.save': '儲存',
		'auth.readerShell.appAria': '返回應用程式',
		'auth.readerShell.appLabel': '前往應用程式',
		'auth.readerShell.authorFallback': '作者',
		'auth.readerShell.authorProfileAria': '查看 {name} 的個人檔案',
		'auth.readerShell.footer': 'Sazanami — 記下思緒的每一道漣漪',
		'auth.profileEdit.errorNameRequired': '請輸入名稱',
		'auth.profileEdit.errorUsernameInvalid': '使用者名稱只能包含半形英數字、底線與連字號',
		'auth.profileEdit.errorUsernameTaken': '此使用者名稱已被使用',
		'auth.profileEdit.errorUpdateFailed': '個人檔案更新失敗'
	},
	'zh-CN': {
		'auth.common.login': '登录',
		'auth.common.register': '注册',
		'auth.common.untitled': '无标题笔记',
		'auth.common.emptyBody': '没有内容。',
		'auth.common.unexpectedError': '发生了意外错误。',
		'auth.common.emailRequired': '请输入邮箱地址。',
		'auth.common.homeAria': '返回 Sazanami 首页',
		'auth.landing.title': 'Sazanami | 用链接串联、简洁的 Notion 风格笔记',
		'auth.landing.description':
			'用链接串联的简洁 Notion 风格笔记应用。通过 Wiki 链接、反向链接、标签与搜索，让写下的笔记彼此连接、不断成长。',
		'auth.landing.heroTitleBefore': '捕捉',
		'auth.landing.heroTitleAccent': '每一道',
		'auth.landing.heroTitleAfter': '思绪的涟漪',
		'auth.landing.heroSubtitle':
			'用链接串联的简洁 Notion 风格笔记应用。Wiki 链接与反向链接把笔记连在一起，标签与搜索让你随时找到需要的内容。',
		'auth.landing.startFree': '免费开始使用',
		'auth.landing.featuresHeading': '简洁，而且链接强大',
		'auth.landing.featureLinksTitle': '用链接串联',
		'auth.landing.featureLinksBody':
			'输入 [[笔记标题]] 就能建立 Wiki 链接。反向链接与两步链接会自动找出相关的笔记。',
		'auth.landing.featureEditorTitle': '像 Notion 一样书写',
		'auth.landing.featureEditorBody':
			'通过斜线命令快速插入标题、列表、待办清单、表格、代码与引用。粘贴网址就会变成书签卡片。',
		'auth.landing.featureTagsTitle': '用标签整理',
		'auth.landing.featureTagsBody':
			'为笔记加上标签，并把常用的标签固定起来。用适合自己的方式整理写下的笔记。',
		'auth.landing.featureSearchTitle': '强大的搜索',
		'auth.landing.featureSearchBody':
			'除了关键词搜索，也支持按语义查找。随时从积累的笔记中取出需要的知识。',
		'auth.landing.faqHeading': '常见问题',
		'auth.landing.faqIntro': '关于 Sazanami 的常见问题与解答。',
		'auth.landing.faqFreeQ': '可以免费使用吗？',
		'auth.landing.faqFreeA':
			'可以。使用邮箱地址、Google 或 Discord 账号、Passkey 即可免费开始，不需要信用卡。',
		'auth.landing.faqMarkdownQ': '可以怎么书写？',
		'auth.landing.faqMarkdownA':
			'可从斜杠命令直接插入标题、列表、待办清单、表格、代码块、图片与数学公式，也支持 [[Wiki 链接]] 与 ![[笔记嵌入]]。',
		'auth.landing.faqCompareQ': '和 Scrapbox 或 Obsidian 有什么不同？',
		'auth.landing.faqCompareA':
			'Sazanami 是“链接强大、简洁的 Notion 风格笔记应用”。具备 [[Wiki 链接]]、反向链接、1-hop / 2-hop 链接探索与 ![[嵌入]]，只需浏览器即可在手机与电脑上使用。也能导入 Cosense（Scrapbox）、Obsidian、Notion 的数据，让既有笔记无缝延续。',
		'auth.landing.faqPublicQ': '可以将笔记公开吗？',
		'auth.landing.faqPublicA':
			'可以。将笔记设为公开并移到 Box 后，会显示在公开页面与个人主页，无需登录即可阅读。只有“公开”且位于 Box 的笔记会显示，Inbox 草稿与非公开笔记不会出现。',
		'auth.landing.faqAiQ': '可以让 AI 读取笔记吗？',
		'auth.landing.faqAiA':
			'可以。我们提供公开 API v1 与 MCP 服务器，让 AI 或脚本搜索、读取、创建、更新笔记。在设置页面签发 API 令牌（read / write），再注册到 Hermes 或 Claude Desktop 等 MCP 客户端即可。可使用关键词搜索、语义搜索、获取链接、更新图片 alt 等 11 个工具。API 规格公开于 /docs。',
		'auth.landing.faqExportQ': '可以导出数据吗？',
		'auth.landing.faqExportA':
			'可以。在设置的“导入与导出”中，可以下载 Sazanami 格式的备份 JSON，以及 Obsidian 格式（.md 打包成 ZIP，图片一并放入 _attachments/）。Sazanami 格式可直接重新导入还原，Obsidian 格式也能导入 Sazanami。API v1 的 export / import 也可使用。',
		'auth.landing.ctaHeading': '现在就开始写笔记吧',
		'auth.landing.ctaButton': '立即注册',
		'auth.landing.aboutLink': '关于 Sazanami',
		'auth.landing.copyright': '© 2024 Sazanami. 版权所有。',
		'auth.login.title': '登录 - Sazanami',
		'auth.login.description': '登录 Sazanami，或创建新账号。',
		'auth.login.invalidLink': '此链接无效。',
		'auth.login.signInFailed': '无法登录。',
		'auth.login.passkeyFailed': 'Passkey 登录失败。',
		'auth.login.passkeyLogin': '使用 Passkey 登录',
		'auth.login.magicLinkLogin': '使用魔法链接登录',
		'auth.login.otpLogin': '使用一次性验证码登录',
		'auth.login.magicLinkRegister': '使用魔法链接注册',
		'auth.login.googleLogin': '使用 Google 登录',
		'auth.login.googleRegister': '使用 Google 注册',
		'auth.login.discordLogin': '使用 Discord 登录',
		'auth.login.discordRegister': '使用 Discord 注册',
		'auth.login.passwordLogin': '使用 ID 和密码登录',
		'auth.login.passwordRegister': '使用 ID 和密码注册',
		'auth.login.signupRequired': '首次使用的用户请从「注册」标签页继续。',
		'auth.turnstile.required': '请完成验证。',
		'auth.turnstile.failed': '验证失败，请重试。',
		'auth.twoFactor.title': '双重验证',
		'auth.twoFactor.totpDescription':
			'请输入身份验证器应用（如 Google Authenticator）中显示的 6 位代码。',
		'auth.twoFactor.backupDescription': '请输入你之前保存的备用代码。',
		'auth.twoFactor.codeLabel': '验证码',
		'auth.twoFactor.backupCodeLabel': '备用代码',
		'auth.twoFactor.backupPlaceholder': '输入备用代码',
		'auth.twoFactor.submit': '验证并登录',
		'auth.twoFactor.useBackup': '使用备用代码',
		'auth.twoFactor.useTotp': '使用身份验证器应用',
		'auth.twoFactor.backToLogin': '返回登录',
		'auth.twoFactor.failed': '验证失败。',
		'auth.reset.title': '重置密码 - Sazanami',
		'auth.reset.heading': '重置密码',
		'auth.reset.passwordMismatch': '密码不一致。',
		'auth.reset.invalidToken': '令牌无效。',
		'auth.reset.failed': '密码重置失败。',
		'auth.reset.success': '密码已重置。5 秒后将跳转到登录页面。',
		'auth.reset.invalidAccess': '无效的访问。未找到令牌。',
		'auth.reset.newPassword': '新密码',
		'auth.reset.confirmPassword': '确认新密码',
		'auth.reset.submit': '更新密码',
		'auth.reset.showPassword': '显示密码',
		'auth.reset.back': '返回',
		'auth.about.title': '关于 Sazanami - Sazanami',
		'auth.about.description':
			'Sazanami 是一款以「可用 Markdown 书写的 Scrapbox」为核心理念的笔记应用。',
		'auth.about.heading': '关于 Sazanami',
		'auth.about.tagline': '把思绪的涟漪，一一写下。',
		'auth.about.whatIsHeading': '什么是 Sazanami？',
		'auth.about.whatIsBefore':
			'Sazanami 是一款以「可用 Markdown 书写的 Scrapbox」为核心理念的笔记应用。 把想到的内容快速记录在时间线上，并用',
		'auth.about.whatIsLink': '[[Wiki 链接]]',
		'auth.about.whatIsAfter': '连接起来，随时都能从 Box 或搜索中调出。',
		'auth.about.markdownNote': '笔记会以 Markdown 原样保存，因此你写的内容不会被特定服务束缚。',
		'auth.about.gitlabDescription':
			'开发在 GitLab 上进行。欢迎在此查看源代码，或提交错误报告与功能建议。',
		'auth.about.gitlabProjectLabel': 'GitLab 项目',
		'auth.about.gitlabProjectNote': '查看源代码和开发历史',
		'auth.about.gitlabIssuesLabel': '工作项（Issue 列表）',
		'auth.about.gitlabIssuesNote': '查看错误报告与建议的处理状态',
		'auth.about.gitlabNewIssueLabel': '新建 Issue',
		'auth.about.gitlabNewIssueNote': '提交错误报告或功能建议',
		'auth.about.termsHeading': '服务条款与隐私',
		'auth.about.termsBody': '这是 Sazanami 的服务条款和隐私政策。使用服务前请先确认。',
		'auth.about.termsLinkNote': '查看服务使用条款',
		'auth.about.privacyLinkNote': '了解我们如何处理你的个人信息',
		'auth.consent.notice': '注册即表示你同意服务条款和隐私政策。',
		'auth.legal.backToAbout': '关于 Sazanami',
		'auth.legal.operatorLine': '运营者：〔运营者名称〕（※公开前填写）',
		'auth.legal.contactLine': '联系方式：〔联系邮箱地址〕（※公开前填写）',
		'auth.terms.title': '服务条款 - Sazanami',
		'auth.terms.description': 'Sazanami 的服务条款，规定了服务的使用条件。',
		'auth.terms.heading': '服务条款',
		'auth.terms.effectiveDate': '制定日期：〔YYYY年MM月DD日〕（※公开前填写）',
		'auth.terms.lastUpdated': '最后更新：〔YYYY年MM月DD日〕（※公开前填写）',
		'auth.terms.intro':
			'本服务条款（以下称"本条款"）规定了〔运营者名称〕（※公开前填写，以下称"运营者"）提供的备忘录与笔记服务"Sazanami"（以下称"本服务"）的使用条件。用户须同意本条款后方可使用本服务。',
		'auth.terms.scopeHeading': '第 1 条（适用范围）',
		'auth.terms.scopeBody':
			'本条款适用于用户与运营者之间，就运营者所提供之本服务（包括备忘录、公开笔记功能及其他附带功能）的使用。',
		'auth.terms.accountHeading': '第 2 条（账号）',
		'auth.terms.accountBody1':
			'用户应使用准确且最新的信息注册账号。账号的认证信息和通行密钥（passkey）应由用户自行负责管理，不得让第三方使用。通过用户账号进行的行为，视为用户本人的行为。',
		'auth.terms.accountBody2':
			'用户可随时通过设置页面或联系运营者删除账号。账号删除后的信息处理方式，依照隐私政策执行。',
		'auth.terms.contentHeading': '第 3 条（发布内容的权利）',
		'auth.terms.contentBody1':
			'用户在本服务中发布的备忘录、笔记及其他内容（以下称"发布内容"）的著作权及其他权利，均归用户所有。',
		'auth.terms.contentBody2':
			'用户仅在提供本服务（保存、显示、搜索、备份、生成嵌入向量等）所必需的范围内，授权运营者使用发布内容。',
		'auth.terms.contentBody3':
			'发布内容的公开设置（不公开／公开）应由用户自行负责。用户设为公开的发布内容，第三方可以浏览；用户声明并保证其发布内容不侵犯第三方的权利。',
		'auth.terms.prohibitedHeading': '第 4 条（禁止事项）',
		'auth.terms.prohibitedIntro': '用户在使用本服务时，不得有下列行为：',
		'auth.terms.prohibitedItem1': '违反法律法规或公序良俗的行为',
		'auth.terms.prohibitedItem2': '发送垃圾信息、骚扰，或其他妨碍他人使用本服务的行为',
		'auth.terms.prohibitedItem3': '侵害第三方或运营者的著作权、隐私或其他权利的行为',
		'auth.terms.prohibitedItem4': '未经授权访问本服务、对其施加过度负载，或其他妨碍运营的行为',
		'auth.terms.prohibitedItem5': '发送或传播恶意软件或其他有害程序的行为',
		'auth.terms.prohibitedItem6': '其他运营者合理认定为不当的行为',
		'auth.terms.changesHeading': '第 5 条（服务的变更与停止）',
		'auth.terms.changesBody1':
			'运营者可事先通知用户后变更本服务的内容或终止提供。但在紧急情况、维护或其他不得已的情况下，可不经事先通知停止本服务的全部或部分。',
		'auth.terms.changesBody2':
			'对于因本服务的变更、停止或终止而给用户造成的损害，除运营者存在故意或重大过失的情形外，运营者不承担责任。',
		'auth.terms.disclaimerHeading': '第 6 条（免责）',
		'auth.terms.disclaimerBody1':
			'本服务按现状提供。运营者不对本服务的完整性、准确性、实用性、特定目的的适用性、不侵害第三方权利、持续提供及数据保存作出任何明示或默示的保证。',
		'auth.terms.disclaimerBody2':
			'用户应自行负责备份其发布内容。对于因使用本服务而给用户造成的损害，除运营者存在故意或重大过失的情形外，运营者不承担责任。',
		'auth.terms.modificationHeading': '第 7 条（本条款的变更）',
		'auth.terms.modificationBody':
			'运营者认为必要时，可变更本条款。变更后的本条款自在本服务上公告或以其他适当方式告知之时起生效。用户在变更后继续使用本服务的，视为同意变更后的本条款。',
		'auth.terms.governingHeading': '第 8 条（适用法律与管辖）',
		'auth.terms.governingBody':
			'本条款以日本法律为准据法，并依日本法律进行解释。就本服务，运营者与用户之间发生争议时，以运营者所在地有管辖权的法院为第一审的专属协议管辖法院。',
		'auth.terms.contactHeading': '第 9 条（联系方式）',
		'auth.terms.contactBody': '如对本条款有任何疑问，请通过以下方式与我们联系。',
		'auth.privacy.title': '隐私政策 - Sazanami',
		'auth.privacy.description': 'Sazanami 的隐私政策。说明我们收集的信息及其使用目的。',
		'auth.privacy.heading': '隐私政策',
		'auth.privacy.effectiveDate': '制定日期：〔YYYY年MM月DD日〕（※公开前填写）',
		'auth.privacy.lastUpdated': '最后更新日期：〔YYYY年MM月DD日〕（※公开前填写）',
		'auth.privacy.intro':
			'本隐私政策规定了〔运营者名称〕（※公开前填写。以下称“运营者”）提供的笔记服务“Sazanami”（以下称“本服务”）如何收集、使用和管理用户的信息。',
		'auth.privacy.collectHeading': '1. 收集的信息',
		'auth.privacy.collectIntro': '运营方为提供本服务，会收集以下信息：',
		'auth.privacy.collectItem1':
			'注册账号或进行设置时由用户提供的信息，例如电子邮箱地址、用户 ID、显示名称、头像等',
		'auth.privacy.collectItem2':
			'使用 Google、Discord 等 OAuth 提供商登录时，由该提供商提供的个人资料信息（姓名、电子邮箱地址、头像等）',
		'auth.privacy.collectItem3': '用户在本服务发布的备忘录和笔记内容、公开设置、标签、链接等信息',
		'auth.privacy.collectItem4': 'IP 地址、User-Agent、访问时间、请求内容、错误日志等访问日志',
		'auth.privacy.collectItem5':
			'存储在 Cookie 及浏览器本地存储中的信息（语言区域设置、主题设置、会话等）',
		'auth.privacy.purposeHeading': '2. 使用目的',
		'auth.privacy.purposeIntro': '运营方会将收集到的信息用于以下目的：',
		'auth.privacy.purposeItem1': '提供本服务、进行身份验证及账号管理',
		'auth.privacy.purposeItem2':
			'提供本服务的各项功能，例如保存、显示、搜索发布内容，以及生成嵌入（向量）等',
		'auth.privacy.purposeItem3': '维护和改进本服务、排查故障，以及防止不当使用',
		'auth.privacy.purposeItem4': '向用户发送通知及回复咨询',
		'auth.privacy.purposeItem5': '遵守法律法规要求，以及处理违反条款的行为',
		'auth.privacy.providersHeading': '3. 受托方与外部服务',
		'auth.privacy.providersIntro':
			'为实现上述目的，运营方使用以下外部服务。这些服务可能会在必要范围内接收并存储用户的信息。',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — 本服务的运行环境及数据和文件的存储',
		'auth.privacy.providerItem2': 'Turso — 数据库存储',
		'auth.privacy.providerItem3': 'Plunk — 发送确认邮件、密码重置邮件等',
		'auth.privacy.providerItem4': 'OpenRouter — 为笔记搜索和关联生成嵌入（向量）',
		'auth.privacy.providerItem5':
			'Google / Discord 等 OAuth 提供商 — 选择使用这些服务登录时的身份验证',
		'auth.privacy.providerItem6':
			'Google Analytics（Google LLC）— 访问情况的统计分析（使用 Cookie）',
		'auth.privacy.thirdPartyHeading': '4. 向第三方提供',
		'auth.privacy.thirdPartyBody':
			'除依据法律法规、为保护他人生命、身体或财产而有必要且难以取得本人同意，或在必要范围内提供给前条所列受托方的情形外，运营方不会将用户的信息提供给第三方。',
		'auth.privacy.securityHeading': '5. 安全管理',
		'auth.privacy.securityBody':
			'运营方将采取必要且适当的措施，防止所收集信息的泄露、灭失或损毁，并保障其他安全管理。',
		'auth.privacy.retentionHeading': '6. 保存期限与删除',
		'auth.privacy.retentionBody1':
			'运营方将在达成使用目的所需期间内保存用户信息。用户可通过设置页面或联系运营方删除账号。账号删除后，除法律要求必须保存的信息外，运营方将在合理期限内删除与该账号相关的信息。',
		'auth.privacy.retentionBody2':
			'请注意，设为公开的投稿内容在删除或转为非公开之前，第三方均可查看。',
		'auth.privacy.requestsHeading': '7. 披露、更正、删除等请求',
		'auth.privacy.requestsBody':
			'用户可就运营方持有的本人个人信息，要求查阅、更正、补充、删除、停止使用或停止向第三方提供。请通过以下联系方式提出请求。运营方将在核实身份后，依照法律在合理期限内处理。',
		'auth.privacy.cookiesHeading': '8. Cookie 与本地存储',
		'auth.privacy.cookiesBody':
			'本服务使用 Cookie 和浏览器本地存储，用于记住语言与主题设置、维持登录会话并提升使用便利性。此外，本服务使用 Google Analytics 进行访问情况的统计分析，Google 会使用 Cookie 等标识符收集使用数据。用户可通过浏览器设置禁用这些功能，但届时本服务的部分功能可能无法使用。',
		'auth.privacy.changesHeading': '9. 本政策的修订',
		'auth.privacy.changesBody':
			'运营方可视需要变更本隐私政策。变更后的内容自在本服务上公布或以其他适当方式告知之时起生效。',
		'auth.privacy.contactHeading': '10. 联系我们',
		'auth.privacy.contactBody':
			'如对本隐私政策或个人信息的处理方式有任何疑问，请通过以下方式联系我们。',
		'auth.loginForm.loginFailed': '登录失败。',
		'auth.loginForm.registerFailed': '注册失败。',
		'auth.loginForm.registeredLoginPrompt': '注册完成。请使用你创建的 ID 和密码登录。',
		'auth.loginForm.confirmEmailSent': '已发送确认邮件。请点击邮件中的链接完成注册。',
		'auth.loginForm.emailNotVerified': '邮箱地址尚未完成验证。请打开确认邮件中的链接。',
		'auth.loginForm.resendVerification': '重新发送确认邮件',
		'auth.loginForm.verificationResent': '已重新发送确认邮件。请点击邮件中的链接完成注册。',
		'auth.loginForm.resendFailed': '重新发送确认邮件失败。',
		'auth.loginForm.displayNameLabel': '显示名称（省略时与 ID 相同）',
		'auth.loginForm.displayNamePlaceholder': '例如：小明',
		'auth.loginForm.emailOrIdLabel': '用户 ID 或邮箱地址',
		'auth.loginForm.emailOrIdPlaceholder': '用户 ID 或 email@example.com',
		'auth.loginForm.passwordLabel': '密码',
		'auth.loginForm.submitRegister': '注册',
		'auth.invite.hint': '目前为邀请制 Beta，新注册需要邀请码。',
		'auth.invite.codeLabel': '邀请码',
		'auth.invite.codePlaceholder': '例如：SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': '请输入邀请码。',
		'auth.invite.invalid': '邀请码无效，或已达到使用上限。',
		'auth.invite.redeemFailed': '邀请码验证失败，请稍后重试。',
		'auth.magicLink.nameRequired': '请输入用户名。',
		'auth.magicLink.nameLabel': '名称',
		'auth.magicLink.emailLabel': '邮箱',
		'auth.magicLink.sent': '邮件已发送，请通过邮件中的链接登录。',
		'auth.magicLink.submitLogin': '发送邮件并登录',
		'auth.magicLink.submitRegister': '发送邮件并注册',
		'auth.otp.title': '使用一次性验证码登录',
		'auth.otp.description': '系统会将 6 位验证码发送到您注册的电子邮箱。',
		'auth.otp.emailLabel': '电子邮箱',
		'auth.otp.emailRequired': '请输入电子邮箱地址。',
		'auth.otp.sendCode': '发送验证码',
		'auth.otp.sent': '已发送验证码，请输入邮件中的 6 位验证码。',
		'auth.otp.codeLabel': '6 位验证码',
		'auth.otp.codeRequired': '请输入 6 位验证码。',
		'auth.otp.submit': '登录',
		'auth.otp.resend': '重新发送验证码',
		'auth.otp.back': '更改电子邮箱',
		'auth.otp.invalid': '验证码不正确或已过期。',
		'auth.otp.sendFailed': '无法发送验证码。',
		'auth.forgot.title': '忘记密码',
		'auth.forgot.emailLabel': '邮箱',
		'auth.forgot.failed': '密码重置邮件发送失败。',
		'auth.forgot.sent': '已发送密码重置邮件。',
		'auth.forgot.submit': '发送重置邮件',
		'auth.publicNote.notFound': '未找到笔记',
		'auth.publicNote.updated': '更新：',
		'auth.publicNote.linkedNotes': '此笔记的链接',
		'auth.publicNote.backlinks': '反向链接',
		'auth.publicNote.twoHop': '两跳链接',
		'auth.publicNote.sameAuthor': '该作者的其他笔记',
		'auth.publicNote.otherAuthors': '其他人的相关笔记',
		'auth.publicNote.authorHeading': '关于作者',
		'auth.profile.userNotFound': '未找到用户',
		'auth.profile.editProfile': '编辑个人资料',
		'auth.profile.noBio': '还没有个人简介。',
		'auth.profile.yourNotes': '你的笔记',
		'auth.profile.publicNotes': '公开笔记',
		'auth.profile.noteCount': '{count} 条',
		'auth.profile.noPublicNotesOwner': '你还没有公开的笔记',
		'auth.profile.noPublicNotesVisitor': '没有公开的笔记',
		'auth.profile.noPublicNotesOwnerHint': '将笔记移至 Box 并设为“公开”，就会显示在这里。',
		'auth.profile.noPublicNotesVisitorHint': '该用户尚未公开任何笔记。',
		'auth.profile.openBox': '打开 Box',
		'auth.profileEdit.title': '编辑个人资料 - Sazanami',
		'auth.profileEdit.heading': '编辑个人资料',
		'auth.profileEdit.cancel': '取消',
		'auth.profileEdit.imageLabel': '个人资料图片',
		'auth.profileEdit.imageAlt': '个人资料预览',
		'auth.profileEdit.displayNameLabel': '显示名称',
		'auth.profileEdit.displayNamePlaceholder': '输入显示名称',
		'auth.profileEdit.usernameLabel': '用户名 (@)',
		'auth.profileEdit.usernameHint': '将用于你的个人资料链接',
		'auth.profileEdit.usernamePatternTitle': '仅可使用半角字母、数字、下划线和连字符',
		'auth.profileEdit.usernameNote': '※ 未设置时，链接将使用系统 ID',
		'auth.profileEdit.bioLabel': '个人简介',
		'auth.profileEdit.bioPlaceholder': '介绍一下你自己吧...',
		'auth.profileEdit.saving': '保存中...',
		'auth.profileEdit.save': '保存',
		'auth.readerShell.appAria': '返回应用',
		'auth.readerShell.appLabel': '前往应用',
		'auth.readerShell.authorFallback': '作者',
		'auth.readerShell.authorProfileAria': '查看 {name} 的个人资料',
		'auth.readerShell.footer': 'Sazanami — 记录思绪的每一道涟漪',
		'auth.profileEdit.errorNameRequired': '请输入名称',
		'auth.profileEdit.errorUsernameInvalid': '用户名只能包含字母、数字、下划线和连字符',
		'auth.profileEdit.errorUsernameTaken': '该用户名已被占用',
		'auth.profileEdit.errorUpdateFailed': '个人资料更新失败'
	},
	es: {
		'auth.common.login': 'Iniciar sesión',
		'auth.common.register': 'Crear cuenta',
		'auth.common.untitled': 'Nota sin título',
		'auth.common.emptyBody': 'Sin contenido.',
		'auth.common.unexpectedError': 'Se ha producido un error inesperado.',
		'auth.common.emailRequired': 'Introduce tu dirección de correo electrónico.',
		'auth.common.homeAria': 'Volver al inicio de Sazanami',
		'auth.landing.title': 'Sazanami | Notas simples al estilo Notion, con enlaces',
		'auth.landing.description':
			'Una app de notas sencilla al estilo Notion, con los enlaces como protagonistas. Los enlaces wiki, backlinks, etiquetas y búsqueda conectan y hacen crecer todo lo que escribes.',
		'auth.landing.heroTitleBefore': 'Captura cada ',
		'auth.landing.heroTitleAccent': 'onda',
		'auth.landing.heroTitleAfter': ' de tus pensamientos',
		'auth.landing.heroSubtitle':
			'Una app de notas sencilla al estilo Notion, centrada en los enlaces. Los enlaces wiki y los backlinks conectan tus notas, y las etiquetas y la búsqueda las mantienen a mano.',
		'auth.landing.startFree': 'Empieza gratis',
		'auth.landing.featuresHeading': 'Sencilla, con enlaces potentes',
		'auth.landing.featureLinksTitle': 'Conectado por enlaces',
		'auth.landing.featureLinksBody':
			'Escribe [[Título de la nota]] para crear un enlace wiki. Los backlinks y los enlaces de dos saltos muestran notas relacionadas automáticamente.',
		'auth.landing.featureEditorTitle': 'Escribe como en Notion',
		'auth.landing.featureEditorBody':
			'Inserta títulos, listas, listas de tareas, tablas, código y citas desde el menú de barra. Pega una URL y se convierte en una tarjeta de marcador.',
		'auth.landing.featureTagsTitle': 'Organiza con etiquetas',
		'auth.landing.featureTagsBody':
			'Etiqueta tus notas y fija las etiquetas que más usas. Organiza todo lo que escribes a tu manera.',
		'auth.landing.featureSearchTitle': 'Búsqueda potente',
		'auth.landing.featureSearchBody':
			'Además de la búsqueda por palabras clave, puedes buscar por significado. Encuentra al instante lo que necesitas entre tus notas.',
		'auth.landing.faqHeading': 'Preguntas frecuentes',
		'auth.landing.faqIntro': 'Respuestas a las preguntas más comunes sobre Sazanami.',
		'auth.landing.faqFreeQ': '¿Sazanami es gratis?',
		'auth.landing.faqFreeA':
			'Sí. Puedes empezar gratis con tu correo electrónico, una cuenta de Google o Discord, o una passkey, sin tarjeta de crédito.',
		'auth.landing.faqMarkdownQ': '¿Cómo se escriben las notas?',
		'auth.landing.faqMarkdownA':
			'Puedes insertar encabezados, listas, listas de tareas, tablas, bloques de código, imágenes y fórmulas desde el comando de barra. También se admiten [[enlaces wiki]] e ![[incrustaciones de notas]].',
		'auth.landing.faqCompareQ': '¿En qué se diferencia de Scrapbox u Obsidian?',
		'auth.landing.faqCompareA':
			'Sazanami es una app de notas sencilla, tipo Notion, con enlaces potentes. Incluye [[enlaces wiki]], backlinks, exploración de enlaces de 1 y 2 saltos e ![[incrustaciones]], y funciona en el navegador tanto en móvil como en PC. Puedes importar datos de Cosense (Scrapbox), Obsidian y Notion para seguir con tus notas actuales.',
		'auth.landing.faqPublicQ': '¿Puedo publicar mis notas?',
		'auth.landing.faqPublicA':
			'Sí. Si marcas una nota como pública y la mueves a Box, aparecerá en su propia página pública y en tu perfil, visible sin iniciar sesión. Solo se muestran las notas públicas que están en Box; los borradores de Inbox y las notas privadas permanecen ocultos.',
		'auth.landing.faqAiQ': '¿Puedo hacer que una IA lea mis notas?',
		'auth.landing.faqAiA':
			'Sí. Hay una API v1 pública y un servidor MCP que permiten a la IA y a scripts buscar, leer, crear y actualizar notas. Genera un token de API (read / write) en Ajustes y añádelo a un cliente MCP como Hermes o Claude Desktop. Incluye 11 herramientas, entre ellas búsqueda por palabras clave y semántica, consulta de enlaces y actualización del alt de imágenes. La referencia de la API está publicada en /docs.',
		'auth.landing.faqExportQ': '¿Puedo exportar mis datos?',
		'auth.landing.faqExportA':
			'Sí. En Importar y exportar de Ajustes puedes descargar una copia de seguridad JSON en formato Sazanami o en formato Obsidian (un ZIP con los .md e imágenes en _attachments/). El JSON de Sazanami se puede reimportar para restaurar tus datos, y los archivos en formato Obsidian también se pueden importar en Sazanami. Los endpoints export / import de la API v1 también están disponibles.',
		'auth.landing.ctaHeading': 'Empieza a escribir tus notas hoy',
		'auth.landing.ctaButton': 'Regístrate ahora',
		'auth.landing.aboutLink': 'Acerca de Sazanami',
		'auth.landing.copyright': '© 2024 Sazanami. Todos los derechos reservados.',
		'auth.login.title': 'Iniciar sesión - Sazanami',
		'auth.login.description': 'Inicia sesión en Sazanami o crea una cuenta nueva.',
		'auth.login.invalidLink': 'Este enlace no es válido.',
		'auth.login.signInFailed': 'No se pudo iniciar sesión.',
		'auth.login.passkeyFailed': 'No se pudo iniciar sesión con la passkey.',
		'auth.login.passkeyLogin': 'Iniciar sesión con passkey',
		'auth.login.magicLinkLogin': 'Iniciar sesión con enlace mágico',
		'auth.login.otpLogin': 'Iniciar sesión con código de un solo uso',
		'auth.login.magicLinkRegister': 'Registrarse con enlace mágico',
		'auth.login.googleLogin': 'Iniciar sesión con Google',
		'auth.login.googleRegister': 'Registrarse con Google',
		'auth.login.discordLogin': 'Iniciar sesión con Discord',
		'auth.login.discordRegister': 'Registrarse con Discord',
		'auth.login.passwordLogin': 'Iniciar sesión con ID y contraseña',
		'auth.login.passwordRegister': 'Registrarse con ID y contraseña',
		'auth.login.signupRequired': 'Si es tu primera vez, continúa desde la pestaña «Registrarse».',
		'auth.turnstile.required': 'Completa la verificación.',
		'auth.turnstile.failed': 'La verificación falló. Inténtalo de nuevo.',
		'auth.twoFactor.title': 'Autenticación de dos factores',
		'auth.twoFactor.totpDescription':
			'Introduce el código de 6 dígitos que aparece en tu aplicación de autenticación (como Google Authenticator).',
		'auth.twoFactor.backupDescription': 'Introduce uno de los códigos de respaldo que guardaste.',
		'auth.twoFactor.codeLabel': 'Código de verificación',
		'auth.twoFactor.backupCodeLabel': 'Código de respaldo',
		'auth.twoFactor.backupPlaceholder': 'Introduce el código de respaldo',
		'auth.twoFactor.submit': 'Verificar e iniciar sesión',
		'auth.twoFactor.useBackup': 'Usar un código de respaldo',
		'auth.twoFactor.useTotp': 'Usar una aplicación de autenticación',
		'auth.twoFactor.backToLogin': 'Volver al inicio de sesión',
		'auth.twoFactor.failed': 'La verificación falló.',
		'auth.reset.title': 'Restablecer contraseña - Sazanami',
		'auth.reset.heading': 'Restablecer contraseña',
		'auth.reset.passwordMismatch': 'Las contraseñas no coinciden.',
		'auth.reset.invalidToken': 'Este token no es válido.',
		'auth.reset.failed': 'No se pudo restablecer la contraseña.',
		'auth.reset.success':
			'Tu contraseña se ha restablecido. Serás redirigido a la página de inicio de sesión en 5 segundos.',
		'auth.reset.invalidAccess': 'Acceso no válido. No se encontró el token.',
		'auth.reset.newPassword': 'Nueva contraseña',
		'auth.reset.confirmPassword': 'Confirmar nueva contraseña',
		'auth.reset.submit': 'Actualizar contraseña',
		'auth.reset.showPassword': 'Mostrar contraseña',
		'auth.reset.back': 'Volver',
		'auth.about.title': 'Acerca de Sazanami - Sazanami',
		'auth.about.description':
			'Sazanami es una aplicación de notas cuyo concepto principal es un Scrapbox en el que puedes escribir en Markdown.',
		'auth.about.heading': 'Acerca de Sazanami',
		'auth.about.tagline': 'Captura cada onda de tus pensamientos.',
		'auth.about.whatIsHeading': '¿Qué es Sazanami?',
		'auth.about.whatIsBefore':
			'Sazanami es una aplicación de notas cuyo concepto principal es un Scrapbox en el que puedes escribir en Markdown. Anota rápidamente tus ideas en la línea de tiempo y conecta las notas con',
		'auth.about.whatIsLink': '[[enlaces wiki]]',
		'auth.about.whatIsAfter': 'para recuperarlas en cualquier momento desde Box o la búsqueda.',
		'auth.about.markdownNote':
			'Las notas se guardan tal cual en Markdown, así que lo que escribes nunca queda atado a un servicio concreto.',
		'auth.about.gitlabDescription':
			'El desarrollo se lleva a cabo en GitLab. Consulta el código fuente o envía informes de errores y sugerencias de funciones desde aquí.',
		'auth.about.gitlabProjectLabel': 'Proyecto de GitLab',
		'auth.about.gitlabProjectNote': 'Consulta el código fuente y el historial de desarrollo',
		'auth.about.gitlabIssuesLabel': 'Elementos de trabajo (lista de Issues)',
		'auth.about.gitlabIssuesNote':
			'Consulta el estado de los informes de errores y las sugerencias',
		'auth.about.gitlabNewIssueLabel': 'Crear un nuevo Issue',
		'auth.about.gitlabNewIssueNote': 'Envía un informe de errores o una sugerencia de función',
		'auth.about.termsHeading': 'Términos de servicio y privacidad',
		'auth.about.termsBody':
			'Términos del Servicio y Política de Privacidad de Sazanami. Revísalos antes de usar el Servicio.',
		'auth.about.termsLinkNote': 'Consulta las condiciones de uso del Servicio',
		'auth.about.privacyLinkNote': 'Consulta cómo tratamos tu información',
		'auth.consent.notice':
			'Al registrarte, aceptas los Términos del Servicio y la Política de Privacidad.',
		'auth.legal.backToAbout': 'Acerca de Sazanami',
		'auth.legal.operatorLine':
			'Operador: [Nombre del operador] (por completar antes de la publicación)',
		'auth.legal.contactLine':
			'Contacto: [Correo electrónico de contacto] (por completar antes de la publicación)',
		'auth.terms.title': 'Términos del Servicio - Sazanami',
		'auth.terms.description':
			'Términos del Servicio de Sazanami, donde se establecen las condiciones de uso del Servicio.',
		'auth.terms.heading': 'Términos del Servicio',
		'auth.terms.effectiveDate':
			'Fecha de entrada en vigor: [YYYY-MM-DD] (por completar antes de la publicación)',
		'auth.terms.lastUpdated':
			'Última actualización: [YYYY-MM-DD] (por completar antes de la publicación)',
		'auth.terms.intro':
			'Estos Términos del Servicio (en adelante, los "Términos") establecen las condiciones de uso de "Sazanami" (en adelante, el "Servicio"), un servicio de memorandos y notas proporcionado por [Nombre del operador] (por completar antes de la publicación) (en adelante, el "Operador"). Al usar el Servicio, aceptas estos Términos.',
		'auth.terms.scopeHeading': 'Artículo 1 (Ámbito de aplicación)',
		'auth.terms.scopeBody':
			'Estos Términos se aplican entre el Operador y cada usuario en relación con el uso del Servicio, incluidas sus funciones de memorandos y notas públicas y cualquier función relacionada.',
		'auth.terms.accountHeading': 'Artículo 2 (Cuentas)',
		'auth.terms.accountBody1':
			'Debes registrar tu cuenta con información precisa y actualizada. Eres responsable de gestionar tus credenciales y claves de acceso (passkeys), y no debes permitir que terceros las utilicen. Las acciones realizadas a través de tu cuenta se consideran propias.',
		'auth.terms.accountBody2':
			'Puedes eliminar tu cuenta en cualquier momento desde la pantalla de ajustes o contactando con el Operador. El tratamiento de la información tras la eliminación de la cuenta se rige por la Política de Privacidad.',
		'auth.terms.contentHeading': 'Artículo 3 (Derechos sobre el contenido publicado)',
		'auth.terms.contentBody1':
			'El usuario conserva todos los derechos de autor y demás derechos sobre los memorandos, notas y otros contenidos que publique en el Servicio (en adelante, el "Contenido publicado").',
		'auth.terms.contentBody2':
			'El usuario autoriza al Operador a utilizar el Contenido publicado únicamente en la medida necesaria para prestar el Servicio (almacenamiento, visualización, búsqueda, copias de seguridad, generación de embeddings y funciones similares).',
		'auth.terms.contentBody3':
			'El usuario es el único responsable de la configuración de visibilidad (privada o pública) de su Contenido publicado. El Contenido publicado que el usuario haga público podrá ser visto por terceros, y el usuario declara y garantiza que su Contenido publicado no infringe derechos de terceros.',
		'auth.terms.prohibitedHeading': 'Artículo 4 (Conductas prohibidas)',
		'auth.terms.prohibitedIntro':
			'Al usar el Servicio, el usuario no deberá incurrir en ninguna de las siguientes conductas:',
		'auth.terms.prohibitedItem1':
			'Infringir las leyes, la normativa o el orden público y las buenas costumbres',
		'auth.terms.prohibitedItem2':
			'Enviar spam, acosar o interferir de cualquier otro modo en el uso del Servicio por parte de otros',
		'auth.terms.prohibitedItem3':
			'Infringir los derechos de autor, la privacidad u otros derechos de terceros o del Operador',
		'auth.terms.prohibitedItem4':
			'Acceder al Servicio sin autorización, sobrecargarlo o interferir de cualquier otro modo en su funcionamiento',
		'auth.terms.prohibitedItem5': 'Transmitir o distribuir malware u otros programas dañinos',
		'auth.terms.prohibitedItem6':
			'Cualquier otra conducta que el Operador considere razonablemente inapropiada',
		'auth.terms.changesHeading': 'Artículo 5 (Cambios y suspensión del Servicio)',
		'auth.terms.changesBody1':
			'El Operador podrá modificar el contenido del Servicio o dejar de prestarlo tras notificarlo previamente a los usuarios. No obstante, en casos de emergencia, mantenimiento u otras circunstancias inevitables, el Operador podrá suspender todo o parte del Servicio sin previo aviso.',
		'auth.terms.changesBody2':
			'El Operador no será responsable de los daños que sufran los usuarios como consecuencia de cualquier cambio, suspensión o terminación del Servicio, salvo en casos de dolo o negligencia grave.',
		'auth.terms.disclaimerHeading': 'Artículo 6 (Exención de responsabilidad)',
		'auth.terms.disclaimerBody1':
			'El Servicio se proporciona «tal cual». El Operador no ofrece ninguna garantía, expresa o implícita, sobre la integridad, exactitud, utilidad, idoneidad para un fin concreto, no infracción de derechos de terceros, disponibilidad continua o conservación de los datos.',
		'auth.terms.disclaimerBody2':
			'El usuario es responsable de realizar copias de seguridad de su propio Contenido. El Operador no será responsable de los daños derivados del uso del Servicio, salvo en casos de dolo o negligencia grave.',
		'auth.terms.modificationHeading': 'Artículo 7 (Cambios en estas Condiciones)',
		'auth.terms.modificationBody':
			'El Operador podrá modificar estas Condiciones cuando lo considere necesario. Las Condiciones modificadas entrarán en vigor en el momento en que se anuncien en el Servicio o por cualquier otro medio adecuado. Si el usuario sigue utilizando el Servicio tras la modificación, se entenderá que acepta las Condiciones modificadas.',
		'auth.terms.governingHeading': 'Artículo 8 (Ley aplicable y jurisdicción)',
		'auth.terms.governingBody':
			'Estas Condiciones se regirán e interpretarán de conformidad con las leyes de Japón. Cualquier controversia que surja entre el Operador y un usuario en relación con el Servicio se someterá a la jurisdicción exclusiva del tribunal competente en la ubicación del Operador, como tribunal de primera instancia.',
		'auth.terms.contactHeading': 'Artículo 9 (Contacto)',
		'auth.terms.contactBody':
			'Si tiene alguna pregunta sobre estas Condiciones, póngase en contacto con nosotros en:',
		'auth.privacy.title': 'Política de Privacidad - Sazanami',
		'auth.privacy.description':
			'La Política de Privacidad de Sazanami, en la que se describe la información que recopilamos y cómo la utilizamos.',
		'auth.privacy.heading': 'Política de Privacidad',
		'auth.privacy.effectiveDate':
			'Fecha de entrada en vigor: [YYYY-MM-DD] (rellenar antes de la publicación)',
		'auth.privacy.lastUpdated':
			'Última actualización: [YYYY-MM-DD] (rellenar antes de la publicación)',
		'auth.privacy.intro':
			'Esta Política de Privacidad describe cómo [nombre del Operador] (rellenar antes de la publicación) (en adelante, el «Operador») recopila, utiliza y gestiona la información de los usuarios en «Sazanami» (en adelante, el «Servicio»), un servicio de notas y apuntes.',
		'auth.privacy.collectHeading': '1. Información que recopilamos',
		'auth.privacy.collectIntro':
			'Para prestar el Servicio, el Operador recopila la siguiente información:',
		'auth.privacy.collectItem1':
			'Información que proporcionas al registrar o configurar tu cuenta, como la dirección de correo electrónico, el ID de usuario, el nombre visible y la imagen de perfil',
		'auth.privacy.collectItem2':
			'Información de perfil (nombre, dirección de correo electrónico, imagen de perfil, etc.) que proporcionan proveedores de OAuth como Google o Discord cuando inicias sesión con ellos',
		'auth.privacy.collectItem3':
			'El contenido de los memos y notas que publicas en el Servicio, junto con la configuración de visibilidad, las etiquetas, los enlaces y datos similares',
		'auth.privacy.collectItem4':
			'Registros de acceso como la dirección IP, el User-Agent, la fecha y hora de acceso, los detalles de la solicitud y los registros de errores',
		'auth.privacy.collectItem5':
			'Información almacenada en cookies y en el almacenamiento local del navegador (ajustes de idioma, ajustes de tema, sesión, etc.)',
		'auth.privacy.purposeHeading': '2. Cómo usamos la información',
		'auth.privacy.purposeIntro':
			'El Operador utiliza la información recopilada para los siguientes fines:',
		'auth.privacy.purposeItem1':
			'Prestar el Servicio, autenticar a los usuarios y gestionar las cuentas',
		'auth.privacy.purposeItem2':
			'Proporcionar las funciones del Servicio, como almacenar, mostrar y buscar el contenido publicado y generar embeddings (vectores)',
		'auth.privacy.purposeItem3':
			'Mantener y mejorar el Servicio, investigar errores y prevenir usos indebidos',
		'auth.privacy.purposeItem4': 'Enviar notificaciones a los usuarios y responder a sus consultas',
		'auth.privacy.purposeItem5':
			'Cumplir con las leyes y normativas, y responder a los incumplimientos de los Términos',
		'auth.privacy.providersHeading': '3. Proveedores y servicios externos',
		'auth.privacy.providersIntro':
			'Para lograr los fines descritos anteriormente, el Operador utiliza los siguientes servicios externos. La información del usuario puede transmitirse y almacenarse en estos servicios en la medida necesaria.',
		'auth.privacy.providerItem1':
			'Cloudflare Workers / Cloudflare R2 — entorno de ejecución del Servicio y almacenamiento de datos y archivos',
		'auth.privacy.providerItem2': 'Turso — almacenamiento de la base de datos',
		'auth.privacy.providerItem3':
			'Plunk — envío de correos como los de confirmación y restablecimiento de contraseña',
		'auth.privacy.providerItem4':
			'OpenRouter — generación de embeddings (vectores) para la búsqueda y vinculación de notas',
		'auth.privacy.providerItem5':
			'Proveedores de OAuth como Google o Discord — autenticación cuando eliges iniciar sesión con ellos',
		'auth.privacy.providerItem6':
			'Google Analytics (Google LLC) — análisis estadístico de las visitas (mediante cookies)',
		'auth.privacy.thirdPartyHeading': '4. Comunicación a terceros',
		'auth.privacy.thirdPartyBody':
			'El Operador no comunicará la información del usuario a terceros, salvo cuando lo exija la ley, cuando sea necesario para proteger la vida, la integridad física o el patrimonio de una persona y resulte difícil obtener el consentimiento del interesado, o cuando se proporcione a los proveedores indicados en la sección anterior en la medida necesaria.',
		'auth.privacy.securityHeading': '5. Seguridad',
		'auth.privacy.securityBody':
			'El Operador adopta las medidas necesarias y adecuadas para prevenir la fuga, pérdida o daño de la información recopilada y para gestionarla de forma segura.',
		'auth.privacy.retentionHeading': '6. Conservación y eliminación',
		'auth.privacy.retentionBody1':
			'El Operador conserva la información del usuario durante el periodo necesario para cumplir con las finalidades de uso. Puedes eliminar tu cuenta desde la pantalla de ajustes o contactando con el Operador. Cuando se elimina una cuenta, el Operador borrará la información asociada a ella en un plazo razonable, salvo aquella que deba conservarse por ley.',
		'auth.privacy.retentionBody2':
			'Ten en cuenta que el contenido publicado con visibilidad pública puede ser visto por terceros hasta que se elimine o se haga privado.',
		'auth.privacy.requestsHeading': '7. Solicitudes de acceso, rectificación y supresión',
		'auth.privacy.requestsBody':
			'Puedes solicitar el acceso, la rectificación, la adición, la supresión, la suspensión del uso o la suspensión de la cesión a terceros de tu información personal en poder del Operador. Envía tu solicitud a la dirección indicada a continuación. El Operador verificará tu identidad y responderá en un plazo razonable conforme a la legislación aplicable.',
		'auth.privacy.cookiesHeading': '8. Cookies y almacenamiento local',
		'auth.privacy.cookiesBody':
			'El Servicio utiliza cookies y el almacenamiento local del navegador para recordar la configuración de idioma y tema, mantener las sesiones iniciadas y mejorar la usabilidad. El Servicio también utiliza Google Analytics para analizar las tendencias de acceso, y Google recopila datos de uso mediante identificadores como las cookies. Puedes desactivarlas en la configuración de tu navegador, pero en ese caso algunas funciones del Servicio podrían no estar disponibles.',
		'auth.privacy.changesHeading': '9. Cambios en esta Política',
		'auth.privacy.changesBody':
			'El Operador podrá modificar esta Política de Privacidad cuando sea necesario. El contenido actualizado se aplicará desde el momento en que se anuncie en el Servicio o por otros medios apropiados.',
		'auth.privacy.contactHeading': '10. Contacto',
		'auth.privacy.contactBody':
			'Si tienes alguna consulta sobre esta Política de Privacidad o el tratamiento de la información personal, ponte en contacto con nosotros en:',
		'auth.loginForm.loginFailed': 'No se pudo iniciar sesión.',
		'auth.loginForm.registerFailed': 'No se pudo crear la cuenta.',
		'auth.loginForm.registeredLoginPrompt':
			'Registro completado. Inicia sesión con el ID y la contraseña que creaste.',
		'auth.loginForm.confirmEmailSent':
			'Se ha enviado un correo de confirmación. Haz clic en el enlace del correo para completar el registro.',
		'auth.loginForm.emailNotVerified':
			'Tu dirección de correo aún no está verificada. Abre el enlace del correo de confirmación.',
		'auth.loginForm.resendVerification': 'Reenviar correo de confirmación',
		'auth.loginForm.verificationResent':
			'Se ha reenviado el correo de confirmación. Haz clic en el enlace del correo para completar el registro.',
		'auth.loginForm.resendFailed': 'No se pudo reenviar el correo de confirmación.',
		'auth.loginForm.displayNameLabel': 'Nombre visible (por defecto, tu ID)',
		'auth.loginForm.displayNamePlaceholder': 'p. ej., Ana',
		'auth.loginForm.emailOrIdLabel': 'ID de usuario o correo electrónico',
		'auth.loginForm.emailOrIdPlaceholder': 'ID de usuario o email@example.com',
		'auth.loginForm.passwordLabel': 'Contraseña',
		'auth.loginForm.submitRegister': 'Crear cuenta',
		'auth.invite.hint':
			'Sazanami está actualmente en beta solo por invitación. Se necesita un código de invitación para registrarse.',
		'auth.invite.codeLabel': 'Código de invitación',
		'auth.invite.codePlaceholder': 'p. ej.: SZNM-ABCD-EFGH-JKLM',
		'auth.invite.codeRequired': 'Introduce un código de invitación.',
		'auth.invite.invalid': 'El código de invitación no es válido o ha alcanzado su límite de uso.',
		'auth.invite.redeemFailed':
			'No se pudo verificar el código de invitación. Inténtalo de nuevo más tarde.',
		'auth.magicLink.nameRequired': 'Introduce un nombre de usuario.',
		'auth.magicLink.nameLabel': 'Nombre',
		'auth.magicLink.emailLabel': 'Correo electrónico',
		'auth.magicLink.sent': 'Correo enviado. Inicia sesión con el enlace del correo.',
		'auth.magicLink.submitLogin': 'Enviar correo e iniciar sesión',
		'auth.magicLink.submitRegister': 'Enviar correo y crear cuenta',
		'auth.otp.title': 'Iniciar sesión con código de un solo uso',
		'auth.otp.description': 'Enviaremos un código de 6 dígitos a tu correo registrado.',
		'auth.otp.emailLabel': 'Correo electrónico',
		'auth.otp.emailRequired': 'Introduce tu correo electrónico.',
		'auth.otp.sendCode': 'Enviar código',
		'auth.otp.sent': 'Código enviado. Introduce el código de 6 dígitos del correo.',
		'auth.otp.codeLabel': 'Código de 6 dígitos',
		'auth.otp.codeRequired': 'Introduce el código de 6 dígitos.',
		'auth.otp.submit': 'Iniciar sesión',
		'auth.otp.resend': 'Reenviar código',
		'auth.otp.back': 'Cambiar correo',
		'auth.otp.invalid': 'El código es incorrecto o ha caducado.',
		'auth.otp.sendFailed': 'No se pudo enviar el código.',
		'auth.forgot.title': '¿Olvidaste tu contraseña?',
		'auth.forgot.emailLabel': 'Correo electrónico',
		'auth.forgot.failed': 'No se pudo enviar el correo de restablecimiento de contraseña.',
		'auth.forgot.sent': 'Se ha enviado un correo para restablecer la contraseña.',
		'auth.forgot.submit': 'Enviar correo de restablecimiento',
		'auth.publicNote.notFound': 'Nota no encontrada',
		'auth.publicNote.updated': 'Actualizado:',
		'auth.publicNote.linkedNotes': 'Enlaces desde esta nota',
		'auth.publicNote.backlinks': 'Enlaces entrantes',
		'auth.publicNote.twoHop': 'Enlaces de 2 saltos',
		'auth.publicNote.sameAuthor': 'Más de este autor',
		'auth.publicNote.otherAuthors': 'Notas relacionadas de otros',
		'auth.publicNote.authorHeading': 'Sobre el autor',
		'auth.profile.userNotFound': 'Usuario no encontrado',
		'auth.profile.editProfile': 'Editar perfil',
		'auth.profile.noBio': 'Aún no hay biografía.',
		'auth.profile.yourNotes': 'Tus notas',
		'auth.profile.publicNotes': 'Notas públicas',
		'auth.profile.noteCount': '{count} notas',
		'auth.profile.noPublicNotesOwner': 'Aún no tienes notas públicas',
		'auth.profile.noPublicNotesVisitor': 'No hay notas públicas',
		'auth.profile.noPublicNotesOwnerHint':
			'Mueve una nota a Box y márcala como pública para que aparezca aquí.',
		'auth.profile.noPublicNotesVisitorHint': 'Este usuario aún no ha publicado ninguna nota.',
		'auth.profile.openBox': 'Abrir Box',
		'auth.profileEdit.title': 'Editar perfil - Sazanami',
		'auth.profileEdit.heading': 'Editar perfil',
		'auth.profileEdit.cancel': 'Cancelar',
		'auth.profileEdit.imageLabel': 'Imagen de perfil',
		'auth.profileEdit.imageAlt': 'Vista previa del perfil',
		'auth.profileEdit.displayNameLabel': 'Nombre visible',
		'auth.profileEdit.displayNamePlaceholder': 'Introduce un nombre visible',
		'auth.profileEdit.usernameLabel': 'Nombre de usuario (@)',
		'auth.profileEdit.usernameHint': 'Se usará en la URL de tu perfil',
		'auth.profileEdit.usernamePatternTitle':
			'Solo se permiten letras, números, guiones bajos y guiones',
		'auth.profileEdit.usernameNote':
			'* Si lo dejas en blanco, la URL de tu perfil usará el ID del sistema',
		'auth.profileEdit.bioLabel': 'Biografía',
		'auth.profileEdit.bioPlaceholder': 'Cuéntanos un poco sobre ti...',
		'auth.profileEdit.saving': 'Guardando...',
		'auth.profileEdit.save': 'Guardar',
		'auth.readerShell.appAria': 'Volver a la aplicación',
		'auth.readerShell.appLabel': 'Ir a la app',
		'auth.readerShell.authorFallback': 'Autor',
		'auth.readerShell.authorProfileAria': 'Ver el perfil de {name}',
		'auth.readerShell.footer': 'Sazanami — Captura cada onda de tus pensamientos',
		'auth.profileEdit.errorNameRequired': 'El nombre es obligatorio',
		'auth.profileEdit.errorUsernameInvalid':
			'El nombre de usuario solo puede contener letras, números, guiones bajos y guiones',
		'auth.profileEdit.errorUsernameTaken': 'Este nombre de usuario ya está en uso',
		'auth.profileEdit.errorUpdateFailed': 'No se pudo actualizar el perfil'
	}
};
