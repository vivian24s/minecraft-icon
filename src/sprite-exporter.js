'use strict';

const { encode } = require('./png');
const { encodeGif } = require('./gif');

function placeSprite(image, size, extent, xOffset = 0, yOffset = 0, tint = [255, 255, 255]) {
    const pixels = Buffer.alloc(size * size * 4);
    const scale = extent / Math.max(image.width, image.height);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const left = Math.floor((size - width) / 2) + xOffset;
    const top = Math.floor((size - height) / 2) + yOffset;
    for (let y = Math.max(0, top); y < Math.min(size, top + height); y++) {
        for (let x = Math.max(0, left); x < Math.min(size, left + width); x++) {
            const sy = Math.floor((y - top) * image.height / height);
            const sx = Math.floor((x - left) * image.width / width);
            const from = (sy * image.width + sx) * 4;
            const to = (y * size + x) * 4;
            for (let c = 0; c < 3; c++) pixels[to + c] = Math.round(image.pixels[from + c] * tint[c] / 255);
            pixels[to + 3] = image.pixels[from + 3];
        }
    }
    return pixels;
}

function renderEffect(assets, id, size) {
    return renderEffectImage(assets.image('mob_effect/' + id), size);
}

function renderEffectImage(image, size) {
    const side = Math.max(image.width, image.height);
    const extent = Math.min(side * Math.max(1, Math.floor(size / side)), size);
    return { data: encode(size, size, placeSprite(image, size, extent)), method: 'effect_texture' };
}

function particleTexture(reference) {
    const colon = reference.indexOf(':');
    return colon < 0 ? 'particle/' + reference
        : reference.slice(0, colon + 1) + 'particle/' + reference.slice(colon + 1);
}

function tintAt(id, progress) {
    if (id === 'dust') return [255, 0, 0];
    if (id === 'dust_color_transition') {
        return [Math.round(255 * (1 - progress)), 64, Math.round(255 * progress)];
    }
    return [255, 255, 255];
}

function renderParticle(assets, id, definition, size) {
    if (!Array.isArray(definition.textures) || !definition.textures.length
        || definition.textures.some(texture => typeof texture !== 'string')) {
        throw new Error('No usable particle texture list');
    }
    const sprites = definition.textures.flatMap(texture => assets.animation(particleTexture(texture)));
    const animatedTexture = sprites.length > 1;
    let frames;
    if (animatedTexture) {
        // Keep frame-to-frame scale constant even if the source sprites have different sizes.
        const maximum = Math.max(...sprites.map(({ image }) => Math.max(image.width, image.height)));
        frames = sprites.map(({ image, ticks }, i) => {
            const extent = Math.max(image.width, image.height) * (size * 0.75 / maximum);
            return { delay: ticks * 5,
                pixels: placeSprite(image, size, extent, 0, 0, tintAt(id, i / (sprites.length - 1))) };
        });
    } else {
        const { image } = sprites[0];
        frames = Array.from({ length: 14 }, (_, index) => {
            const phase = index * 2 * Math.PI / 14;
            const extent = size * (0.69 + 0.05 * Math.cos(phase));
            const x = Math.round(size * 0.05 * Math.sin(phase));
            const y = Math.round(size * 0.08 * Math.cos(phase));
            return { delay: 7, pixels: placeSprite(image, size, extent, x, y, tintAt(id, 0)) };
        });
    }
    return {
        data: encodeGif(size, frames),
        method: animatedTexture ? 'particle_texture_frames' : 'particle_preview_motion',
        frames: frames.length,
    };
}

module.exports = { placeSprite, renderEffect, renderEffectImage, renderParticle };
