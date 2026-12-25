import type { Point } from './model';
/** Optional in v5 saves: absent means the historical automatic behaviour. */
export type RobotCommand = (
  { kind: 'move'; target: Point } | { kind: 'work'; siteId: number }
) & { automaticSiteId: number | null };
