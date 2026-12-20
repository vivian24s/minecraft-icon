'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { decode, encode } = require('./png');
const { placeSprite } = require('./sprite-exporter');

function reuseMob(mobFolder, id, size) {
    if (!mobFolder) return;
    const file = path.join(mobFolder, id + '.png');
    if (fs.existsSync(file)) {
        const png = fs.readFileSync(file);
        const image = decode(png);
        if (image.width === size && image.height === size) {
            return { png, method: 'mob_icon', state: { entity: 'minecraft:' + id, source: '../mobs/' + id + '.png' } };
        }
    }
}

function entitySprite(image, texture, size, orb = false) {
    let tint;
    if (orb) {
        // Pick one orb from the 4×4 atlas and apply the in-game green tint.
        const side = image.width / 4;
        const pixels = Buffer.alloc(side * side * 4);
        for (let y = 0; y < side; y++) {
            const start = ((y + side * 2) * image.width + side * 2) * 4;
            image.pixels.copy(pixels, y * side * 4, start, start + side * 4);
        }
        image = { width: side, height: side, pixels };
        tint = [166, 255, 48];
    }
    const pixels = placeSprite(image, size, size * 0.8, 0, 0, tint);
    return { png: encode(size, size, pixels), method: 'entity_texture', state: { texture } };
}

module.exports = { reuseMob, entitySprite };
