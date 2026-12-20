'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { reuseMob, entitySprite } = require('./entity-icons');
const { openJavaMobs, javaMob, renderJavaModel } = require('./java-mobs');
const { renderItem } = require('./inventory-renderer');

const models = {
    evoker_fangs: ['effects.EvokerFangsModel', 'illager/evoker_fangs', { yaw: 45 }],
    leash_knot: ['object.leash.LeashKnotModel', 'lead_knot/lead_knot'],
    llama_spit: ['animal.llama.LlamaSpitModel', 'llama/llama_spit'],
    shulker_bullet: ['object.projectile.ShulkerBulletModel', 'shulker/spark'],
    trident: ['object.projectile.TridentModel', 'trident/trident', { factory: 'createLayer', yaw: 45, roll: 42 }],
    player: ['player.PlayerModel', 'player/wide/steve', { factory: 'createMesh', mesh: [64, 64] }],
};
const sprites = {
    dragon_fireball: 'entity/enderdragon/dragon_fireball',
    fishing_bobber: 'entity/fishing/fishing_hook',
    experience_orb: 'entity/experience/experience_orb',
};
const representatives = {
    area_effect_cloud: 'lingering_potion', block_display: 'grass_block',
    breeze_wind_charge: 'wind_charge', cushion: 'red_cushion',
    eye_of_ender: 'ender_eye', falling_block: 'sand', fireball: 'fire_charge',
    interaction: 'barrier', item: 'diamond', item_display: 'item_frame',
    lightning_bolt: 'lightning_rod', mannequin: 'armor_stand', marker: 'structure_void',
    ominous_item_spawner: 'ominous_bottle', small_fireball: 'fire_charge',
    spawner_minecart: 'spawner', text_display: 'oak_sign', wither_skull: 'wither_skeleton_skull',
};

function openJavaEntities(source, assets, mobFolder) {
    // Translation keys include obsolete IDs and named variants. Read registered type fields instead.
    const owner = fs.existsSync(path.join(source, 'net/minecraft/world/entity/EntityTypes.class'))
        ? 'EntityTypes' : 'EntityType';
    let listing;
    try {
        listing = execFileSync('javap', ['-classpath', source, 'net.minecraft.world.entity.' + owner],
            { encoding: 'utf8', windowsHide: true });
    } catch (error) {
        if (error.code === 'ENOENT') throw new Error('JDK の javap を PATH に追加してください。');
        throw error;
    }
    const fields = /public static final net\.minecraft\.world\.entity\.EntityType<.+> ([A-Z0-9_]+);/g;
    const ids = Array.from(listing.matchAll(fields), match => match[1].toLowerCase()).sort();
    if (!ids.length) throw new Error('Java版のエンティティIDを取得できません。');
    const mobs = openJavaMobs(source);
    return { ...assets, mobs, mobIds: new Set(mobs.ids), mobFolder, ids };
}

function javaEntity(assets, id, size) {
    if (assets.mobIds.has(id)) {
        return reuseMob(assets.mobFolder, id, size) ?? javaMob(assets.mobs, id, size);
    }
    if (Object.hasOwn(models, id)) {
        const result = renderJavaModel(assets.mobs, id, size, models[id]);
        return { ...result, method: 'java_entity_model' };
    }
    if (Object.hasOwn(sprites, id)) {
        const texture = sprites[id];
        return entitySprite(assets.image(texture), texture, size, id === 'experience_orb');
    }
    const item = representatives[id] ?? id;
    const file = assets.asset(item, 'items', '.json');
    if (!fs.existsSync(file)) return { skipped: 'no_entity_icon', itemId: 'minecraft:' + item };
    const definition = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const result = renderItem(assets, item, definition, size);
    return { ...result, method: item === id ? 'entity_item' : 'representative_item' };
}

module.exports = { openJavaEntities, javaEntity };
