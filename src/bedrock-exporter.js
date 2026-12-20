'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { decode, encode } = require('./png');
const { decodeTga } = require('./tga');
const { box, modelFaces, render, inventoryFaces, inventoryView } = require('./block-renderer');
const { specialBlock, entityBox } = require('./special-blocks');
const { placeSprite, renderEffectImage } = require('./sprite-exporter');
const { decorationGeometry, geometryCuboids, textureBox } = require('./bedrock-decoration-shapes');
const { crossedTexture, detailedBlockGeometry, tintColors } = require('./bedrock-block-details');
const { reuseMob, entitySprite } = require('./entity-icons');
const { openBedrockMobs, bedrockMob, renderBedrockModel } = require('./bedrock-mobs');

const directions = ['north', 'south', 'east', 'west', 'up', 'down'];
const invisible = new Set(['air', 'cave_air', 'void_air']);
const fencePattern = /(?:^|_)fence$/;

function readPackJson(file, fallback) {
    if (fallback !== undefined && !fs.existsSync(file)) return fallback;
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const withoutComments = text.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
        token => token[0] === '"' ? token : ' ');
    return JSON.parse(withoutComments.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g,
        token => token === ',' ? '' : token));
}

function filesIn(folder) {
    if (!fs.existsSync(folder)) return [];
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(folder, entry.name);
        return entry.isDirectory() ? filesIn(file) : entry.isFile() ? [file] : [];
    });
}

function fromAtlas(entry) {
    if (Array.isArray(entry)) return fromAtlas(entry[0]);
    if (typeof entry === 'string') return entry;
    if (entry && typeof entry === 'object') {
        const texture = entry.path ?? entry.textures ?? entry.variations;
        return fromAtlas(texture);
    }
    return undefined;
}

function normalizeKey(key) {
    return key.replace(/^minecraft:/, '').replace(/\\/g, '/').replace(/\.(png|tga)$/i, '').toLowerCase();
}

function textureIndex(pack, folder) {
    const index = new Map();
    for (const fullPath of filesIn(path.join(pack, 'textures', folder)).sort()) {
        const filename = path.basename(fullPath);
        if (!/\.(png|tga)$/i.test(filename) || /_(mers|mer|normal|heightmap)\.tga$/i.test(filename)) continue;
        for (const key of [path.relative(pack, fullPath), filename]) {
            const normalized = normalizeKey(key);
            if (!index.has(normalized)) index.set(normalized, fullPath);
        }
    }
    return index;
}

function firstTile(image) {
    if (image.height <= image.width || image.height % image.width !== 0) return image;
    return { ...image, height: image.width, pixels: image.pixels.subarray(0, image.width * image.width * 4) };
}

const itemAliases = {
    baked_potato: 'potato_baked', bed: 'bed_red', beef: 'beef_raw', bell: 'villagebell', bone_meal: 'dye_powder_white',
    book: 'book_normal', bow: 'bow_standby', bucket: 'bucket_empty', chicken: 'chicken_raw',
    clock: 'clock_item', cocoa_beans: 'dye_powder_brown', cod: 'fish_raw', compass: 'compass_item',
    cooked_cod: 'fish_cooked', cooked_salmon: 'fish_salmon_cooked', crossbow: 'crossbow_standby',
    dragon_breath: 'dragons_breath', empty_map: 'map_empty', enchanted_book: 'book_enchanted',
    enchanted_golden_apple: 'apple_golden', fermented_spider_eye: 'spider_eye_fermented',
    filled_map: 'map_filled', fire_charge: 'fireball', firework_rocket: 'fireworks', firework_star: 'fireworks_charge',
    fishing_rod: 'fishing_rod_uncast', glass_bottle: 'potion_bottle_empty',
    glistering_melon_slice: 'melon_speckled', glow_ink_sac: 'dye_powder_glow', golden_apple: 'apple_golden',
    golden_carrot: 'carrot_golden', heart_of_the_sea: 'heartofthesea_closed', ink_sac: 'dye_powder_black',
    iron_chain: 'chain',
    lapis_lazuli: 'dye_powder_blue', lingering_potion: 'potion_bottle_lingering',
    lodestone_compass: 'lodestonecompass_item', melon_slice: 'melon', minecart: 'minecart_normal',
    mutton: 'mutton_raw', nautilus_shell: 'nautilus', oak_sign: 'sign', poisonous_potato: 'potato_poisonous',
    popped_chorus_fruit: 'chorus_fruit_popped', porkchop: 'porkchop_raw', potion: 'potion_bottle_drinkable',
    pufferfish: 'fish_pufferfish_raw', rabbit: 'rabbit_raw', recovery_compass: 'recovery_compass_item',
    redstone: 'redstone_dust', salmon: 'fish_salmon_raw', slime_ball: 'slimeball',
    splash_potion: 'potion_bottle_splash', sugar_cane: 'reeds', totem_of_undying: 'totem',
    tropical_fish: 'fish_clownfish_raw', tropical_fish_bucket: 'bucket_tropical',
    turtle_scute: 'turtle_shell_piece', writable_book: 'book_writable',
};

function itemKeys(id) {
    const keys = [id, itemAliases[id], id.startsWith('waxed_') ? id.slice(6) : undefined];
    const reversed = id.match(/^(.+)_(boat|bucket|bundle|harness|minecart|seeds|sign|dye)$/);
    if (reversed) {
        const [, value, group] = reversed;
        const alternate = { dark_oak: 'darkoak', light_gray: 'silver' }[value] ?? value;
        const prefix = group === 'dye' ? 'dye_powder' : group;
        if (group === 'dye') keys.push(prefix + '_' + alternate + '_new');
        keys.push(prefix + '_' + value, prefix + '_' + alternate);
    }
    const egg = id.match(/^(.+)_spawn_egg$/)?.[1];
    if (egg) {
        const alternate = {
            magma_cube: 'lava_slime', mooshroom: 'mushroomcow', tropical_fish: 'clownfish', zombie_pigman: 'pigzombie',
        }[egg] ?? egg;
        keys.push('spawn_egg_' + egg, 'spawn_egg_' + alternate, 'egg_' + alternate, 'egg_' + alternate.replaceAll('_', ''));
    }
    if (id.startsWith('music_disc_')) keys.push(id.replace(/^music_disc_/, 'record_'));
    if (id.startsWith('cooked_')) keys.push(id.slice(7) + '_cooked');
    if (id.startsWith('golden_')) keys.push(id.replace(/^golden_/, 'gold_'));
    if (id.startsWith('wooden_')) keys.push(id.replace(/^wooden_/, 'wood_'));
    if (id.endsWith('_door')) keys.push('door_' + id.slice(0, -5).replace(/^wooden$/, 'wood'));
    return keys;
}

