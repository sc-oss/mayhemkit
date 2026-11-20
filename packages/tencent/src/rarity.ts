/** 腾讯稀有度 → 统一稀有度；另含人工修正（腾讯标错按拳头 CommunityDragon 与游戏卡框修正）。 */

export const RARITY: Record<string, string> = {
  kSilver: 'silver',
  kGold: 'gold',
  kPrismatic: 'prismatic',
}

/** 腾讯标错的稀有度修正：2078 连锁反应——腾讯标棱彩，游戏里是金色。 */
export const RARITY_FIX: Record<string, string> = {
  '2078': 'gold',
}

export const RARITY_CN: Record<string, string> = {
  silver: '白银',
  gold: '黄金',
  prismatic: '棱彩',
}

export const SKILL_KEYS: Record<string, string> = {
  '1': 'Q',
  '2': 'W',
  '3': 'E',
  '4': 'R',
}
