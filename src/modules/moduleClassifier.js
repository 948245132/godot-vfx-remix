/**
 * Semantic role classification & Chinese naming for decomposed 00GameDevs VFX modules.
 */

export const ROLES = [
  { id: 'all', zh: '全部' },
  { id: 'core', zh: '核心' },
  { id: 'sigil', zh: '法阵' },
  { id: 'spark', zh: '粒子/火星' },
  { id: 'smoke', zh: '烟雾' },
  { id: 'shockwave', zh: '冲击波' },
  { id: 'slash', zh: '刀光/飞剑' },
  { id: 'beam', zh: '光束' },
  { id: 'lightning', zh: '雷电' },
  { id: 'crack', zh: '地面裂纹' },
  { id: 'trail', zh: '拖尾/丝带' },
  { id: 'shield', zh: '护盾' },
  { id: 'vortex', zh: '旋涡' },
  { id: 'aura', zh: '光晕' },
  { id: 'debris', zh: '碎片/晶石' },
  { id: 'other', zh: '其他' },
];

export const ROLE_ZH_MAP = Object.fromEntries(ROLES.map((r) => [r.id, r.zh]));

// Explicit Chinese names for well-known 00GameDevs runtime layer names
const EXACT_NAME_ZH = {
  // ice-shard
  castFrostSigil: { zh: '霜雪召唤法阵', role: 'sigil' },
  heroCrystalLance: { zh: '主冰晶长矛', role: 'core' },
  impactCrystalBloom: { zh: '冰爆晶簇绽放', role: 'shockwave' },
  groundRimeWake: { zh: '地面霜冻尾迹', role: 'crack' },
  cryoVaporPlumes: { zh: '寒气白雾团', role: 'smoke' },
  trailingIceChips: { zh: '尾随碎冰屑', role: 'debris' },
  chargeConvergenceStreams: { zh: '蓄力汇聚冰流', role: 'trail' },
  snowflakeGlitterDust: { zh: '雪花星尘粒子', role: 'spark' },
  // flame-magic-bolt
  L01_IncandescentCore: { zh: '炽白火弹核心', role: 'core' },
  L02_FlameMantleShell: { zh: '烈焰外焰壳层', role: 'core' },
  L03_DarkVoidFlameSheath: { zh: '暗蚀焰鞘', role: 'aura' },
  L04_Level2OuterGlowHalo: { zh: '外层暖光晕环', role: 'aura' },
  L06_VoidSmokeRibbons: { zh: '黑烟焰尾丝带', role: 'smoke' },
  // precision-sword-rain
  swordBlades3D: { zh: '齐射飞剑群', role: 'slash' },
  swordSpriteAura: { zh: '剑身光刃气场', role: 'aura' },
  summonPortals: { zh: '空中剑阵法门', role: 'sigil' },
  portalDepthRings: { zh: '传送门深邃光环', role: 'sigil' },
  tipGlintStars: { zh: '剑尖十字星芒', role: 'spark' },
  aimSightlines: { zh: '弹道瞄准光束', role: 'beam' },
  groundImpactCracks: { zh: '落剑地面裂纹', role: 'crack' },
  groundShockRipples: { zh: '落剑冲击波纹', role: 'shockwave' },
  // fire-explosion
  fire_explosion_billowing_volume: { zh: '翻涌爆燃火球', role: 'core' },
  fire_explosion_local_glow: { zh: '爆心强光闪耀', role: 'aura' },
  fire_explosion_pressure_and_scorch: { zh: '冲击波与焦痕', role: 'shockwave' },
  fire_explosion_ballistic_trails: { zh: '抛射火痕拖尾', role: 'trail' },
  fire_explosion_embers: { zh: '飞溅爆燃火星', role: 'spark' },
  // black-hole
  black_hole_rear_disk: { zh: '吸积盘后环', role: 'vortex' },
  black_hole_front_disk: { zh: '吸积盘前环', role: 'vortex' },
  black_hole_lens: { zh: '引力透镜球核', role: 'core' },
  black_hole_infall: { zh: '坠落星流粒子', role: 'spark' },
  black_hole_outer_lens: { zh: '外层引力扭曲环', role: 'aura' },
  // astral-gate
  utility_gate_frame: { zh: '星纹传送门框', role: 'sigil' },
  utility_star_membrane: { zh: '星穹能量门膜', role: 'shield' },
  utility_detail_particles: { zh: '星尘浮光粒子', role: 'spark' },
  // dark-annihilation-beam
  dab_singularity_core: { zh: '暗灭奇点核球', role: 'core' },
  dab_singularity_accretion: { zh: '奇点吸积光晕', role: 'aura' },
  dab_charge_gravity_waves: { zh: '蓄力引力波环', role: 'shockwave' },
  dab_inward_streams: { zh: '向心暗能吸流', role: 'trail' },
  dab_charge_rings: { zh: '蓄力能量圆环', role: 'sigil' },
  dab_charge_tendrils: { zh: '暗影能量触须', role: 'lightning' },
  dab_void_magic_sigil_rings: { zh: '虚空双层符阵', role: 'sigil' },
  dab_orbital_void_crystals: { zh: '环绕虚空晶石', role: 'debris' },
  // legacy common
  vortex_column: { zh: '螺旋火焰风柱', role: 'vortex' },
  projectile_core: { zh: '魔弹核心体', role: 'core' },
  projectile_trails: { zh: '弹道流光拖尾', role: 'trail' },
  projectile_envelope: { zh: '弹体能量包络', role: 'aura' },
  plasma_core_halo: { zh: '等离子核心光环', role: 'aura' },
  lifecycle_impact: { zh: '命中爆裂核', role: 'shockwave' },
  lifecycle_impact_wisps: { zh: '命中飞散焰缕', role: 'spark' },
  lifecycle_contact_glow: { zh: '触点强光晕', role: 'aura' },
  preview_added_impact_layers: { zh: '命中地面裂纹与余烟', role: 'crack' },
};