const terrainAliases = {
    grass_bottom: 'dirt', grass_carried_bottom: 'dirt', grass_carried_top: 'grass_top', grass_carried: 'grass_side_carried',
    flowing_water_grey: 'water_flow_grey', still_water_grey: 'water_still_grey',
    flowing_lava: 'lava_flow', still_lava: 'lava_still', piston_top: 'piston_top_normal',
    endframe_bottom: 'end_stone',
    red_flower: 'flower_rose', yellow_flower: 'flower_dandelion', sign: 'planks_oak', planks: 'planks_oak',
    wheat: 'wheat_stage_7', beetroot: 'beetroots_stage_3', carrots: 'carrots_stage_3', potatoes: 'potatoes_stage_3',
    azalea_leaves_flowered: 'azalea_leaves_flowers', azure_bluet: 'flower_houstonia', poppy: 'flower_rose',
    closed_eyeblossom: 'eyeblossom_dormant', open_eyeblossom: 'eyeblossom_blooming',
    short_grass: 'tallgrass_carried', tall_grass_top: 'double_plant_grass_top',
    tall_grass_bottom: 'double_plant_grass_bottom', large_fern_top: 'double_plant_fern_top',
    large_fern_bottom: 'double_plant_fern_bottom', rose_bush_top: 'double_plant_rose_top', rose_bush_bottom: 'double_plant_rose_bottom',
    peony_top: 'double_plant_paeonia_top', peony_bottom: 'double_plant_paeonia_bottom',
    lilac_top: 'double_plant_syringa_top', lilac_bottom: 'double_plant_syringa_bottom',
    sunflower_top: 'double_plant_sunflower_top', sunflower_bottom: 'double_plant_sunflower_bottom',
    cocoa: 'cocoa_stage_2', nether_wart: 'nether_wart_stage_2', torchflower_crop: 'torchflower_crop_stage_1',
    melon_stem: 'melon_stem_disconnected', pumpkin_stem: 'pumpkin_stem_disconnected',
    sweet_berry_bush_2: 'sweet_berry_bush_stage2', frog_spawn: 'frogspawn', pointed_dripstone_tip: 'pointed_dripstone_up_tip',
    suspicious_gravel: 'suspicious_gravel_0', suspicious_sand: 'suspicious_sand_0',
    pale_hanging_moss: 'pale_hanging_moss_tip', pitcher_plant_top: 'pitcher_crop_top_stage_4',
    pitcher_plant_bottom: 'pitcher_crop_bottom_stage_4', cut_sandstone: 'sandstone_smooth',
    big_oak_leaves: 'leaves_big_oak', big_oak_leaves_carried: 'leaves_big_oak_carried',
    frosted_ice: 'frosted_ice_0', turtle_egg: 'turtle_egg_not_cracked', sulfur_spike: 'sulfur_spike_up_tip',
    border_block: 'border', bed_bottom: 'planks_oak', farmland: 'farmland_dry', farmland_side: 'dirt',
    wet_sponge: 'sponge_wet', honeycomb_block: 'honeycomb', pale_moss_carpet: 'pale_moss',
    stone_bricks: 'stonebrick', stone_brick: 'stonebrick', mossy_stone_bricks: 'stonebrick_mossy',
    mossy_stone_brick: 'stonebrick_mossy', chiseled_stone_bricks: 'stonebrick_carved', cracked_stone_bricks: 'stonebrick_cracked',
    end_stone_brick: 'end_bricks', end_stone_bricks: 'end_bricks', prismarine: 'prismarine_rough',
    dark_prismarine: 'prismarine_dark', prismarine_brick: 'prismarine_bricks',
    redsandstone_top: 'red_sandstone_top', redsandstone_side: 'red_sandstone_normal',
    redsandstone_bottom: 'red_sandstone_bottom', red_sandstone: 'red_sandstone_normal',
    sandstone: 'sandstone_normal', chiseled_red_sandstone: 'red_sandstone_carved',
    cut_red_sandstone: 'red_sandstone_smooth', smooth_red_sandstone: 'red_sandstone_top',
    smooth_sandstone: 'sandstone_top', smooth_stone: 'stone_slab_top', normal_stone: 'stone',
    chiseled_quartz_block_side: 'quartz_block_chiseled', chiseled_quartz_block_top: 'quartz_block_chiseled_top',
    quartz_pillar_top: 'quartz_block_lines_top', quartz_pillar_side: 'quartz_block_lines',
    quartz: 'quartz_block_side', smooth_quartz: 'quartz_block_bottom', purpur: 'purpur_block',
    comparator_stone_slab: 'stone_slab_side', repeater_floor: 'stone_slab_side',
    creaking_heart_side: 'creaking_heart_side_inactive', creaking_heart_top: 'creaking_heart_top_inactive',
    dried_kelp_block_side_a: 'dried_kelp_side_a', dried_kelp_block_side_b: 'dried_kelp_side_b', dried_kelp_block_top: 'dried_kelp_top',
    mushroom_stem: 'mushroom_block_skin_stem', brown_mushroom_block: 'mushroom_block_skin_brown',
    red_mushroom_block: 'mushroom_block_skin_red', shelf_mushroom: 'shelf_mushroom_small',
    conduit: 'conduit_base', chain: 'chain1',
};

const blockAliases = {
    grass_block: 'grass', iron_chain: 'chain', underwater_tnt: 'tnt', underwater_torch: 'torch',
    flowing_water: 'water', flowing_lava: 'lava',
};

const woodNames = { dark_oak: 'big_oak', pale_oak: 'pale_oak' };

