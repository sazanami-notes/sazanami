// OGP画像（タイトル入り）の純粋レイアウト。
// satori に渡す要素ツリーを組み立てるだけ。フォント読み込み・PNG変換は
// $lib/server/og-image が担う（ここに $env / バインディング依存を置かない）。

export const OGP_IMAGE_WIDTH = 1200;
export const OGP_IMAGE_HEIGHT = 630;

/** OGP画像のロゴに使うメインアイコン（static/ 直下）。 */
export const OGP_ICON_PATH = '/sazanami-icon-H185-dark-512x512.png';

/** 画像に焼くタイトルの最大文字数（これを超えたら … で丸める） */
export const OGP_IMAGE_TITLE_MAX = 60;
/** 画像に焼く説明文の最大文字数 */
export const OGP_IMAGE_DESCRIPTION_MAX = 100;
/** 画像に焼く著者名の最大文字数 */
export const OGP_IMAGE_AUTHOR_MAX = 40;

/** 既定画像と同じブランド色（ogp-default.png の実測色） */
export const OGP_IMAGE_COLORS = {
	bg: '#f2f9f7',
	teal: '#00504c',
	title: '#1f2a29',
	description: '#5a6b68',
	muted: '#8a9a96'
} as const;

/** 改行・連続空白を潰して1行にし、maxLength 文字で丸める（コードポイント単位）。 */
export function normalizeOgImageText(text: string | null | undefined, maxLength: number): string {
	const normalized = (text ?? '').replace(/\s+/g, ' ').trim();
	if (!normalized) return '';
	const chars = Array.from(normalized);
	if (chars.length <= maxLength) return normalized;
	return `${chars.slice(0, Math.max(0, maxLength - 1)).join('')}…`;
}

/** satori が受け取る要素（ReactNode 相当のプレーンオブジェクト） */
export type OgImageElement = {
	type: string;
	props: {
		style?: Record<string, string | number>;
		children?: OgImageElement | OgImageElement[] | string;
		src?: string;
		width?: number;
		height?: number;
		alt?: string;
	};
};

export interface OgImageInput {
	title: string;
	description?: string | null;
	author?: string | null;
	siteName?: string;
}

/**
 * タイトル入りのOGPカード要素ツリー。
 * レイアウトは既定画像（ogp-default.png）のブランドに寄せる:
 * 薄いミント背景・メインアイコン＋濃ティールのサイト名・大きな太字タイトル。
 * iconSrc には data URI を渡す（satori が画像を埋め込めるように）。
 */
export function buildOgImageElement(input: OgImageInput, iconSrc?: string): OgImageElement {
	const title = normalizeOgImageText(input.title, OGP_IMAGE_TITLE_MAX) || '無題のノート';
	const description = normalizeOgImageText(input.description, OGP_IMAGE_DESCRIPTION_MAX);
	const author = normalizeOgImageText(input.author, OGP_IMAGE_AUTHOR_MAX);
	const siteName = normalizeOgImageText(input.siteName ?? 'Sazanami', 30) || 'Sazanami';
	const c = OGP_IMAGE_COLORS;

	const middle: OgImageElement[] = [
		{
			type: 'div',
			props: {
				style: {
					display: 'flex',
					flexDirection: 'column',
					justifyContent: 'center',
					flexGrow: 1,
					minHeight: 0
				},
				children: [
					{
						type: 'div',
						props: {
							style: {
								display: 'flex',
								fontSize: '58px',
								fontWeight: 700,
								lineHeight: 1.3,
								color: c.title
							},
							children: title
						}
					},
					...(description
						? [
								{
									type: 'div',
									props: {
										style: {
											display: 'flex',
											marginTop: '28px',
											fontSize: '26px',
											lineHeight: 1.5,
											color: c.description
										},
										children: description
									}
								} as OgImageElement
							]
						: [])
				]
			}
		}
	];

	return {
		type: 'div',
		props: {
			style: {
				width: `${OGP_IMAGE_WIDTH}px`,
				height: `${OGP_IMAGE_HEIGHT}px`,
				display: 'flex',
				flexDirection: 'column',
				backgroundColor: c.bg,
				padding: '56px 72px',
				fontFamily: 'Noto Sans JP'
			},
			children: [
				{
					type: 'div',
					props: {
						style: {
							display: 'flex',
							flexDirection: 'row',
							alignItems: 'center'
						},
						children: [
							// メインアイコン（Sazanamiのロゴ）
							...(iconSrc
								? [
										{
											type: 'img',
											props: {
												src: iconSrc,
												width: 56,
												height: 56,
												alt: '',
												style: {
													display: 'flex',
													width: '56px',
													height: '56px'
												}
											}
										} as OgImageElement
									]
								: []),
							{
								type: 'div',
								props: {
									style: {
										display: 'flex',
										marginLeft: '18px',
										fontSize: '34px',
										fontWeight: 700,
										color: c.teal
									},
									children: siteName
								}
							}
						]
					}
				},
				...middle,
				{
					type: 'div',
					props: {
						style: {
							display: 'flex',
							flexDirection: 'row',
							justifyContent: 'space-between',
							alignItems: 'center'
						},
						children: [
							{
								type: 'div',
								props: {
									style: { display: 'flex', fontSize: '24px', color: c.description },
									children: author ? `@${author}` : ''
								}
							},
							{
								type: 'div',
								props: {
									style: { display: 'flex', fontSize: '22px', color: c.muted },
									children: siteName
								}
							}
						]
					}
				}
			]
		}
	};
}
