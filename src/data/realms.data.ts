import type { RealmConfig, RealmId, Vec3Tuple } from './types.ts';

export const WORLD_GAMEPLAY_RULES = {
  totalRealms: 10,
  firstPlayableRealmId: 'lake_secret' as RealmId,
  finalRealmId: 'cloud_terrace' as RealmId,
  hasHiddenAreas: false,
  hasChests: false,
  hasCollectibles: false,
  hasGathering: false,
  hasSideQuests: false,
  hasAmbientNatureAudio: false,
  allowDeepWaterEntry: false,
  equipmentChangesHeroAppearance: false,
  regionAutoSwitchesHeroCostume: true,
} as const;

export const DREAMLAND_REALMS: readonly RealmConfig[] = [
  {
    id: 'lake_secret',
    order: 1,
    name: '湖泊秘境',
    subtitle: '碧蓝湖畔与雪山倒影',
    description:
      '旅途的第一站。清澈湛蓝的梦幻湖泊倒映着远处雪山，沿着浅滩与梦幻木桥踏上湖心岛，驱散湖泡精灵并迎战深湖巨鳄。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [1, 5],
    difficultyMultiplier: 1.0,
    mapPosition: { x: 18, y: 74 },
    connectedTo: ['whisper_meadow'],
    unlockRequirementRealmId: null,
    costumeId: 'costume_lake_secret',
    bgmAssetKey: 'bgm_lake_secret',
    bossBgmAssetKey: 'bgm_boss_deep_lake_croc',
    normalEnemyId: 'lake_bubble_sprite',
    bossEnemyId: 'deep_lake_croc',
    theme: {
      skyTop: '#38BDF8',
      skyBottom: '#E0F7FF',
      fogColor: '#CBEFFF',
      accentColor: '#0EA5E9',
      waterColor: '#1CB5E0',
      sunColor: '#FFF5D6',
      groundTint: '#65C466',
    },
  },
  {
    id: 'whisper_meadow',
    order: 2,
    name: '天瀑山谷',
    subtitle: '三瀑汇潭与虹雾溪谷',
    description:
      '旅途的第二站。踏上南谷口翠水石阶，远眺天穹主瀑布倾泻入翡翠深潭与双弧彩虹水雾，沿蜿蜒溪道跨过双梁木桥，抵达虹雾潭心巨岩台与北侧虹帘石拱门。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [6, 10],
    difficultyMultiplier: 1.35,
    mapPosition: { x: 24, y: 50 },
    connectedTo: ['lake_secret', 'crystal_grove'],
    unlockRequirementRealmId: 'lake_secret',
    costumeId: 'costume_whisper_meadow',
    bgmAssetKey: 'bgm_whisper_meadow',
    bossBgmAssetKey: 'bgm_boss_whisper_meadow',
    normalEnemyId: 'stream_bell_frog',
    bossEnemyId: 'waterfall_water_wyrm',
    theme: {
      skyTop: '#2CB6E8',
      skyBottom: '#E6FAF7',
      fogColor: '#D9F6F2',
      accentColor: '#0D9488',
      waterColor: '#12B5B8',
      sunColor: '#FFF4D2',
      groundTint: '#59B56F',
    },
  },
  {
    id: 'crystal_grove',
    order: 3,
    name: '晶露森林',
    subtitle: '洞穴初晖与紫红松林',
    description:
      '旅途的第三站。自自然岩石洞穴门口步出，置身舒展明亮的紫红色梦幻松林；沿着蜿蜒林径跨过清澈溪流与苔石拱桥，探访古老森林遗迹，深入开阔紫雾山谷与第04区域传送门台座。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [11, 15],
    difficultyMultiplier: 1.75,
    mapPosition: { x: 33, y: 29 },
    connectedTo: ['whisper_meadow', 'amber_canyon'],
    unlockRequirementRealmId: 'whisper_meadow',
    costumeId: 'costume_crystal_grove',
    bgmAssetKey: 'bgm_crystal_grove',
    bossBgmAssetKey: 'bgm_boss_crystal_grove',
    normalEnemyId: 'grove_dew_wisp',
    bossEnemyId: 'ancient_treant_guardian',
    theme: {
      skyTop: '#6A8FE8',
      skyBottom: '#F7E7F5',
      fogColor: '#EFE0F2',
      accentColor: '#C0267D',
      waterColor: '#38B2CE',
      sunColor: '#FFF1D6',
      groundTint: '#8FA987',
    },
  },
  {
    id: 'amber_canyon',
    order: 4,
    name: '琥珀风谷',
    subtitle: '暖金岩壁与悬空木栈',
    description:
      '旅途的第四站。由层叠琥珀砂岩、暖阳高台、深邃裂谷与高耸柱状山体构成的立体峡谷；踏过悬空木栈道与横跨深渊的石拱桥，抵达风车山顶营地与终点风台，远眺北方雪峰。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [16, 20],
    difficultyMultiplier: 2.2,
    mapPosition: { x: 45, y: 69 },
    connectedTo: ['crystal_grove', 'frost_mirror'],
    unlockRequirementRealmId: 'crystal_grove',
    costumeId: 'costume_amber_canyon',
    bgmAssetKey: 'bgm_amber_canyon',
    bossBgmAssetKey: 'bgm_boss_amber_canyon',
    normalEnemyId: 'canyon_pebble_pup',
    bossEnemyId: 'amber_rock_drake',
    theme: {
      skyTop: '#4FA8E8',
      skyBottom: '#FCEFD6',
      fogColor: '#F4E2C4',
      accentColor: '#D97706',
      waterColor: '#7CC7F2',
      sunColor: '#FFF1CE',
      groundTint: '#C99652',
    },
  },
  {
    id: 'frost_mirror',
    order: 5,
    name: '冰雪王国',
    subtitle: '冰湖瀑布与晶雪城堡',
    description:
      '旅途的第五站。宏伟壮丽的冰雪奇幻王国，涵盖雪山入口、雪原山谷、透明裂纹冰湖、29m 巨型冰瀑布、寒晶冰洞、冰晶山地与高耸的冰晶王城；末端预留开阔冰冠王庭与第 06 区域传送门。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [21, 25],
    difficultyMultiplier: 2.7,
    mapPosition: { x: 52, y: 36 },
    connectedTo: ['amber_canyon', 'moonlit_marsh'],
    unlockRequirementRealmId: 'amber_canyon',
    costumeId: 'costume_frost_mirror',
    bgmAssetKey: 'bgm_frost_mirror',
    bossBgmAssetKey: 'bgm_boss_frost_mirror',
    normalEnemyId: 'frost_snow_puff',
    bossEnemyId: 'glacier_yeti_lord',
    theme: {
      skyTop: '#4FA2DF',
      skyBottom: '#E8F7FF',
      fogColor: '#D8EEFA',
      accentColor: '#0284C7',
      waterColor: '#67D4F5',
      sunColor: '#F7FBFF',
      groundTint: '#D8E8F4',
    },
  },
  {
    id: 'moonlit_marsh',
    order: 6,
    name: '冰冠堡垒',
    subtitle: '五层晶冰王宫与高空角斗场',
    description:
      '《幻境之旅》首个完整五层室内 3D 王宫探索场景。自一楼冰冠迎宾大厅启程，经四座真可通行旋梯逐层登临冰雪王廷、王室居住区域、冰冠观星台与高空露台，最终抵达直径 46m 的冰冠角斗场。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [26, 30],
    difficultyMultiplier: 3.25,
    mapPosition: { x: 61, y: 56 },
    connectedTo: ['frost_mirror', 'coral_coast'],
    unlockRequirementRealmId: 'frost_mirror',
    costumeId: 'costume_moonlit_marsh',
    bgmAssetKey: 'bgm_moonlit_marsh',
    bossBgmAssetKey: 'bgm_boss_moonlit_marsh',
    normalEnemyId: 'S06-MON-001',
    bossEnemyId: 'everwinter_monarch',
    theme: {
      skyTop: '#4A9EE2',
      skyBottom: '#EDF8FF',
      fogColor: '#DCEEFB',
      accentColor: '#38BDF8',
      waterColor: '#7FD8F5',
      sunColor: '#FFF9EC',
      groundTint: '#DCECF7',
    },
  },
  {
    id: 'coral_coast',
    order: 7,
    name: '碧海群岛',
    subtitle: 'Azure Sea Archipelago · 碧蓝海域与海上灯塔',
    description:
      '旅途的第七站。梦幻清新的热带海洋群岛探索世界，串联森林海岸入口、蓝湾沙滩、海蚀悬崖、海蚀洞、珊瑚浅滩、群岛连接区、海上灯塔岛与宽阔最终 BOSS 岛屿。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [31, 35],
    difficultyMultiplier: 3.85,
    mapPosition: { x: 78, y: 81 },
    connectedTo: ['moonlit_marsh', 'starlight_ruins'],
    unlockRequirementRealmId: 'moonlit_marsh',
    costumeId: 'costume_coral_coast',
    bgmAssetKey: 'bgm_coral_coast',
    bossBgmAssetKey: 'bgm_boss_coral_coast',
    normalEnemyId: 'S07-MON-001',
    bossEnemyId: 'abyssal_mirror_hero',
    theme: {
      skyTop: '#1D9BF0',
      skyBottom: '#DDF6FF',
      fogColor: '#C9EFFC',
      accentColor: '#0EA5E9',
      waterColor: '#14B8C4',
      sunColor: '#FFF8E3',
      groundTint: '#F6D996',
    },
  },
  {
    id: 'starlight_ruins',
    order: 8,
    name: '星沙圣域',
    subtitle: 'Stellar Dune Sanctuary · 白石回廊与创世星碑',
    description:
      '旅途的第八站。被金色沙海包围的洁白古代星象圣域，串联金色沙海入口、白石回廊、星盘石柱广场、古代星象遗迹、月牙泉、白石绿洲、天穹观星台与创世星碑圣殿；六幅古代石刻记录着梦幻世界诞生的秘密。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [36, 40],
    difficultyMultiplier: 4.55,
    mapPosition: { x: 84, y: 58 },
    connectedTo: ['coral_coast', 'sky_realm'],
    unlockRequirementRealmId: 'coral_coast',
    costumeId: 'costume_starlight_ruins',
    bgmAssetKey: 'bgm_starlight_ruins',
    bossBgmAssetKey: 'bgm_boss_starlight_ruins',
    normalEnemyId: 'S08-MON-001',
    bossEnemyId: 'stellar_sand_behemoth',
    theme: {
      skyTop: '#5FAEEB',
      skyBottom: '#EEF6FF',
      fogColor: '#EFE6D5',
      accentColor: '#0EA5E9',
      waterColor: '#22B8CF',
      sunColor: '#FFF3D1',
      groundTint: '#F2D69A',
    },
  },
  {
    id: 'sky_realm',
    order: 9,
    name: '天空之境',
    subtitle: 'Sky Realm · 悬浮岛屿与古代天空神殿',
    description:
      '旅途的第九站。漂浮于无边云海之上的大型天空世界，跨越云端入口、初始浮岛群、云海瀑布群、天空石桥与浮空山脉、天空之湖与云端花园、天穹群岛、古代天空神殿外围与最高天空神殿圣域。',
    implemented: true,
    isFinalRealm: false,
    recommendedLevel: [41, 45],
    difficultyMultiplier: 5.3,
    mapPosition: { x: 73, y: 34 },
    connectedTo: ['starlight_ruins', 'cloud_terrace'],
    unlockRequirementRealmId: 'starlight_ruins',
    costumeId: 'costume_sky_realm',
    bgmAssetKey: 'bgm_sky_realm',
    bossBgmAssetKey: 'bgm_boss_sky_realm',
    normalEnemyId: 'S09-MON-001',
    bossEnemyId: 'celestial_thunder_qilin',
    theme: {
      skyTop: '#2D9AEF',
      skyBottom: '#E0F5FF',
      fogColor: '#D7F0FF',
      accentColor: '#EAB308',
      waterColor: '#4BC8F5',
      sunColor: '#FFFBEB',
      groundTint: '#73CE78',
    },
  },
  {
    id: 'cloud_terrace',
    order: 10,
    name: '天空神殿',
    subtitle: 'Sky Temple · 宇宙远古圣域与四尊守护神像',
    description:
      '全游戏最终探索区域。漂浮于深邃宇宙星云、中子星与黑洞之中的递进式远古文明圣殿：自第一平台入口前庭与入口长阶拾级而上，经第一平台远古遗迹、第二平台外围六向未知文明星图石壁，最终步入透明白色空气屏障守护、四尊远古守护神像环立的最高神殿圣域。',
    implemented: true,
    isFinalRealm: true,
    recommendedLevel: [46, 50],
    difficultyMultiplier: 6.2,
    mapPosition: { x: 87, y: 20 },
    connectedTo: ['sky_realm'],
    unlockRequirementRealmId: 'sky_realm',
    costumeId: 'costume_cloud_terrace',
    bgmAssetKey: 'bgm_cloud_terrace',
    bossBgmAssetKey: 'bgm_boss_cloud_terrace',
    normalEnemyId: 'cloud_puff_griffin',
    bossEnemyId: 'rainbow_gale_knight',
    theme: {
      skyTop: '#060918',
      skyBottom: '#1C1D44',
      fogColor: '#121736',
      accentColor: '#EAB308',
      waterColor: '#93C5FD',
      sunColor: '#FFFDF5',
      groundTint: '#EEF2F8',
    },
  },
] as const;