function terrainKeys(key) {
    const keys = [key, terrainAliases[key]];
    if (key.startsWith('flattened_')) return [...keys, ...terrainKeys(key.slice(10))];
    if (key.startsWith('infested_')) return [...keys, ...terrainKeys(key.slice(9))];
    if (key.startsWith('stair_')) keys.push(key.slice(6));
    let match = key.match(/^(?:wood_([a-z_]+)|([a-z_]+)_planks)$/);
    if (match) keys.push('planks_' + (woodNames[match[1] ?? match[2]] ?? match[1] ?? match[2]), (match[1] ?? match[2]) + '_planks');
    match = key.match(/^(.+)_log(?:_(top|side))?$/);
    if (match) keys.push('log_' + (woodNames[match[1]] ?? match[1]) + (match[2] === 'top' ? '_top' : ''));
    match = key.match(/^(.+)_(sapling|leaves)(_carried)?$/);
    if (match) {
        const [, wood, part, carried = ''] = match;
        const legacyWood = wood === 'dark_oak' && part === 'sapling' ? 'roofed_oak' : woodNames[wood] ?? wood;
        keys.push(part + '_' + legacyWood + carried, part + '_' + wood + carried);
    }
    match = key.match(/^(stripped_)?(.+)_wood$/);
    if (match) {
        const log = (match[1] ?? '') + match[2] + '_log';
        keys.push(log, log + '_side', 'log_' + (woodNames[match[2]] ?? match[2]));
    }
    match = key.match(/^(dead_)?(tube|brain|bubble|fire|horn)_coral(_block|_fan|_wall_fan)?$/);
    if (match) {
        const color = { tube: 'blue', brain: 'pink', bubble: 'purple', fire: 'red', horn: 'yellow' }[match[2]];
        const type = match[3]?.endsWith('fan') ? '_fan' : match[3] === '_block' ? '' : '_plant';
        keys.push('coral' + type + '_' + color + (match[1] ? '_dead' : ''));
    }
    match = key.match(/^(.+?)_(wool|concrete|concrete_powder|terracotta|stained_glass|stained_glass_pane|glazed_terracotta|shulker_box)$/);
    if (match) {
        const color = match[1] === 'light_gray' ? 'silver' : match[1];
        const prefix = {
            wool: 'wool_colored', terracotta: 'hardened_clay_stained', stained_glass: 'glass',
            stained_glass_pane: 'glass', shulker_box: 'shulker_top',
        }[match[2]] ?? match[2];
        keys.push(prefix + '_' + color, prefix + '_' + match[1]);
    }
    if (key.endsWith('_off')) keys.push(key.slice(0, -4));
    if (/^(allium|blue_orchid|cornflower|dandelion|lily_of_the_valley|oxeye_daisy|wither_rose)$/.test(key)) {
        keys.push('flower_' + key);
    }
    match = key.match(/^(red|orange|white|pink)_tulip$/);
    if (match) keys.push('flower_tulip_' + match[1]);
    keys.push(...({ granite: ['stone_granite'], andesite: ['stone_andesite'], diorite: ['stone_diorite'],
        polished_granite: ['stone_granite_smooth'], polished_andesite: ['stone_andesite_smooth'],
        polished_diorite: ['stone_diorite_smooth'], mossy_cobblestone: ['cobblestone_mossy'],
    }[key] ?? []));
    return keys;
}

function doorKeys(id, upper) {
    const type = id.replace(/^waxed_/, '').replace(/_door$/, '').replace(/^wooden$/, 'wood');
    const stem = upper ? 'upper' : 'lower';
    return [type + '_door_' + (upper ? 'top' : 'bottom'), type + '_door_' + stem, 'door_' + type + '_' + stem];
}

function openBedrockEffects(source, pack) {
    const icons = new Map();
    for (const folder of ['gui/newgui/mob_effects', 'ui']) {
        const directory = path.join(pack, 'textures', folder);
        if (!fs.existsSync(directory)) continue;
        for (const filename of fs.readdirSync(directory)) {
            const id = filename.match(/^([a-z0-9_]+)_effect\.png$/i)?.[1].toLowerCase();
            // The frozen overlay covers the screen and is separate from the freezing icon.
            if (id && id !== 'frozen') icons.set(id, path.join(directory, filename));
        }
    }
    const catalog = path.join(source, 'metadata', 'vanilladata_modules', 'mojang-effects.json');
    const entries = readPackJson(catalog, {}).data_items;
    const ids = entries ? entries.map(entry => entry.name.replace(/^minecraft:/, '')) : [...icons.keys()];
    return { ids: [...new Set(ids)].sort(), effectIcons: icons };
}

function openBedrock(source, mode, mobFolder) {
    const pack = path.join(source, 'resource_pack');
    if (mode === 'entities') {
        const actors = openBedrockMobs(source, pack, readPackJson, filesIn);
        const docs = readPackJson(path.join(source, 'metadata/doc_modules/addons.json'), {});
        // The vanilla registry omits runtime entities such as evocation_fang and falling_block.
        const extra = docs.nodes?.find(section => section.name === 'Entities')?.nodes ?? [];
        const names = [...(actors.registered ?? actors.clients.keys()), ...extra.map(entry => entry.name)];
        const ids = names.map(name => name.replace(/^minecraft:/, '')).filter(id => id !== 'undefined_test_only');
        return { ids: [...new Set(ids)].sort(), actors, items: openBedrock(source, 'items'), mobFolder };
    }
    if (mode === 'effects') return openBedrockEffects(source, pack);
    if (mode === 'mobs') return openBedrockMobs(source, pack, readPackJson, filesIn);
    const textures = {
        block: textureIndex(pack, 'blocks'), item: textureIndex(pack, 'items'), entity: textureIndex(pack, 'entity'),
    };
    const atlas = {
        block: readPackJson(path.join(pack, 'textures', 'terrain_texture.json'), {}).texture_data ?? {},
        item: readPackJson(path.join(pack, 'textures', 'item_texture.json'), {}).texture_data ?? {},
    };
    const blocks = readPackJson(path.join(pack, 'blocks.json'), {});
    const catalog = kind => {
        const file = path.join(source, 'metadata', 'vanilladata_modules', 'mojang-' + kind + '.json');
        return readPackJson(file).data_items;
    };
    const blockIds = new Set(catalog('blocks').map(entry => entry.name.replace(/^minecraft:/, '')));
    const ids = mode === 'blocks' ? [...blockIds]
        : catalog('items').map(entry => (entry.command_name ?? entry.name).replace(/^minecraft:/, ''));
    const itemIcons = new Map();
    for (const file of filesIn(path.join(source, 'behavior_pack', 'items')).filter(file => file.endsWith('.json'))) {
        const item = readPackJson(file)['minecraft:item'];
        const icon = item?.components?.['minecraft:icon'];
        const texture = typeof icon === 'string' ? icon : icon?.textures?.default ?? icon?.texture;
        if (texture && item.description?.identifier) itemIcons.set(item.description.identifier, texture);
    }
    const images = new Map();
    function image(file) {
        if (!images.has(file)) {
            const data = fs.readFileSync(file);
            images.set(file, file.endsWith('.tga') ? decodeTga(data) : decode(data));
        }
        return images.get(file);
    }
    function find(kind, candidates) {
        for (const key of candidates) {
            if (typeof key !== 'string' || !key) continue;
            const registered = fromAtlas(atlas[kind]?.[key] ?? atlas[kind]?.[key.replace(/^minecraft:/, '')]);
            const direct = textures[kind].get(normalizeKey(key));
            const found = (registered && textures[kind].get(normalizeKey(registered))) ?? direct;
            if (found) return found;
        }
        return undefined;
    }
    const geometry = id => readPackJson(path.join(pack, 'models', 'blocks', id + '.geo.json'), {})['minecraft:geometry']?.[0];
    const shelfModel = geometry('shelf_mushroom_small');
    return { ids: [...new Set(ids)].sort(), blockIds, blocks, itemIcons, image, find, shelfModel,
        strawBedHead: geometry('straw_bed_head'), strawBedFoot: geometry('straw_bed_foot') };
}

