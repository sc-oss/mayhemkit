/** aramhex-data（czgreat/aramhex-data，CC BY-NC 4.0）的统计数据类型。 */

/** 单个“英雄 × 海克斯”的胜率行 */
export interface AramhexHeroAugmentRow {
  games: number
  wins: number
  /** 胜率，0..1 */
  winRate: number
  /** 样本少，胜率波动大，谨慎参考 */
  lowSample: boolean
}

/** 英雄 ID → 海克斯 ID → 胜率行 */
export type AramhexHeroAugments = Record<string, Record<string, AramhexHeroAugmentRow>>

/** 打包给客户端消费的 aramhex 数据快照 */
export interface AramhexDataset {
  patch: string
  snapshotAt: string
  heroAugments: AramhexHeroAugments
}