export const REALM_BY_ID: Readonly<Record<RealmId, RealmConfig>> = Object.fromEntries(
  DREAMLAND_REALMS.map((realm) => [realm.id, realm]),
) as Record<RealmId, RealmConfig>;

export type LakeSecretZoneId =
  | 'zone_a_summit'
  | 'zone_b_east_road'
  | 'zone_c_north_west_road'
  | 'zone_d_south_shore'
  | 'zone_e_bridge_island';

export interface LakeSecretZoneInfo {
  readonly zoneId: LakeSecretZoneId;
  readonly label: string;
  readonly targetCount: number;
  readonly purpose: string;
}

export interface LakeSecretPatrolPoint {
  readonly x: number;
  readonly z: number;
}

export interface LakeSecretSpawnPoint {
  readonly id: string;
  readonly enemyId: 'lake_bubble_sprite';
  readonly realmId: 'lake_secret';
  readonly zoneId: LakeSecretZoneId;
  readonly zoneName: string;
  readonly position: Vec3Tuple;
  readonly patrolCenter: LakeSecretPatrolPoint;
  readonly patrolRadius: number;
  readonly patrolWaypoints: readonly LakeSecretPatrolPoint[];
  readonly leashRadius: number;
  readonly detectionRange: number;
  readonly attackRange: number;
  readonly respawnPolicy: 'permanent_defeat';
}