function blockTextures(assets, id, carried) {
    const original = id.replace(/^hard_(?=.*glass)/, '').replace(/^waxed_(?=.*(?:copper|lightning_rod))/, '');
    const alias = blockAliases[original] ?? original;
    const info = assets.blocks[id] ?? assets.blocks[alias] ?? {};
    // These carried textures describe individual parts, not the complete model.
    const useCarriedTexture = carried && !['end_portal_frame', 'sculk_sensor', 'calibrated_sculk_sensor', 'dried_ghast'].includes(id);
    const supplied = (useCarriedTexture ? info.carried_textures : undefined) ?? info.textures;
    const isDoor = /(?:^|_)door$/.test(id);
    const faces = {};
    for (const direction of directions) {
        const reference = typeof supplied === 'string' ? supplied : supplied?.[direction]
            ?? (direction === 'north' ? supplied?.front : undefined) ?? supplied?.side ?? supplied?.all;
        const keys = reference ? terrainKeys(reference) : [];
        const material = original.replace(/_(double_slab|slab|stairs|wall)$/, '');
        if (isDoor) keys.unshift(...doorKeys(id, true));
        if (alias === 'grass') {
            if (direction === 'up') keys.unshift('grass_top');
            else if (direction !== 'down') keys.unshift('grass_side_carried');
        }
        if (id === 'sticky_piston' && direction === 'up') keys.unshift('piston_top_sticky');
        if (id === 'bed') keys.unshift('bed_feet_' + (direction === 'up' ? 'top' : direction === 'north' ? 'end' : 'side'));
        if (id === 'dried_ghast') {
            const side = { north: 'front', south: 'back', east: 'right', west: 'left', up: 'top', down: 'bottom' }[direction];
            keys.unshift('dried_ghast_state_1_' + side);
        }
        if (id === 'sniffer_egg') {
            const side = { up: 'top', down: 'bottom' }[direction] ?? direction;
            keys.unshift('sniffer_egg_not_cracked_' + side);
        }
        if (/(?:comparator|repeater)$/.test(id) && direction === 'up') {
            keys.unshift(original.replace(/^(?:un)?powered_/, '') + (id.startsWith('powered_') ? '_on' : '_off'));
        }
        const sign = original.match(/^(?:(.+)_)?(?:standing|wall|hanging)_sign$/);
        if (sign) keys.push(...terrainKeys((sign[1] === 'darkoak' ? 'dark_oak' : sign[1] ?? 'oak') + '_planks'));
        faces[direction] = assets.find('block', [...keys, ...terrainKeys(original), ...terrainKeys(alias),
            original + '_' + (direction === 'up' ? 'top' : direction === 'down' ? 'bottom' : 'side'),
            ...terrainKeys(material)]);
    }
    if (id === 'dispenser' || id === 'dropper') {
        const front = assets.find('block', [id + '_front_horizontal']);
        // The current packs use the furnace's plain stone textures for these faces.
        const side = assets.find('block', [id + '_side', 'furnace_side']);
        const top = assets.find('block', [id + '_top', 'furnace_top']) ?? side;
        if (front && side) return { north: front, south: side, east: side, west: side, up: top, down: top };
    }
    const frontInSouth = id === 'calibrated_sculk_sensor' || (id !== 'dried_ghast'
        && typeof supplied?.south === 'string' && /front|face/.test(supplied.south)
        && !/front|face/.test(supplied.north ?? ''));
    if (frontInSouth) {
        [faces.north, faces.south] = [faces.south, faces.north];
        [faces.east, faces.west] = [faces.west, faces.east];
    }
    return faces;
}

