// 右サイドバーのウィジェット定義（将来はユーザー設定で出し分けできるようID配列で持つ）。
import type { LoginStreak } from './login-streak';

/**
 * 右サイドバーのヒートマップに出す日数。
 * 狭い列幅（w-56〜w-64）でもセルが潰れないよう、約18週（120日）に絞る。
 */
export const RIGHT_SIDEBAR_HEATMAP_DAYS = 120;

export type SidebarActivity = {
	/** 集計の基準日（JSTの YYYY-MM-DD） */
	today: string;
	/** 直近 RIGHT_SIDEBAR_HEATMAP_DAYS 日の日付 → 作成・更新したノート数 */
	dailyCounts: Record<string, number>;
	streak: LoginStreak;
};

/** 既定のウィジェット（この順に表示する） */
export const RIGHT_SIDEBAR_WIDGET_IDS = ['clock', 'streak', 'heatmap'] as const;

export type RightSidebarWidgetId = (typeof RIGHT_SIDEBAR_WIDGET_IDS)[number];

export function isRightSidebarWidgetId(value: unknown): value is RightSidebarWidgetId {
	return (
		typeof value === 'string' && (RIGHT_SIDEBAR_WIDGET_IDS as readonly string[]).includes(value)
	);
}

/**
 * 表示するウィジェットを決める。
 * 未指定なら既定の並び（全ウィジェット）。指定時は未知のIDと重複を落とすので、
 * 将来の設定（ユーザーごとの表示・並び順）から渡された値をそのまま使える。
 */
export function resolveRightSidebarWidgets(
	widgets?: readonly string[] | null
): RightSidebarWidgetId[] {
	if (!widgets) return [...RIGHT_SIDEBAR_WIDGET_IDS];
	const seen = new Set<RightSidebarWidgetId>();
	const out: RightSidebarWidgetId[] = [];
	for (const id of widgets) {
		if (!isRightSidebarWidgetId(id) || seen.has(id)) continue;
		seen.add(id);
		out.push(id);
	}
	return out;
}