export interface LakeSecretCheckpoint {
  readonly id: string;
  readonly name: string;
  readonly position: Vec3Tuple;
}

export const LAKE_SECRET_ZONE_ALLOCATION: readonly LakeSecretZoneInfo[] = [
  {
    zoneId: 'zone_a_summit',
    label: 'A区：山顶观景台及山顶草地区域',
    targetCount: 2,
    purpose: '下山初段探索与山脊草坡首次遭遇',
  },
  {
    zoneId: 'zone_b_east_road',
    label: 'B区：东侧及东北侧盘山石径、山腰观景区域',
    targetCount: 3,
    purpose: '东崖揽胜至东谷叠泉沿线盘山遭遇',
  },
  {
    zoneId: 'zone_c_north_west_road',
    label: 'C区：北侧瀑布区域、西侧山腰及盘山道路',
    targetCount: 2,
    purpose: '北麓瀑声与西坡苍松盘山段护路巡逻',
  },
  {
    zoneId: 'zone_d_south_shore',
    label: 'D区：西南山脚、南岸道路及浅滩区域',
    targetCount: 2,
    purpose: '盆地底部入湖弯道与南岸浅滩探索',
  },
  {
    zoneId: 'zone_e_bridge_island',
    label: 'E区：木桥、湖心岛入口及湖心岛外围',
    targetCount: 3,
    purpose: '木桥湖畔与湖心岛外围 BOSS 战前清场',
  },
] as const;