function geometryFor(assets, id, textures, carried) {
    const alternative = textures.north ?? textures.up ?? Object.values(textures).find(Boolean);
    const terrain = (from, to, useCrop = false) => ({
        from, to,
        faces: Object.fromEntries(directions.map(direction => [direction, {
            texture: textures[direction] ?? alternative,
            ...(useCrop ? {} : { uv: [0, 0, 16, 16] }),
            tintindex: /^grass(_block)?$/.test(id) && direction === 'up' ? 0 : undefined,
        }])),
    });
    if (/(?:^|_)door$/.test(id)) {
        const lower = assets.find('block', doorKeys(id, false));
        if (lower) {
            const bottom = box([0, 0, 7], [16, 16, 9], lower);
            return [bottom, terrain([0, 16, 7], [16, 32, 9])];
        }
    }
    const decorated = decorationGeometry(assets, id, alternative, terrain);
    if (decorated) return decorated;
    if (!carried) {
        if (id === 'spore_blossom') {
            const petals = sporeBlossomGeometry(assets);
            if (petals) return petals;
        }
        const detail = detailedBlockGeometry(assets, id, textures, alternative, terrain);
        if (detail) return detail;
        if (smallFlowers.has(id) || /^(?:red_shrub|tall_dry_grass)$/.test(id)) return crossedTexture(alternative);
    }
    if (/(?:standing|wall|hanging)_sign$/.test(id)) {
        const front = terrain([0, 7, 7], [16, 15, 9], true);
        if (id.endsWith('wall_sign')) return [front];
        if (id.endsWith('hanging_sign')) return [
            front, terrain([3, 15, 7.5], [4, 20, 8.5], true), terrain([12, 15, 7.5], [13, 20, 8.5], true),
        ];
        return [front, terrain([7, 0, 7], [9, 8, 9], true)];
    }
    if (/_stairs$/.test(id)) return [terrain([0, 0, 0], [16, 8, 16], true), terrain([0, 8, 8], [16, 16, 16], true)];
    if (id === 'end_portal_frame') return [terrain([0, 0, 0], [16, 13, 16], true)];
    if (/^daylight_detector(?:_inverted)?$/.test(id)) return [terrain([0, 0, 0], [16, 6, 16], true)];
    if (id === 'heavy_core') {
        const core = textureBox([4, 0, 4], [12, 8, 12], alternative, [0, 8, 8, 16], [0, 0, 8, 8]);
        core.faces.down.uv = [8, 0, 16, 8];
        return [core];
    }
    if (id === 'sculk_sensor' || id === 'calibrated_sculk_sensor') {
        return sensorGeometry(assets, terrain, id === 'calibrated_sculk_sensor');
    }
    if (id === 'dried_ghast') return driedGhastGeometry(assets, textures, alternative);
    if (id === 'composter') return composterGeometry(terrain, textures.down ?? alternative);
    if (id === 'conduit') return [entityBox([5, 5, 5], [11, 11, 11], alternative, [24, 12], [0, 0], [6, 6, 6])];
    if (id === 'big_dripleaf') {
        const dripleaf = dripleafGeometry(assets);
        if (dripleaf) return dripleaf;
    }
    if (id === 'grindstone') {
        const grindstone = grindstoneGeometry(assets);
        if (grindstone) return grindstone;
    }
    if (/slab/.test(id) && !/double/.test(id)) return [terrain([0, 0, 0], [16, 8, 16], true)];
    if (/trapdoor$/.test(id)) return [terrain([0, 0, 0], [16, 3, 16])];
    if (/(?:carpet|pressure_plate|snow_layer|wire|rail|frog_spawn|comparator|repeater)$/.test(id)) {
        return [terrain([0, 0, 0], [16, 1, 16])];
    }
    if (/_button$/.test(id)) return [terrain([5, 0, 6], [11, 2, 10], true)];
    if (id === 'turtle_egg' || id === 'sniffer_egg') return [terrain([4, 0, 4], [12, 10, 12])];
    if (id.endsWith('lightning_rod')) {
        const cap = textureBox([6, 12, 6], [10, 16, 10], alternative, [0, 0, 4, 4], [4, 4, 0, 0]);
        const stem = textureBox([7, 0, 7], [9, 12, 9], alternative, [0, 4, 2, 16], [0, 4, 2, 6]);
        return [cap, stem];
    }
    if (id === 'end_rod') return [
        textureBox([6, 0, 6], [10, 1, 10], alternative, [2, 6, 6, 7], [2, 2, 6, 6]),
        textureBox([7, 1, 7], [9, 16, 9], alternative, [0, 0, 2, 15], [2, 0, 4, 2]),
    ];
    if (/(?:^|_)fence_gate$/.test(id)) {
        return fenceGateGeometry(terrain, id === 'bamboo_fence_gate' && path.basename(alternative) === 'bamboo_fence_gate.png' ? alternative : null);
    }
    if (fencePattern.test(id)) {
        return fenceGeometry(terrain, id === 'bamboo_fence' && path.basename(alternative) === 'bamboo_fence.png' ? alternative : null);
    }
    if (/_wall$/.test(id)) return [terrain([4, 0, 4], [12, 16, 12], true), terrain([0, 0, 5], [16, 13, 11], true)];
    if (/(?:_pane|iron_bars)$/.test(id)) return [terrain([0, 0, 7.5], [16, 16, 8.5], true)];
    if (/^(?:flowing_)?(?:water|lava)$/.test(id)) return [terrain([0, 0, 0], [16, 14, 16])];
    if (/^(?:rose_bush|lilac|peony|large_fern|tall_grass|sunflower|pitcher_plant)$/.test(id) && textures.up && textures.down) {
        const tint = !carried && /^(?:large_fern|tall_grass)$/.test(id) ? 0 : undefined;
        return [...crossedTexture(textures.down, 0, tint), ...crossedTexture(textures.up, 16, tint)];
    }
    if (/(?:cluster|amethyst_bud|sapling|torch|mushroom|fungus|roots|flower|tulip|bush|fern|seagrass|reeds|wheat|_crop|coral|coral_fan|stem|eyeblossom|short_grass|beetroot|carrots|potatoes|nether_wart|pale_hanging_moss)$/.test(id)
        || /^(?:allium|azure_bluet|lily_of_the_valley|poppy|oxeye_daisy|blue_orchid)$/.test(id)) {
        if (!/chorus_(?:flower|plant)|mushroom_stem|mangrove_roots|^(?:stripped_)?(?:crimson|warped)_stem$/.test(id)) {
            return crossedTexture(alternative);
        }
    }
    return [terrain([0, 0, 0], [16, 16, 16])];
}

function fenceGeometry(terrain, bamboo) {
    const rails = [[-2, 0], [4, 12], [16, 18]];
    return [
        ...[0, 12].map(x => {
            const from = [x, 0, 6];
            const to = [x + 4, 16, 10];
            return bamboo ? textureBox(from, to, bamboo, [0, 0, 4, 16], [4, 0, 8, 4]) : terrain(from, to, true);
        }),
        ...[6, 12].flatMap(y => rails.map(([start, end]) => {
            const from = [start, y, 7];
            const to = [end, y + 3, 9];
            if (!bamboo) return terrain(from, to, true);
            const length = end - start;
            const longSide = [8, 0, 8 + length, 3];
            const shortSide = [13, 4, 15, 7];
            const top = [11, 7, 13, 7 + length];
            const rail = box(from, to, bamboo, { north: longSide, south: longSide, east: shortSide, west: shortSide, up: top, down: top });
            rail.faces.up.rotation = 90;
            rail.faces.down.rotation = 90;
            return rail;
        })),
    ];
}

