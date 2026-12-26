'use strict';

const biomes = ['plains', 'desert', 'jungle', 'savanna', 'snow', 'swamp', 'taiga'];
const professions = [
    'armorer', 'butcher', 'cartographer', 'cleric', 'farmer', 'fisherman', 'fletcher',
    'leatherworker', 'librarian', 'mason', 'shepherd', 'toolsmith', 'weaponsmith', 'none', 'nitwit',
];
const villagers = new Map();
for (const biome of biomes) {
    for (const profession of professions) {
        villagers.set('villager_' + profession + '_' + biome, { biome, profession });
    }
}

function villagerTexture(base, variant, load, bedrock = false) {
    const { biome, profession } = variant;
    const aliases = { mason: 'stonemason', toolsmith: 'tool_smith', weaponsmith: 'weapon_smith' };
    const clothes = load(bedrock ? biome : 'type/' + biome);
    const job = profession !== 'none';
    const badge = job && profession !== 'nitwit';
    const outfit = job && load(bedrock ? aliases[profession] ?? profession : 'profession/' + profession);
    const level = badge && load(bedrock ? 'level_stone' : 'profession_level/stone');
    const { width, height } = base;
    const matches = image => image?.width === width && image.height === height;
    if (!matches(clothes) || (job && !matches(outfit)) || (badge && !matches(level))) return;

    // Java版の職業帽はバイオームの帽子を隠す。肉屋の鉢巻は全面を覆う帽子と併用する。
    const hideHat = ['farmer', 'fisherman', 'fletcher', 'librarian', 'shepherd'].includes(profession)
        || (profession === 'butcher' && !['desert', 'snow'].includes(biome));
    const pixels = Buffer.from(base.pixels);
    for (let i = 0; i < pixels.length; i += 4) {
        const x = (i / 4) % width;
        const y = Math.floor(i / 4 / width);
        // 統合版の職業TGAでは透明な黒が下の衣装を隠すマスクになる。
        const masked = bedrock
            ? job && outfit.pixels.readUInt32LE(i) === 0
            : hideHat && x >= width / 2 && y < height * 20 / 64;
        if (!masked && clothes.pixels[i + 3]) clothes.pixels.copy(pixels, i, i, i + 4);
        if (job && outfit.pixels[i + 3]) outfit.pixels.copy(pixels, i, i, i + 4);
        if (badge && level.pixels[i + 3]) level.pixels.copy(pixels, i, i, i + 4);
    }
    return { ...base, pixels };
}

module.exports = { villagers, villagerTexture };