const KEYWORD_RULES = [
  { re: /sigil|rune|portal|seal|ring|circle|matrix|magic/i, role: 'sigil', suffix: '法阵光环' },
  { re: /sword|blade|slash|arc|crescent|cut/i, role: 'slash', suffix: '刃光斩击' },
  { re: /beam|ray|laser|sightline|cannon|pillar/i, role: 'beam', suffix: '能量光束' },
  { re: /lightn|thunder|bolt|tendril|electric|arc/i, role: 'lightning', suffix: '雷电弧光' },
  { re: /vortex|tornado|swirl|disk|funnel|whirl/i, role: 'vortex', suffix: '螺旋风涡' },
  { re: /shield|dome|aegis|membrane|barrier|guard/i, role: 'shield', suffix: '能量护盾' },
  { re: /crack|scorch|trench|ground|rime|floor|fissure|ripple/i, role: 'crack', suffix: '地面裂痕' },
  { re: /shock|wave|burst|bloom|impact|deton|explo/i, role: 'shockwave', suffix: '冲击爆发' },
  { re: /smoke|vapor|fog|plume|cloud|dust|mist/i, role: 'smoke', suffix: '烟雾气团' },
  { re: /trail|ribbon|stream|wake|tail|sheath|streak/i, role: 'trail', suffix: '流光拖尾' },
  { re: /crystal|shard|chip|debris|stone|petal|leaf|rose/i, role: 'debris', suffix: '晶石碎片' },
  { re: /spark|ember|glint|star|dust|glitter|infall|wisp|particle/i, role: 'spark', suffix: '飞溅火星' },
  { re: /halo|glow|aura|flare|lens/i, role: 'aura', suffix: '能量光晕' },
  { re: /core|nucleus|orb|sphere|lance|ball|body|volume|mantle/i, role: 'core', suffix: '能量核心' },
];

export function stripNodeIndexSuffix(name) {
  return String(name || '').replace(/_\d+$/, '');
}