function fenceGateGeometry(terrain, bamboo) {
    function post(x, height, bottom, uv) {
        const from = [x, bottom, 7];
        const to = [x + 2, bottom + height, 9];
        return bamboo ? textureBox(from, to, bamboo, uv, [0, 0, 2, 2]) : terrain(from, to, true);
    }
    return [
        post(0, 11, 5, [0, 1, 2, 12]), post(14, 11, 5, [0, 1, 2, 12]),
        post(6, 9, 6, [8, 2, 10, 11]), post(8, 9, 6, [11, 2, 13, 11]),
        ...[2, 10].flatMap(x => [6, 12].map(y => {
            const from = [x, y, 7];
            const to = [x + 4, y + 3, 9];
            const strip = y === 6 ? 9 : 3;
            return bamboo ? textureBox(from, to, bamboo, [3, strip, 7, strip + 3], [3, 1, 7, 3])
                : terrain(from, to, true);
        })),
    ];
}

function composterGeometry(terrain, inside) {
    const bottom = box([0, 0, 0], [16, 2, 16], inside);
    return [
        bottom,
        terrain([0, 0, 0], [2, 16, 16], true), terrain([14, 0, 0], [16, 16, 16], true),
        terrain([2, 0, 0], [14, 16, 2], true), terrain([2, 0, 14], [14, 16, 16], true),
    ];
}

function dripleafGeometry(assets) {
    const top = assets.find('block', ['big_dripleaf_top']);
    const side = assets.find('block', ['big_dripleaf_side2']);
    const tip = assets.find('block', ['big_dripleaf_side1']);
    const stem = assets.find('block', ['big_dripleaf_stem']);
    if (!top || !side || !tip || !stem) return undefined;
    const sheet = (from, to, surfaces, texture, uv) => ({
        from, to, faces: Object.fromEntries(surfaces.map(name => [name, { texture, uv }])),
    });
    return [
        sheet([0, 15, 0], [16, 15, 16], ['up', 'down'], top, [0, 0, 16, 16]),
        sheet([0, 11, 0], [16, 15, 0], ['north', 'south'], tip, [0, 0, 16, 4]),
        ...[0, 16].map(x => sheet([x, 11, 0], [x, 15, 16], ['east', 'west'], side, [0, 0, 16, 4])),
        ...[-45, 45].map(angle => ({
            ...sheet([5, 0, 12], [11, 15, 12], ['north', 'south'], stem, [3, 0, 14, 16]),
            rotation: { origin: [8, 8, 12], axis: 'y', angle, rescale: true },
        })),
    ];
}

function grindstoneGeometry(assets) {
    const wood = assets.find('block', ['grindstone_leg', 'log_big_oak', 'dark_oak_log']);
    const pivot = assets.find('block', ['grindstone_pivot']);
    const tread = assets.find('block', ['grindstone_round']);
    const side = assets.find('block', ['grindstone_side']);
    if (!wood || !pivot || !tread || !side) return undefined;
    const stone = box([4, 4, 2], [12, 16, 14], tread, Object.fromEntries(directions.map(name => [name, [0, 0, 8, 12]])));
    for (const name of ['east', 'west']) stone.faces[name] = { texture: side, uv: [0, 0, 12, 12] };
    return [
        stone,
        ...[2, 12].flatMap(x => [
            box([x, 0, 6], [x + 2, 7, 10], wood, {
                north: [x, 9, x + 2, 16], south: [x, 9, x + 2, 16],
                east: [6, 9, 10, 16], west: [6, 9, 10, 16],
            }),
            box([x, 7, 5], [x + 2, 13, 11], pivot, {
                north: [6, 0, 8, 6], south: [6, 0, 8, 6], east: [0, 0, 6, 6], west: [0, 0, 6, 6],
                up: [8, 0, 10, 6], down: [8, 0, 10, 6],
            }),
        ]),
    ];
}

function sensorGeometry(assets, terrain, calibrated) {
    const elements = [terrain([0, 0, 0], [16, 8, 16], true)];
    const tendril = assets.find('block', ['sculk_sensor_tendril_inactive']);
    if (tendril) {
        for (const x of [3, 13]) {
            for (const z of [3, 13]) {
                const turn = (x === 3) === (z === 3) ? 45 : -45;
                const normalUV = [4, 8, 12, 16];
                const flippedUV = [12, 8, 4, 16];
                elements.push({
                    from: [x - 4, 8, z], to: [x + 4, 16, z],
                    rotation: { origin: [x, 12, z], axis: 'y', angle: turn },
                    faces: {
                        north: { texture: tendril, uv: x === 3 ? normalUV : flippedUV },
                        south: { texture: tendril, uv: x === 3 ? flippedUV : normalUV },
                    },
                });
            }
        }
    }
    const amethyst = calibrated && assets.find('block', ['calibrated_sculk_sensor_amethyst']);
    if (amethyst) {
        const face = { texture: amethyst, uv: [0, 4, 16, 16] };
        const rotation = { origin: [8, 9, 8], axis: 'y', angle: 45, rescale: true };
        elements.push(
            { from: [8, 8, 0], to: [8, 20, 16], rotation, faces: { east: face, west: face } },
            { from: [0, 8, 8], to: [16, 20, 8], rotation, faces: { north: face, south: face } },
        );
    }
    return elements;
}

function driedGhastGeometry(assets, textures, alternative) {
    const head = {
        from: [3, 0, 3], to: [13, 10, 13],
        faces: Object.fromEntries(directions.map(name => [name, {
            texture: textures[name] ?? alternative,
            uv: name === 'down' ? [10, 0, 0, 10] : [0, 0, 10, 10],
            rotation: name === 'up' ? 180 : 0,
        }])),
    };
    const tentacles = assets.find('block', ['dried_ghast_state_1_tentacles']);
    if (!tentacles) return [head];
    const limbs = [
        [[0, 0, 5], [3, 1, 7], [1, 1.5, 2.5, 2], [2.5, 1.5, 1.5, 0]],
        [[0, 0, 9], [3, 1, 11], [1, 3.5, 2.5, 4], [2.5, 3.5, 1.5, 2]],
        [[13, 0, 5], [16, 1, 7], [2.5, 7.5, 1, 8], [2.5, 6, 1.5, 7.5]],
        [[13, 0, 9], [16, 1, 11], [2.5, 5.5, 1, 6], [2.5, 4, 1.5, 5.5]],
        [[9, 0, 13], [11, 1, 16], [6, 2.5, 5, 3], [6, 2.5, 7.5, 1.5]],
        [[5, 0, 13], [7, 1, 16], [6, 1, 5, 1.5], [6, 1, 7.5, 0]],
    ];
    return [head, ...limbs.map(([from, to, side, top]) => {
        const part = textureBox(from, to, tentacles, side, top);
        part.faces.up.rotation = 90;
        return part;
    })];
}

