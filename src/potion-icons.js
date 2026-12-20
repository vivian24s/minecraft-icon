'use strict';

const fs = require('node:fs');

// Java MobEffects RGB, Bedrock bottle texture suffix, available modifiers.
// null keeps the water tint / base bottle. undefined means edition-exclusive.
const potions = {
    water: [null, null],
    mundane: [null, null],
    thick: [null, null],
    awkward: [null, null],
    night_vision: [0xc2ff66, 'nightVision', 'long'],
    invisibility: [0xf6f6f6, 'invisibility', 'long'],
    leaping: [0xfdff84, 'jump', 'long', 'strong'],
    fire_resistance: [0xff9900, 'fireResistance', 'long'],
    swiftness: [0x33ebff, 'moveSpeed', 'long', 'strong'],
    slowness: [0x8bafe0, 'moveSlowdown', 'long', 'strong'],
    turtle_master: [0x8d82e6, 'turtleMaster', 'long', 'strong'],
    water_breathing: [0x98dac0, 'waterBreathing', 'long'],
    healing: [0xf82423, 'heal', 'strong'],
    harming: [0xa9656a, 'harm', 'strong'],
    poison: [0x87a363, 'poison', 'long', 'strong'],
    regeneration: [0xcd5cab, 'regeneration', 'long', 'strong'],
    strength: [0xffc700, 'damageBoost', 'long', 'strong'],
    weakness: [0x484d48, 'weakness', 'long'],
    luck: [0x59c106, undefined],
    decay: [undefined, 'wither'],
    slow_falling: [0xf3cfb9, 'slowFall', 'long'],
    wind_charged: [0xbdc9ff, 'windCharged'],
    weaving: [0x78695a, 'weaving'],
    oozing: [0x99ffa3, 'oozing'],
    infested: [0x8c9b8c, 'infested'],
    freezing: [0x9eeeee, 'freezing', 'long'],
};

// Bedrock arrow textures use different names from the corresponding bottles.
const arrowSuffixes = {
    night_vision: 'nightvision', fire_resistance: 'fireres', swiftness: 'swift',
    slowness: 'slow', turtle_master: 'turtlemaster', water_breathing: 'waterbreathing',
    harming: 'harm', regeneration: 'regen', decay: 'wither', slow_falling: 'slowfalling',
    wind_charged: 'windCharged',
};

function potionVariants(ids, assets, bedrock) {
    const variants = new Map();
    const arrowItem = bedrock ? 'arrow' : 'tipped_arrow';
    for (const item of ['potion', 'splash_potion', 'lingering_potion', arrowItem]) {
        if (!ids.includes(item)) continue;
        const arrow = item === arrowItem;
        const prefix = arrow ? 'arrow' : item;
        for (const [name, [color, suffix, ...modifiers]] of Object.entries(potions)) {
            if (bedrock ? suffix === undefined : color === undefined) continue;
            if (!bedrock && name === 'freezing' &&
                !fs.existsSync(assets.asset(name, 'textures/mob_effect', '.png'))) continue;
            let texture = null;
            if (bedrock && (arrow || suffix)) {
                const key = arrow
                    ? (suffix ? 'tipped_arrow_' + (arrowSuffixes[name] ?? name) : 'tipped_arrow')
                    : 'potion_bottle_' + item.slice(0, -'potion'.length) + suffix;
                texture = assets.find('item', [key]);
                if (!texture) continue;
            }
            if (bedrock && name === 'mundane') modifiers.push('long');
            for (const modifier of ['', ...modifiers]) {
                const potion = modifier ? modifier + '_' + name : name;
                // Slowness and Resistance are weighted 6:4 instead of 4:3 at level II.
                const tint = potion === 'strong_turtle_master' ? 0x8d85e6 : color;
                variants.set(prefix + '_of_' + potion, { item, potion, tint, texture });
            }
        }
    }
    return variants;
}

module.exports = { potionVariants };