export function classifyModule(rawName, nodeList = [], effectMeta = {}) {
  const clean = stripNodeIndexSuffix(rawName);
  if (EXACT_NAME_ZH[clean]) {
    return {
      titleZh: EXACT_NAME_ZH[clean].zh,
      role: EXACT_NAME_ZH[clean].role,
      roleZh: ROLE_ZH_MAP[EXACT_NAME_ZH[clean].role] || '其他',
    };
  }

  // Special semantic mapping for legacy.js fire-vortex / energy-vortex anonymous nodes
  const eid = effectMeta.id || '';
  if (eid === 'fire-vortex' || eid === 'energy-vortex') {
    const inst = nodeList[0]?.instancing?.maxInstances || 0;
    if (clean === 'instanced_buffer_mesh_0' || inst >= 200) {
      return { titleZh: '旋卷火星粒子群', role: 'spark', roleZh: ROLE_ZH_MAP.spark };
    }
    if (clean === 'instanced_buffer_mesh_2' || (inst >= 50 && inst < 150)) {
      return { titleZh: '底部卷尘烟雾', role: 'smoke', roleZh: ROLE_ZH_MAP.smoke };
    }
    if (clean === 'instanced_buffer_mesh_3' || (inst > 0 && inst < 50)) {
      return { titleZh: '飞散烈焰碎屑', role: 'debris', roleZh: ROLE_ZH_MAP.debris };
    }
    if (clean === 'mesh_4') {
      return { titleZh: '地面焰环晕染', role: 'sigil', roleZh: ROLE_ZH_MAP.sigil };
    }
  }

  if (eid === 'watercolor-rose') {
    const verts = nodeList[0]?.meshData?.vertexCount || 0;
    const inst = nodeList[0]?.instancing?.maxInstances || 0;
    if (verts > 10000) return { titleZh: '水彩玫瑰花瓣主体', role: 'core', roleZh: ROLE_ZH_MAP.core };
    if (inst >= 300) return { titleZh: '飘散水彩花瓣雨', role: 'spark', roleZh: ROLE_ZH_MAP.spark };
    if (inst >= 50) return { titleZh: '旋转花雾彩屑', role: 'smoke', roleZh: ROLE_ZH_MAP.smoke };
    if (verts === 4) return { titleZh: '花心柔光晕影', role: 'aura', roleZh: ROLE_ZH_MAP.aura };
    return { titleZh: '水彩花茎枝蔓', role: 'trail', roleZh: ROLE_ZH_MAP.trail };
  }

  // If rawName already contains Chinese characters (e.g. support.js native layers!), use directly!
  if (/[\u4e00-\u9fa5]/.test(clean)) {
    let role = 'other';
    if (/护膜|护盾|穹顶|甲片/.test(clean)) role = 'shield';
    else if (/符印|封印|法阵|刻度/.test(clean)) role = 'sigil';
    else if (/弧线|牵线|缝线/.test(clean)) role = 'trail';
    else if (/波纹|折光/.test(clean)) role = 'shockwave';
    else if (/闪芒|火星/.test(clean)) role = 'spark';
    else if (/菱晶|晶体/.test(clean)) role = 'debris';
    else if (/网格/.test(clean)) role = 'shield';
    else if (/扫描/.test(clean)) role = 'aura';
    return { titleZh: clean, role, roleZh: ROLE_ZH_MAP[role] || '其他' };
  }

  // Keyword heuristics on clean name
  for (const rule of KEYWORD_RULES) {
    if (rule.re.test(clean)) {
      const pretty = clean
        .replace(/^(dab_|L\d+_|fire_explosion_|black_hole_|utility_)/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      const baseZh = effectMeta.name?.zh ? `${effectMeta.name.zh.slice(0, 2)}·${rule.suffix}` : rule.suffix;
      return {
        titleZh: pretty && pretty.length <= 16 ? `${baseZh} (${pretty})` : baseZh,
        role: rule.role,
        roleZh: ROLE_ZH_MAP[rule.role] || '其他',
      };
    }
  }

  // Geometry heuristics fallback
  const first = nodeList[0];
  if (first?.kind === 'point_light') {
    return { titleZh: '动态点光源', role: 'aura', roleZh: ROLE_ZH_MAP.aura };
  }
  if (first?.instancing?.maxInstances >= 40) {
    return {
      titleZh: `${effectMeta.name?.zh?.slice(0, 2) || '特效'}·实例化粒子 (${first.instancing.maxInstances})`,
      role: 'spark',
      roleZh: ROLE_ZH_MAP.spark,
    };
  }
  if (first?.meshData?.vertexCount === 4) {
    return {
      titleZh: `${effectMeta.name?.zh?.slice(0, 2) || '特效'}·平面光晕`,
      role: 'aura',
      roleZh: ROLE_ZH_MAP.aura,
    };
  }

  return {
    titleZh: `${effectMeta.name?.zh?.slice(0, 2) || '特效'}·${clean || '子模块'}`,
    role: 'other',
    roleZh: ROLE_ZH_MAP.other,
  };
}