const entityTextureAliases = {
    'entity/chest/copper': 'entity/chest/copper_default',
    'entity/player/wide/steve': 'entity/steve',
    'entity/creeper/creeper': 'entity/skulls/creeper',
    'entity/zombie/zombie': 'entity/skulls/zombie',
    'entity/skeleton/skeleton': 'entity/skulls/skeleton',
    'entity/skeleton/wither_skeleton': 'entity/skulls/wither_skeleton',
    'entity/enderdragon/dragon': 'entity/dragon/dragon',
};

function renderBedrockEntityBlock(assets, id, size) {
    const get = reference => assets.find('entity', ['textures/' + (entityTextureAliases[reference] ?? reference)]);
    const special = specialBlock(id, reference => Boolean(get(reference)));
    if (!special?.elements.every(element => Object.values(element.faces).every(face => get(face.texture)))) return undefined;
    const faces = modelFaces(special.elements, { y: 180 }, reference => assets.image(get(reference)),
        () => special.tint ?? 0xffffff);
    const result = render(faces, size);
    return result.visible ? { png: result.png, method: 'bedrock_entity_model' } : undefined;
}

function indexedSprite(assets, texture, size, method, animatedBlockTexture = false) {
    const source = assets.image(texture);
    const image = animatedBlockTexture ? firstTile(source) : source;
    const extent = Math.min(size, Math.max(image.width, image.height) * (size / 16));
    return { png: encode(size, size, placeSprite(image, size, extent)), method };
}

const itemBlockSprites = {
    activator_rail: 'rail_activator',
    detector_rail: 'rail_detector',
    golden_rail: 'rail_golden',
    iron_bars: 'iron_bars',
    pointed_dripstone: 'pointed_dripstone_up_tip',
    rail: 'rail_normal',
    sculk_vein: 'sculk_vein',
    short_dry_grass: 'short_dry_grass',
    sulfur_spike: 'sulfur_spike_up_tip',
    tall_dry_grass: 'tall_dry_grass',
    tall_grass: 'double_plant_grass_carried',
    twisting_vines: 'twisting_vines_base',
    waterlily: 'carried_waterlily',
    weeping_vines: 'weeping_vines_plant',
};

const smallFlowers = new Set([
    'allium', 'azure_bluet', 'blue_orchid', 'cactus_flower', 'closed_eyeblossom', 'cornflower',
    'dandelion', 'golden_dandelion', 'lily_of_the_valley', 'open_eyeblossom', 'orange_tulip',
    'oxeye_daisy', 'pink_tulip', 'poppy', 'red_tulip', 'torchflower', 'white_tulip', 'wither_rose', 'yellow_flower',
]);

function shelfMushroomItem(assets, size) {
    const model = assets.shelfModel;
    const texture = assets.find('block', ['shelf_mushroom_small']);
    if (!model || !texture) return undefined;
    const elements = geometryCuboids(model, texture, [8, 0, 8], false);
    const faces = modelFaces(elements, {}, assets.image, () => 0xffffff);
    const gui = model.item_display_transforms?.gui;
    const result = gui?.fit_to_frame === false
        ? render(inventoryFaces(faces, gui), size, inventoryView) : render(faces, size);
    return result.visible ? { png: result.png, method: 'bedrock_inventory_geometry' } : undefined;
}

function sporeBlossomGeometry(assets) {
    const base = assets.find('block', ['spore_blossom_base']);
    const petal = assets.find('block', ['spore_blossom']);
    if (!base || !petal) return undefined;
    const petalPlanes = [
        { from: [8, 15.7, 0], to: [24, 15.7, 16], axis: 'z', angle: -22.5, uv: [0, 0, 16, 16], turn: 90 },
        { from: [-8, 15.7, 0], to: [8, 15.7, 16], axis: 'z', angle: 22.5, uv: [0, 0, 16, 16], turn: 270 },
        { from: [0, 15.7, 8], to: [16, 15.7, 24], axis: 'x', angle: 22.5, uv: [16, 16, 0, 0] },
        { from: [0, 15.7, -8], to: [16, 15.7, 8], axis: 'x', angle: -22.5, uv: [0, 0, 16, 16] },
    ];
    return [
        { from: [1, 15.9, 1], to: [15, 15.9, 15], faces: { up: { texture: base, uv: [1, 1, 15, 15] } } },
        ...petalPlanes.map(({ from, to, axis, angle, uv, turn }) => ({
            from, to, shade_direction_override: 'up',
            rotation: { axis, angle, origin: [8, 16, 8] },
            faces: { up: { texture: petal, uv, rotation: turn } },
        })),
    ];
}

function sporeBlossomItem(assets, size) {
    const elements = sporeBlossomGeometry(assets);
    if (!elements) return undefined;
    const faces = modelFaces(elements, {}, assets.image, () => 0xffffff);
    const gui = { rotation: [30, 225, 0], translation: [0, -2, 0], scale: [0.55, 0.55, 0.55] };
    const result = render(inventoryFaces(faces, gui), size, inventoryView);
    return result.visible ? { png: result.png, method: 'bedrock_inventory_geometry' } : undefined;
}