/**
 * 第一版完整示范区域“湖泊秘境”空间锚点与关卡拓扑数据
 * 坐标约定：+Y 向上，水面高度 Y = 0，玩家从南侧高台 (-Z/+Z 方向俯瞰湖心岛与远处雪山) 出发
 */
export const LAKE_SECRET_LAYOUT = {
  realmId: 'lake_secret' as RealmId,
  waterLevelY: 0,
  deepWaterThresholdY: -0.45,
  playerSpawn: { x: 0, y: 22.0, z: 103.5 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_lake_overlook', name: '山顶翠澜观景台', position: { x: 0, y: 22.0, z: 102.0 } },
    { id: 'cp_east_cliff', name: '东崖揽胜平台', position: { x: 82.0, y: 15.0, z: 44.0 } },
    { id: 'cp_north_waterfall', name: '北麓瀑声观景台', position: { x: 24.0, y: 9.4, z: -68.0 } },
    { id: 'cp_west_pine', name: '西坡苍松平台', position: { x: -64.0, y: 4.6, z: -12.0 } },
    { id: 'cp_bridge_entrance', name: '梦幻木桥南口', position: { x: 0, y: 0.94, z: 31.0 } },
    { id: 'cp_south_shore', name: '南岸浅滩营地', position: { x: -24.0, y: 1.28, z: 36.0 } },
  ] as readonly LakeSecretCheckpoint[],
  bridge: {
    startZ: 28,
    endZ: 14,
    width: 4.8,
    deckY: 1.35,
  },
  bossArena: {
    center: { x: 0, y: 1.6, z: -6 } as Vec3Tuple,
    radius: 17.5,
    bossSpawn: { x: 0, y: 1.6, z: -13 } as Vec3Tuple,
  },
  portalPosition: { x: 0, y: 1.6, z: -20 } as Vec3Tuple,
  normalEnemySpawns: [
    // ==================== A区：山顶观景台及山顶草地区域（2只，沿山顶出发行程前段分布） ====================
    {
      id: 'lake_sprite_01',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_a_summit',
      zoneName: 'A区：山顶观景台及山顶草地区域',
      position: { x: 28.0, y: 20.45, z: 93.1 },
      patrolCenter: { x: 28.0, z: 93.1 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: 30.2, z: 92.4 },
        { x: 28.8, z: 94.4 },
        { x: 25.8, z: 93.8 },
        { x: 27.2, z: 91.8 },
      ],
      leashRadius: 15.0,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_02',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_a_summit',
      zoneName: 'A区：山顶观景台及山顶草地区域',
      position: { x: 62.3, y: 17.5, z: 71.6 },
      patrolCenter: { x: 62.3, z: 71.6 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: 64.2, z: 70.2 },
        { x: 63.4, z: 72.8 },
        { x: 60.4, z: 73.0 },
        { x: 61.2, z: 70.4 },
      ],
      leashRadius: 15.0,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },

    // ==================== B区：东侧及东北侧盘山石径、山腰观景区域（3只，串联东崖与东谷叠泉） ====================
    {
      id: 'lake_sprite_03',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_b_east_road',
      zoneName: 'B区：东侧及东北侧盘山石径、山腰观景区域',
      position: { x: 84.2, y: 14.13, z: 28.6 },
      patrolCenter: { x: 84.2, z: 28.6 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: 85.4, z: 26.4 },
        { x: 85.4, z: 30.8 },
        { x: 83.0, z: 30.8 },
        { x: 83.0, z: 26.4 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_04',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_b_east_road',
      zoneName: 'B区：东侧及东北侧盘山石径、山腰观景区域',
      position: { x: 74.4, y: 11.88, z: -19.9 },
      patrolCenter: { x: 74.4, z: -19.9 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: 73.4, z: -22.2 },
        { x: 75.8, z: -21.2 },
        { x: 75.4, z: -17.6 },
        { x: 73.0, z: -18.6 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_07',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_b_east_road',
      zoneName: 'B区：东侧及东北侧盘山石径、山腰观景区域',
      position: { x: 44.6, y: 10.08, z: -59.2 },
      patrolCenter: { x: 44.6, z: -59.2 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: 42.4, z: -60.4 },
        { x: 45.4, z: -60.8 },
        { x: 46.8, z: -58.0 },
        { x: 43.8, z: -57.6 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },

    // ==================== C区：北侧瀑布区域、西侧山腰及盘山道路（2只，串联北麓瀑声与西坡苍松） ====================
    {
      id: 'lake_sprite_08',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_c_north_west_road',
      zoneName: 'C区：北侧瀑布区域、西侧山腰及盘山道路',
      position: { x: -12.4, y: 7.93, z: -69.8 },
      patrolCenter: { x: -12.4, z: -69.8 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: -14.8, z: -69.4 },
        { x: -12.0, z: -68.4 },
        { x: -10.0, z: -70.2 },
        { x: -12.8, z: -71.2 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_09',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_c_north_west_road',
      zoneName: 'C区：北侧瀑布区域、西侧山腰及盘山道路',
      position: { x: -61.9, y: 5.57, z: -39.9 },
      patrolCenter: { x: -61.9, z: -39.9 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: -63.0, z: -37.6 },
        { x: -60.4, z: -38.8 },
        { x: -60.8, z: -42.2 },
        { x: -63.4, z: -41.0 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },

    // ==================== D区：西南山脚、南岸道路及浅滩区域（2只，串联下山末段与湖岸草滩） ====================
    {
      id: 'lake_sprite_10',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_d_south_shore',
      zoneName: 'D区：西南山脚、南岸道路及浅滩区域',
      position: { x: -62.6, y: 3.83, z: 9.3 },
      patrolCenter: { x: -62.6, z: 9.3 },
      patrolRadius: 3.6,
      patrolWaypoints: [
        { x: -62.2, z: 11.7 },
        { x: -61.2, z: 9.0 },
        { x: -63.0, z: 6.9 },
        { x: -64.0, z: 9.6 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_05',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_d_south_shore',
      zoneName: 'D区：西南山脚、南岸道路及浅滩区域',
      position: { x: -43.0, y: 1.96, z: 53.7 },
      patrolCenter: { x: -43.0, z: 53.7 },
      patrolRadius: 3.8,
      patrolWaypoints: [
        { x: -40.8, z: 55.2 },
        { x: -42.0, z: 52.2 },
        { x: -45.2, z: 52.2 },
        { x: -44.0, z: 55.2 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },

    // ==================== E区：木桥、湖心岛入口及湖心岛外围（3只，守望东岸木桥侧翼与湖心岛外圈） ====================
    {
      id: 'lake_sprite_06',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_e_bridge_island',
      zoneName: 'E区：木桥、湖心岛入口及湖心岛外围',
      position: { x: 22.0, y: 1.24, z: 32.0 },
      patrolCenter: { x: 22.0, z: 32.0 },
      patrolRadius: 3.8,
      patrolWaypoints: [
        { x: 24.4, z: 33.4 },
        { x: 24.4, z: 30.8 },
        { x: 19.8, z: 30.8 },
        { x: 19.8, z: 33.4 },
      ],
      leashRadius: 15.5,
      detectionRange: 9.2,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_11',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_e_bridge_island',
      zoneName: 'E区：木桥、湖心岛入口及湖心岛外围',
      position: { x: 15.2, y: 1.48, z: 2.0 },
      patrolCenter: { x: 15.2, z: 2.0 },
      patrolRadius: 3.0,
      patrolWaypoints: [
        { x: 16.4, z: 3.2 },
        { x: 16.6, z: 0.8 },
        { x: 14.0, z: 0.6 },
        { x: 14.0, z: 3.4 },
      ],
      leashRadius: 12.5,
      detectionRange: 8.8,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
    {
      id: 'lake_sprite_12',
      enemyId: 'lake_bubble_sprite',
      realmId: 'lake_secret',
      zoneId: 'zone_e_bridge_island',
      zoneName: 'E区：木桥、湖心岛入口及湖心岛外围',
      position: { x: -14.2, y: 1.38, z: 4.0 },
      patrolCenter: { x: -14.2, z: 4.0 },
      patrolRadius: 3.0,
      patrolWaypoints: [
        { x: -12.8, z: 5.2 },
        { x: -12.8, z: 2.8 },
        { x: -15.4, z: 2.6 },
        { x: -15.4, z: 5.2 },
      ],
      leashRadius: 12.5,
      detectionRange: 8.8,
      attackRange: 2.3,
      respawnPolicy: 'permanent_defeat',
    },
  ] as readonly LakeSecretSpawnPoint[],
} as const;

/**
 * 第 02 区域「天瀑山谷」（Heavenfall Valley）单一布局数据配置（PHASE 02-01）
 * - 本阶段仅开放完整 3D 环境与地形探索，怪物与 BOSS 仅预留刷新/场地坐标
 */
export const HEAVENFALL_VALLEY_LAYOUT = {
  realmId: 'whisper_meadow' as RealmId,
  waterLevelY: 0.0,
  deepWaterThresholdY: -0.45,
  playerSpawn: { x: 0, y: 11.2, z: 108 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_hf_gate', name: '南谷口翠水石阶', position: { x: 0, y: 11.2, z: 108 } as Vec3Tuple },
    { id: 'cp_hf_overlook', name: '层叠观瀑石台', position: { x: 42, y: 5.2, z: 19 } as Vec3Tuple },
    { id: 'cp_hf_forecourt', name: '天瀑石桥前坪', position: { x: 0, y: 2.6, z: 14 } as Vec3Tuple },
  ],
  bridgeCenter: { x: 0, y: 2.6, z: 14 } as Vec3Tuple,
  bossArena: {
    name: '虹雾潭心巨岩台',
    center: { x: 0, y: 1.6, z: -26 } as Vec3Tuple,
    radius: 20.0,
    diameter: 40.0,
  },
  portalPosition: { x: 0, y: 2.1, z: -58 } as Vec3Tuple,
  reservedNormalEnemyCount: 14,
  normalEnemyName: '溪铃石蛙',
  bossEnemyName: '瀑灵水蛟',
} as const;

/**
 * 第 03 区域「晶露森林」（Crystal Dew Forest）单一布局数据配置（PHASE 03-01）
 * - 本阶段仅开放完整 3D 环境与地形探索，普通怪、BOSS 与第 04 区域传送门仅预留空间与位置
 */
export const CRYSTAL_DEW_FOREST_LAYOUT = {
  realmId: 'crystal_grove' as RealmId,
  waterLevelY: 0.0,
  deepWaterThresholdY: -0.45,
  playerSpawn: { x: 0, y: 3.1, z: 106.5 } as Vec3Tuple,
  caveEntrance: { x: 0, y: 3.1, z: 109.0 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_cd_cave', name: '晶露洞口', position: { x: 0, y: 3.1, z: 106.5 } as Vec3Tuple },
    { id: 'cp_cd_ruins', name: '古松石遗迹', position: { x: -56, y: 2.85, z: -16 } as Vec3Tuple },
    { id: 'cp_cd_valley_gate', name: '静谷外林门', position: { x: -24, y: 6.67, z: -38 } as Vec3Tuple },
  ],
  bridgeCenter: { x: 0, y: 3.3, z: 12 } as Vec3Tuple,
  bossArena: {
    name: '紫雾静谷圆台',
    center: { x: 0, y: 1.0, z: -70 } as Vec3Tuple,
    radius: 20.0,
    diameter: 40.0,
  },
  portalPosition: { x: 39, y: 1.9, z: -82 } as Vec3Tuple,
  reservedNormalEnemyCount: 14,
  normalEnemyName: '露光小灵',
  bossEnemyName: '古松守卫',
} as const;

/**
 * 第 04 区域「琥珀风谷」（Amber Wind Valley）单一布局数据配置（PHASE 04-EXP-01）
 * - 本阶段仅开放完整 3D 环境场景探索，怪物、BOSS 与传送触发仅预留位置
 */
export const AMBER_CANYON_LAYOUT = {
  realmId: 'amber_canyon' as RealmId,
  playerSpawn: { x: 0, y: -6.0, z: 224 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_ac_start', name: '琥珀谷底营地', position: { x: 0, y: -6.0, z: 224 } as Vec3Tuple },
    { id: 'cp_ac_east_pillar', name: '东曜柱台', position: { x: 74, y: 19.5, z: 12 } as Vec3Tuple },
    { id: 'cp_ac_windmill', name: '风车营地', position: { x: 58, y: 23.0, z: -72 } as Vec3Tuple },
    { id: 'cp_ac_end_plateau', name: '琥珀风台前哨', position: { x: 0, y: 18.0, z: -98 } as Vec3Tuple },
  ],
  bridgeCenter: { x: 0, y: 22.5, z: -34 } as Vec3Tuple,
  windmillPosition: { x: 73.5, y: 23.0, z: -69.5 } as Vec3Tuple,
  tentPosition: { x: 43.0, y: 23.0, z: -62.5 } as Vec3Tuple,
  bossArena: {
    name: '琥珀风台',
    center: { x: 0, y: 18.0, z: -120 } as Vec3Tuple,
    radius: 20.0,
    diameter: 40.0,
  },
  portalPosition: { x: -46, y: 18.5, z: -132 } as Vec3Tuple,
  pillarCount: 12,
  catwalkCount: 5,
} as const;

/**
 * 第 05 区域「冰雪王国」（Ice Kingdom）单一布局数据配置（PHASE 05-EXP-01）
 * - 480m × 520m 大型连续攀升极地探索区域，怪物、BOSS 与传送触发仅预留位置
 */
export const ICE_KINGDOM_LAYOUT = {
  realmId: 'frost_mirror' as RealmId,
  playerSpawn: { x: 0, y: 2.0, z: 220 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_ik_entrance', name: '雪山入口', position: { x: 0, y: 2.0, z: 220 } as Vec3Tuple },
    { id: 'cp_ik_lake', name: '镜光冰湖', position: { x: 0, y: 2.05, z: 110 } as Vec3Tuple },
    { id: 'cp_ik_highlands', name: '冰晶山地', position: { x: -52, y: 28.5, z: -78 } as Vec3Tuple },
    { id: 'cp_ik_end_plateau', name: '冰冠王庭前道', position: { x: -22, y: 32.59, z: -98 } as Vec3Tuple },
  ],
  iceLakeCenter: { x: 0, y: 2.05, z: 110 } as Vec3Tuple,
  waterfallCliffCenter: { x: 128, y: 2.0, z: 55 } as Vec3Tuple,
  caveEntrance: { x: 92, y: 6.8, z: 20 } as Vec3Tuple,
  caveExit: { x: 42, y: 16.5, z: -52 } as Vec3Tuple,
  castleCenter: { x: 0, y: 38.0, z: -212 } as Vec3Tuple,
  boneDragonPlateau: { x: -128, y: 28.0, z: 18 } as Vec3Tuple,
  lichStatuePlateau: { x: -116, y: 36.0, z: -96 } as Vec3Tuple,
  bossArena: {
    name: '冰冠王庭',
    center: { x: 0, y: 34.0, z: -138 } as Vec3Tuple,
    radius: 20.0,
    diameter: 40.0,
  },
  portalPosition: { x: -76, y: 34.5, z: -138 } as Vec3Tuple,
} as const;

/**
 * 第 07 区域「碧海群岛」（Azure Sea Archipelago）单一布局数据配置（SCENE 07）
 * - 内部复用 `'coral_coast'` 槽位 ID；场景业务标识为 `'azure_sea_archipelago'`
 * - 本阶段仅开发完整 3D 环境场景，怪物、BOSS 与第 08 场景传送门仅预留空间与接口
 */
export const AZURE_SEA_ARCHIPELAGO_LAYOUT = {
  realmId: 'coral_coast' as RealmId,
  sceneId: 'azure_sea_archipelago' as const,
  sceneName: '碧海群岛',
  englishName: 'Azure Sea Archipelago',
  playerSpawn: { x: -134, y: 4.4, z: 158 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_as_forest', name: '森林海岸入口', position: { x: -134, y: 4.4, z: 158 } as Vec3Tuple },
    { id: 'cp_as_bay', name: '蓝湾沙滩', position: { x: -62, y: 2.4, z: 110 } as Vec3Tuple },
    { id: 'cp_as_cave', name: '海蚀洞', position: { x: 49.6, y: 1.55, z: 67 } as Vec3Tuple },
    { id: 'cp_as_coral', name: '珊瑚浅滩', position: { x: 56, y: 0.82, z: 4 } as Vec3Tuple },
    { id: 'cp_as_lighthouse', name: '海上灯塔岛', position: { x: -94, y: 7.6, z: -52 } as Vec3Tuple },
    { id: 'cp_as_monument', name: '沧澜纪念碑岛', position: { x: 144, y: 6.8, z: -94 } as Vec3Tuple },
    { id: 'cp_as_boss_pier', name: '圣环岛登陆码头', position: { x: 81, y: 2.05, z: -144 } as Vec3Tuple },
  ],
  seaLevel: 0.0,
  lighthousePosition: { x: -106, y: 7.6, z: -58 } as Vec3Tuple,
  stelePosition: { x: 154, y: 6.8, z: -98 } as Vec3Tuple,
  startPierPosition: { x: -88, y: 1.85, z: 170 } as Vec3Tuple,
  finalePierPosition: { x: 81, y: 2.0, z: -144 } as Vec3Tuple,
  caveEntrance: { x: 42, y: 1.65, z: 86 } as Vec3Tuple,
  caveExit: { x: 54, y: 1.35, z: 48 } as Vec3Tuple,
  bossArena: {
    name: '碧海圣环台',
    center: { x: 32, y: 6.4, z: -162 } as Vec3Tuple,
    radius: 21.0,
    diameter: 42.0,
    reservedBossAnchor: { x: 32, y: 6.4, z: -168 } as Vec3Tuple,
  },
  portalPosition: { x: 32, y: 6.4, z: -186.5 } as Vec3Tuple,
} as const;

/**
 * 第 08 区域「星沙圣域」（Stellar Dune Sanctuary）单一布局数据配置（SCENE 08）
 * - 内部复用 `'starlight_ruins'` 槽位 ID；场景业务标识为 `'stellar_dune_sanctuary'`
 * - 本阶段仅开发完整 3D 环境场景与六幅创世星象石刻视觉内容，无怪物/BOSS/剧情触发/任务
 */
export const STELLAR_DUNE_SANCTUARY_LAYOUT = {
  realmId: 'starlight_ruins' as RealmId,
  sceneId: 'stellar_dune_sanctuary' as const,
  sceneName: '星沙圣域',
  englishName: 'Stellar Dune Sanctuary',
  playerSpawn: { x: 0, y: 6.2, z: 206 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_sd_entry', name: '金色沙海入口', position: { x: 0, y: 6.2, z: 206 } as Vec3Tuple },
    { id: 'cp_sd_colonnade', name: '白石回廊', position: { x: 0, y: 5.1, z: 123 } as Vec3Tuple },
    { id: 'cp_sd_astrolabe', name: '星盘石柱广场', position: { x: 0, y: 7.2, z: 42 } as Vec3Tuple },
    { id: 'cp_sd_sphinx', name: '狮身人面像前坪', position: { x: -50, y: 8.6, z: 44 } as Vec3Tuple },
    { id: 'cp_sd_ruins', name: '大型古代星象遗迹', position: { x: -118, y: 9.8, z: -14 } as Vec3Tuple },
    { id: 'cp_sd_village', name: '废弃沙漠村庄', position: { x: 128, y: 5.2, z: 62 } as Vec3Tuple },
    { id: 'cp_sd_spring', name: '月牙泉西岸', position: { x: 79, y: 3.2, z: -34 } as Vec3Tuple },
    { id: 'cp_sd_oasis', name: '白石绿洲', position: { x: 72, y: 3.4, z: -92 } as Vec3Tuple },
    { id: 'cp_sd_observatory', name: '天穹观星台', position: { x: 0, y: 16.5, z: -126 } as Vec3Tuple },
    { id: 'cp_sd_sanctuary', name: '圣碑圣殿前参道', position: { x: 0, y: 12.9, z: -162 } as Vec3Tuple },
  ],
  sphinxPos: { x: -76, y: 8.6, z: 52 } as Vec3Tuple,
  greatPyramidPos: { x: -148, y: 12.0, z: -118 } as Vec3Tuple,
  villageCenter: { x: 128, y: 5.2, z: 62 } as Vec3Tuple,
  crescentSpringCenter: { x: 108, y: 0.0, z: -34 } as Vec3Tuple,
  oasisPavilionPos: { x: 72, y: 3.4, z: -92 } as Vec3Tuple,
  observatoryCenter: { x: 0, y: 16.5, z: -126 } as Vec3Tuple,
  creationStelePos: { x: 0, y: 11.0, z: -230 } as Vec3Tuple,
  bossArena: {
    name: '星碑圣殿广场',
    center: { x: 0, y: 11.0, z: -206 } as Vec3Tuple,
    radius: 22.0,
    diameter: 44.0,
    reservedBossAnchor: { x: 0, y: 11.0, z: -212 } as Vec3Tuple,
  },
  portalPosition: { x: 0, y: 11.0, z: -242.5 } as Vec3Tuple,
  muralCount: 6,
} as const;

/**
 * 第 09 区域「天空之境」（Sky Realm）单一布局数据配置（SCENE 09）
 * - 正式注册为第 09 场景，场景 ID 为 `'sky_realm'`
 * - 本阶段仅开发完整 3D 悬浮岛屿环境场景，无怪物/BOSS/剧情/任务/奖励
 */
export const SKY_REALM_LAYOUT = {
  realmId: 'sky_realm' as RealmId,
  sceneId: 'sky_realm' as const,
  sceneName: '天空之境',
  englishName: 'Sky Realm',
  playerSpawn: { x: 0, y: 2.0, z: 162 } as Vec3Tuple,
  checkpoints: [
    { id: 'cp_sr_entry', name: '云端入口', position: { x: 0, y: 2.0, z: 162 } as Vec3Tuple },
    { id: 'cp_sr_isles', name: '初始浮岛群', position: { x: -6, y: 11.5, z: 58 } as Vec3Tuple },
    { id: 'cp_sr_cascades', name: '云海瀑布群', position: { x: -84, y: 18.0, z: 14 } as Vec3Tuple },
    { id: 'cp_sr_bridges', name: '天空石桥与浮空山脉', position: { x: 8, y: 23.5, z: -18 } as Vec3Tuple },
    { id: 'cp_sr_lake', name: '天空之湖与云端花园', position: { x: 66, y: 30.0, z: -38 } as Vec3Tuple },
    { id: 'cp_sr_arch', name: '天穹群岛', position: { x: -16, y: 35.0, z: -96 } as Vec3Tuple },
    { id: 'cp_sr_approach', name: '古代天空神殿外围', position: { x: 0, y: 42.5, z: -154 } as Vec3Tuple },
    { id: 'cp_sr_temple', name: '天空神殿引桥台', position: { x: 0, y: 45.14, z: -182 } as Vec3Tuple },
  ],
  islandCount: 10,
  bridgeCount: 12,
  waterfallCount: 7,
  bossArena: {
    name: '天空神殿圣环广场',
    center: { x: 0, y: 51.5, z: -228 } as Vec3Tuple,
    radius: 22.0,
    diameter: 44.0,
    reservedBossAnchor: { x: 0, y: 51.5, z: -234 } as Vec3Tuple,
  },
  portalPosition: { x: 0, y: 51.5, z: -243.5 } as Vec3Tuple,
} as const;

/**
 * 第 10 区域「天空神殿」（Sky Temple）单一布局数据配置（SCENE 10）
 * - 内部复用第 10 槽位键 `'cloud_terrace'`，正式场景 ID 为 `'sky_temple'`
 * - 本阶段仅开发完整宇宙远古三层神殿环境、未知文明石壁、白色空气屏障与四尊独立静默守护神像实体
 */
export const SKY_TEMPLE_LAYOUT = {
  realmId: 'cloud_terrace' as RealmId,
  sceneId: 'sky_temple' as const,
  sceneName: '天空神殿',
  englishName: 'Sky Temple',
  playerSpawn: { x: 0, y: -9.0, z: 178 } as Vec3Tuple,
  platformCount: 3,
  staircaseCount: 3,
  guardianCount: 4,
  glyphWallCount: 6,
  checkpoints: [
    { id: 'cp_st_entrance_forecourt', name: '神殿入口前庭', position: { x: 0, y: -9.0, z: 178 } as Vec3Tuple },
    { id: 'cp_st_p1_entry', name: '第一平台入口', position: { x: 0, y: 0.0, z: 130 } as Vec3Tuple },
    { id: 'cp_st_p1_ruins', name: '古神殿柱廊遗迹', position: { x: 0, y: 0.0, z: 102 } as Vec3Tuple },
    { id: 'cp_st_stair_12', name: '远古升阶中台', position: { x: 0, y: 6.5, z: 55 } as Vec3Tuple },
    { id: 'cp_st_p2_glyphs', name: '未知文明石刻圣域', position: { x: 0, y: 13.0, z: 3 } as Vec3Tuple },
    { id: 'cp_st_p2_north_terrace', name: '石刻圣域北台', position: { x: 0, y: 13.0, z: -24 } as Vec3Tuple },
    { id: 'cp_st_stair_23', name: '最高圣域阶梯中台', position: { x: 0, y: 20.5, z: -51 } as Vec3Tuple },
    { id: 'cp_st_p3_gate', name: '白色空气屏障入口', position: { x: 0, y: 28.0, z: -80 } as Vec3Tuple },
  ],
  bossArena: {
    name: '创世圣环中央圣域',
    center: { x: 0, y: 28.0, z: -120 } as Vec3Tuple,
    radius: 23.0,
    diameter: 46.0,
    reservedBossAnchor: { x: 0, y: 28.0, z: -126 } as Vec3Tuple,
  },
} as const;