function bedrockBlock(assets, id, size, carried = false) {
    if (invisible.has(id)) return { png: render([], size).png, method: 'transparent' };
    if (/^(?:light_block_\d+|barrier|structure_void)$/.test(id)) {
        const symbol = assets.find('item', [id]);
        if (symbol) return indexedSprite(assets, symbol, size, 'bedrock_game_symbol');
    }
    if (/^(?:standing|wall)_banner$/.test(id)) {
        const banner = renderBedrockEntityBlock(assets, id === 'wall_banner' ? 'white_wall_banner' : 'white_banner', size);
        if (banner) return banner;
    }
    if (/(chest|golem_statue|_head|_skull)$/.test(id)) {
        const special = renderBedrockEntityBlock(assets, id, size);
        if (special) return special;
    }
    const useCarriedTextures = carried || fencePattern.test(id);
    let textures = blockTextures(assets, id, useCarriedTextures);
    if (useCarriedTextures && !Object.values(textures).some(Boolean)) textures = blockTextures(assets, id, false);
    if (!Object.values(textures).some(Boolean)) return { skipped: 'no_block_texture' };
    // The straw bed's authored head faces south. Align it with the regular bed.
    const orientation = !carried && id === 'straw_bed' ? { y: 180 } : {};
    const faces = modelFaces(geometryFor(assets, id, textures, carried), orientation,
        file => firstTile(assets.image(file)), tint => tintColors[tint] ?? tintColors[0]);
    const result = render(faces, size);
    return result.visible ? { png: result.png, method: 'bedrock_terrain' } : { skipped: 'empty_block_texture' };
}

function bedrockEffect(assets, id, size) {
    const file = assets.effectIcons.get(id);
    if (!file) return { skipped: 'no_effect_texture' };
    return renderEffectImage(decode(fs.readFileSync(file)), size);
}

function bedrockItem(assets, id, size, potionTexture) {
    if (potionTexture) return indexedSprite(assets, potionTexture, size, 'bedrock_item_texture');
    const definedIcon = assets.itemIcons.get('minecraft:' + id);
    const file = assets.find('item', [definedIcon, ...itemKeys(id)]);
    if (file && !isOpaqueTerrainTile(assets, id, file)) return indexedSprite(assets, file, size, 'bedrock_item_texture');
    const bars = id.match(/^(?:waxed_)?((?:(?:exposed|weathered|oxidized)_)?copper_bars)$/)?.[1];
    const flower = smallFlowers.has(id) ? terrainKeys(id) : [];
    const blockSprite = assets.find('block', [definedIcon, itemBlockSprites[id], bars, ...flower]);
    if (blockSprite) return indexedSprite(assets, blockSprite, size, 'bedrock_item_texture', true);
    if (id === 'shelf_mushroom') {
        const shelf = shelfMushroomItem(assets, size);
        if (shelf) return shelf;
    }
    if (id === 'spore_blossom') {
        const blossom = sporeBlossomItem(assets, size);
        if (blossom) return blossom;
    }
    if (id === 'banner') {
        const banner = renderBedrockEntityBlock(assets, 'white_banner', size);
        if (banner) return banner;
    }
    if (id === 'shield') {
        const texture = assets.find('entity', ['textures/entity/shield']);
        if (texture) {
            const shape = entityBox([2, 0, 7], [14, 22, 8], texture, [64, 64], [0, 0], [12, 22, 1]);
            const faces = modelFaces([shape], { y: 180 }, assets.image, () => 0xffffff);
            return { png: render(faces, size).png, method: 'bedrock_entity_model' };
        }
    }
    if (assets.blockIds.has(id)) {
        return bedrockBlock(assets, id, size, true);
    }
    return { skipped: 'no_item_texture' };
}

function isOpaqueTerrainTile(assets, id, file) {
    if (!assets.blockIds.has(id)) return false;
    const block = assets.find('block', [id]);
    if (!block) return false;
    const sprite = assets.image(file);
    const terrain = assets.image(block);
    return sprite.width === terrain.width && sprite.height === terrain.height
        && sprite.pixels.equals(terrain.pixels)
        && !sprite.pixels.some((value, index) => index % 4 === 3 && value < 255);
}

const entityModels = new Set([
    'evocation_fang', 'leash_knot', 'llama_spit', 'player', 'shulker_bullet',
    'thrown_trident', 'tripod_camera', 'wither_skull', 'wither_skull_dangerous',
]);
const entityTextures = {
    balloon: 'textures/ui/icon_balloon', fishing_hook: 'textures/entity/fishhook',
    xp_orb: 'textures/entity/experience_orb',
};
const entityItems = {
    agent: 'agent_spawn_egg', area_effect_cloud: 'lingering_potion', boat: 'oak_boat',
    breeze_wind_charge_projectile: 'wind_charge', chalkboard: 'chalkboard_large',
    chest_boat: 'oak_chest_boat', cushion: 'red_cushion', ender_crystal: 'end_crystal',
    eye_of_ender_signal: 'ender_eye', falling_block: 'sand', fireworks_rocket: 'firework_rocket',
    ice_bomb: 'ice_ball', item: 'diamond', lightning_bolt: 'lightning_rod', moving_block: 'piston',
    ominous_item_spawner: 'ominous_bottle', small_fireball: 'fire_charge',
    wind_charge_projectile: 'wind_charge', xp_bottle: 'experience_bottle',
};

function bedrockEntity({ actors, items, mobFolder }, id, size) {
    // The mob exporter writes both v2 villager types under their short names.
    const mobId = id === 'elder_guardian_ghost' ? 'elder_guardian'
        : actors.mobs.has(id + '_v2') ? id + '_v2' : id;
    if (actors.mobs.has(mobId)) {
        const fileId = mobId.replace(/^(villager|zombie_villager)_v2$/, '$1');
        const result = reuseMob(mobFolder, fileId, size) ?? bedrockMob(actors, mobId, size);
        return { ...result, fileId: id, state: { ...result.state, entity: 'minecraft:' + id, mobId } };
    }
    if (entityModels.has(id)) {
        const client = actors.clients.get('minecraft:' + id);
        const result = renderBedrockModel(actors, { id, client, baby: false }, size);
        if (!result.skipped) return { ...result, method: 'bedrock_entity_model' };
    }
    if (Object.hasOwn(entityTextures, id)) {
        const texture = entityTextures[id];
        const image = actors.image(texture);
        if (image) return entitySprite(image, texture, size, id === 'xp_orb');
    }
    let item = entityItems[id] ?? id;
    let result = bedrockItem(items, item, size);
    // Some packs list the ice entities before shipping their textures.
    const fallback = { ice_ball: 'snowball', ice_bomb: 'blue_ice', frostbite: 'packed_ice' };
    if (result.skipped && Object.hasOwn(fallback, id)) {
        item = fallback[id];
        result = bedrockItem(items, item, size);
    }
    return { ...result, method: item === id ? 'entity_item' : 'representative_item', itemId: 'minecraft:' + item };
}

module.exports = { openBedrock, bedrockEntity, bedrockBlock, bedrockItem, bedrockEffect };
