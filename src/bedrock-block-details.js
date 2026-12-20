'use strict';

const { box } = require('./block-renderer');
const { geometryCuboids, plane, textureBox } = require('./bedrock-decoration-shapes');

const sides = ['north', 'south', 'east', 'west'];
const fullUV = [0, 0, 16, 16];
const tintColors = [0x80b052, 0xa37346, 0x3f76e4, 0xa92719];

function crossedTexture(texture, offset = 0, tintindex) {
    return [-25, 65].map(angle => ({
        from: [0, offset, 8], to: [16, offset + 16, 8],
        faces: { north: { texture, tintindex, uv: fullUV }, south: { texture, tintindex, uv: fullUV } },
        rotation: { origin: [8, offset + 8, 8], axis: 'y', angle },
    }));
}

function cocoa(texture) {
    return [
        textureBox([4, 3, 7], [12, 12, 15], texture, [7, 4, 15, 13], [0, 0, 7, 7]),
        plane([8, 12, 12], [8, 16, 16], texture, ['east', 'west'], [12, 0, 16, 4]),
    ];
}

function decoratedPot(base, side) {
    // The side tile has a transparent pixel column at each edge.
    const body = textureBox([1, 0, 1], [15, 14, 15], side, [1, 0, 15, 16], fullUV);
    body.faces.up = { texture: base, uv: [0, 6.5, 7, 13.5] };
    body.faces.down = { texture: base, uv: [7, 6.5, 14, 13.5] };
    return [
        body,
        textureBox([6, 14, 6], [10, 16, 10], base, [6, 5, 8, 6], [4, 0, 8, 4]),
        textureBox([5, 16, 5], [11, 17, 11], base, [3, 4, 6, 4.5], [4, 0, 8, 4]),
    ];
}

function flowerPot(texture, dirt) {
    const side = [5, 10, 11, 16];
    return [
        textureBox([5, 0, 5], [6, 6, 11], texture, side, [5, 5, 6, 11]),
        textureBox([10, 0, 5], [11, 6, 11], texture, side, [10, 5, 11, 11]),
        textureBox([6, 0, 5], [10, 6, 6], texture, side, [6, 5, 10, 6]),
        textureBox([6, 0, 10], [10, 6, 11], texture, side, [6, 10, 10, 11]),
        plane([6, 4, 6], [10, 4, 10], dirt, ['up'], [6, 6, 10, 10]),
    ];
}

function enchantingBook(texture) {
    // These UVs refer to the book's 64 by 32 entity texture.
    const uv = ([u, v, u2, v2]) => [u / 4, v / 2, u2 / 4, v2 / 2];
    return [
        { x: 2, end: 8, angle: 18, cover: [0, 0, 6, 5], pages: [0, 10, 5, 14] },
        { x: 8, end: 14, angle: -18, cover: [16, 0, 22, 5], pages: [18, 10, 23, 14] },
    ].flatMap(({ x, end, angle, cover, pages }) => {
        const rotation = { origin: [8, 16, 8], x: -20, z: angle };
        return [
            { ...textureBox([x, 16, 5.5], [end, 16.35, 10.5], texture, uv(cover), uv(cover)), rotation },
            { ...textureBox([x + 0.4, 16.35, 5.9], [end - 0.4, 16.95, 10.1], texture, uv(pages), uv(pages)), rotation },
        ];
    });
}

function lectern(textures, side) {
    const base = textureBox([0, 0, 0], [16, 2, 16], textures.east, [0, 6, 16, 8], fullUV);
    base.faces.north.uv = [0, 14, 16, 16];
    base.faces.up.rotation = 180;
    base.faces.down.texture = textures.down;

    const stand = box([4, 2, 4], [12, 15, 12], side);
    stand.faces.north = { texture: textures.north, uv: [0, 0, 8, 13] };
    stand.faces.south = { texture: textures.north, uv: [8, 3, 16, 16] };
    stand.faces.east = { texture: side, uv: [2, 16, 15, 8], rotation: 90 };
    stand.faces.west = { texture: side, uv: [2, 8, 15, 16], rotation: 90 };

    const top = box([0, 12, 3], [16, 16, 16], side, {
        north: [0, 0, 16, 4], south: [0, 4, 16, 8], east: [0, 4, 13, 8], west: [0, 4, 13, 8],
    });
    top.rotation = { origin: [8, 8, 8], axis: 'x', angle: -22.5 };
    top.faces.up = { texture: textures.up, uv: [0, 1, 16, 14], rotation: 180 };
    top.faces.down.texture = textures.down;
    return [base, stand, top];
}

function lever(texture, stone) {
    const foot = textureBox([5, 0, 4], [11, 3, 12], stone, [4, 0, 12, 3], [5, 4, 11, 12]);
    const handle = textureBox([7, 1, 7], [9, 11, 9], texture, [7, 6, 9, 16], [7, 6, 9, 8]);
    handle.rotation = { origin: [8, 1, 8], axis: 'x', angle: -45 };
    return [foot, handle];
}

function stonecutter(textures) {
    const slab = textureBox([0, 0, 0], [16, 9, 16], textures.north, [0, 7, 16, 16], fullUV);
    slab.faces.up.texture = textures.up;
    slab.faces.down.texture = textures.down;
    const blade = plane([1, 9, 8], [15, 16, 8], textures.east, ['north', 'south'], [1, 9, 15, 16]);
    blade.faces.south.uv = [15, 9, 1, 16];
    return [slab, blade];
}

function campfire(wood, litLog, flame) {
    const log = (from, to, axis) => {
        const element = textureBox(from, to, wood, [0, 0, 16, 4], [0, 0, 16, 4]);
        const ends = axis === 'x' ? ['east', 'west'] : ['north', 'south'];
        for (const face of ends) element.faces[face].uv = [0, 4, 4, 8];
        if (axis === 'x') element.faces.up.rotation = 90;
        return element;
    };
    return [
        box([2, 0, 2], [14, 2, 14], litLog, { up: [2, 2, 14, 14] }),
        log([0, 0, 1], [16, 4, 5], 'x'),
        log([0, 0, 11], [16, 4, 15], 'x'),
        log([1, 4, 0], [5, 8, 16], 'z'),
        log([11, 4, 0], [15, 8, 16], 'z'),
        ...crossedTexture(flame, 2).map(element => ({ ...element, shade: false })),
    ];
}

function tripwireHook(texture, wood) {
    const post = box([6, 1, 14], [10, 9, 16], wood);
    const arm = textureBox([7, 5, 8], [9, 7, 15], texture, [7, 9, 9, 16], [7, 9, 9, 11]);
    const ring = plane([5, 2, 6], [11, 8, 6], texture, ['north', 'south'], [5, 3, 11, 9],
        { origin: [8, 5, 6], axis: 'x', angle: 45 });
    return [post, arm, ring];
}

function smallDripleaf(assets) {
    const top = assets.find('block', ['small_dripleaf_top']);
    const side = assets.find('block', ['small_dripleaf_side']);
    const lower = assets.find('block', ['small_dripleaf_stem_bottom']);
    const upper = assets.find('block', ['small_dripleaf_stem_top']);
    if (!top || !side || !lower || !upper) return undefined;
    const stem = (fromY, toY, texture) => [-45, 45].map(angle =>
        plane([4.5, fromY, 8], [11.5, toY, 8], texture, ['north', 'south'], [5, 0, 12, 16],
            { origin: [8, fromY, 8], axis: 'y', angle }));
    const leaves = [
        { x: 8, y: 19, z: 8, turn: 180 },
        { x: 1, y: 24, z: 1, turn: 0 },
        { x: 1, y: 28, z: 8, turn: 270 },
    ];
    return [
        ...stem(0, 16, lower), ...stem(16, 30, upper),
        ...leaves.map(({ x, y, z, turn }) => {
            const leaf = textureBox([x, y - 1, z], [x + 7, y, z + 7], side, [0, 0, 8, 1], [0, 0, 8, 8]);
            leaf.faces.up = { texture: top, uv: [0, 0, 8, 8], rotation: turn };
            leaf.faces.down = { texture: top, uv: [0, 8, 8, 0], rotation: turn };
            return leaf;
        }),
    ];
}

function seaPickle(texture) {
    const body = box([6, 0, 6], [10, 6, 10], texture, {
        north: [4, 5, 8, 11], south: [0, 5, 4, 11], west: [8, 5, 12, 11], east: [12, 5, 16, 11],
        up: [4, 1, 8, 5], down: [8, 1, 12, 5],
    });
    const mouth = plane([6, 5.95, 6], [10, 5.95, 10], texture, ['up'], [8, 1, 12, 5]);
    const tendrils = [-45, 45].map((angle, index) => {
        const uv = index === 0 ? [1, 0, 3, 5] : [13, 0, 15, 5];
        const rotation = { origin: [8, 6, 8], axis: 'y', angle };
        return { ...plane([7, 5.2, 8], [9, 8.7, 8], texture, ['north', 'south'], uv, rotation), shade: false };
    });
    return [body, mouth, ...tendrils];
}

function scaffolding(side, top, bottom) {
    const legs = [0, 14].flatMap(x => [0, 14].map(z =>
        textureBox([x, 0, z], [x + 2, 16, z + 2], side, [0, 0, 2, 16], [0, 0, 2, 2])));
    const frame = y => [
        textureBox([2, y, 0], [14, y + 2, 2], side, [2, 0, 14, 2], [2, 0, 14, 2]),
        textureBox([2, y, 14], [14, y + 2, 16], side, [2, 0, 14, 2], [2, 14, 14, 16]),
        textureBox([0, y, 2], [2, y + 2, 14], side, [2, 0, 14, 2], [0, 2, 2, 14]),
        textureBox([14, y, 2], [16, y + 2, 14], side, [2, 0, 14, 2], [14, 2, 16, 14]),
    ];
    return [
        ...legs, ...frame(0), ...frame(14),
        plane([0, 16.01, 0], [16, 16.01, 16], top, ['up', 'down']),
        plane([0, 2.01, 0], [16, 2.01, 16], bottom, ['up', 'down']),
    ];
}

function sculkShrieker(side, top, bottom, inner) {
    const base = textureBox([0, 0, 0], [16, 8, 16], side, [0, 8, 16, 16], fullUV);
    base.faces.up.texture = inner;
    base.faces.down.texture = bottom;
    const rim = textureBox([1, 8, 1], [15, 15, 15], side, [1, 1, 15, 8], [1, 1, 15, 15]);
    rim.faces.up.texture = top;
    rim.faces.down.texture = top;
    const rimInterior = [
        plane([1, 8, 1.02], [15, 15, 1.02], side, ['south'], [1, 1, 15, 8]),
        plane([1, 8, 14.98], [15, 15, 14.98], side, ['north'], [1, 1, 15, 8]),
        plane([1.02, 8, 1], [1.02, 15, 15], side, ['east'], [1, 1, 15, 8]),
        plane([14.98, 8, 1], [14.98, 15, 15], side, ['west'], [1, 1, 15, 8]),
    ];
    return [base, rim, ...rimInterior];
}

function vault(front, side, top, bottom) {
    const cage = (from, to) => {
        const element = box(from, to, side);
        element.faces.north.texture = front;
        element.faces.up.texture = top;
        element.faces.down.texture = bottom;
        return element;
    };
    const outer = cage([0, 0, 0], [16, 16, 16]);
    // Reversing X exposes the back of the grate through its openings.
    const inner = cage([15.998, 3, 0.002], [0.002, 15.998, 15.998]);
    for (const side of sides) inner.faces[side].uv = [16, 0, 0, 13];
    inner.faces.up.uv = [16, 0, 0, 16];
    return [outer, inner];
}

const rails = {
    rail: 'rail_normal', activator_rail: 'rail_activator', detector_rail: 'rail_detector', golden_rail: 'rail_golden',
};

function detailedBlockGeometry(assets, id, textures, texture, terrain) {
    const find = name => assets.find('block', [name]);
    if (Object.hasOwn(rails, id)) {
        return [plane([0, 0.5, 0], [16, 0.5, 16], find(rails[id]) ?? texture, ['up'])];
    }
    switch (id) {
        case 'bush':
        case 'melon_stem':
        case 'pumpkin_stem':
            return crossedTexture(texture, 0, 0);
        case 'cocoa':
            return cocoa(texture);
        case 'decorated_pot': {
            const base = find('decorated_pot_base');
            const side = find('decorated_pot_side');
            return base && side && decoratedPot(base, side);
        }
        case 'enchanting_table': {
            const base = terrain([0, 0, 0], [16, 12, 16]);
            for (const face of sides) base.faces[face].uv = [0, 4, 16, 16];
            const book = assets.find('entity', ['textures/entity/enchanting_table_book']);
            return book ? [base, ...enchantingBook(book)] : [base];
        }
        case 'end_portal': {
            const stars = assets.find('entity', ['textures/entity/end_portal']) ?? texture;
            return [{ ...plane([0, 12, 0], [16, 12, 16], stars, ['up']), shade: false }];
        }
        case 'fire':
        case 'soul_fire':
            return crossedTexture(textures.up ?? texture).map(element => ({ ...element, shade: false }));
        case 'fern':
            return crossedTexture(texture, 0, 0);
        case 'flower_pot':
            return flowerPot(texture, find('dirt') ?? texture);
        case 'flowing_water':
        case 'water': {
            const water = terrain([0, 0, 0], [16, 14, 16]);
            for (const face of Object.values(water.faces)) face.tintindex = 2;
            return [water];
        }
        case 'leaf_litter': {
            const layer = plane([0, 0.25, 0], [16, 0.25, 16], texture, ['up']);
            layer.faces.up.tintindex = 1;
            return [layer];
        }
        case 'kelp':
            return crossedTexture(find('kelp_top') ?? texture);
        case 'ladder':
            return [plane([0, 0, 15.2], [16, 16, 15.2], texture, ['north', 'south'])];
        case 'lever':
            return lever(texture, find('cobblestone') ?? texture);
        case 'lectern': {
            const side = textures.west ?? texture;
            return lectern({
                east: textures.east ?? side, north: textures.north ?? side, up: textures.up ?? side,
                down: find('planks_oak') ?? textures.down ?? side,
            }, side);
        }
        case 'campfire':
        case 'soul_campfire': {
            const flame = assets.find('block', ['textures/blocks/' + id, id === 'campfire' ? 'fire_0' : 'soul_fire_0']);
            return flame && campfire(textures.down ?? texture, textures.north ?? texture, flame);
        }
        case 'scaffolding':
            return scaffolding(textures.north ?? texture, textures.up ?? texture, textures.down ?? texture);
        case 'sculk_shrieker':
            return sculkShrieker(texture, textures.up ?? texture, textures.down ?? texture,
                find('sculk_shrieker_inner_top') ?? texture);
        case 'sea_pickle':
            return seaPickle(texture);
        case 'shelf_mushroom':
            return assets.shelfModel && geometryCuboids(assets.shelfModel, texture);
        case 'short_dry_grass':
            return [0, 90].map(angle => ({
                ...plane([3, 0, 8], [14, 9, 8], texture, ['north', 'south'], [3, 7, 14, 16],
                    { origin: [8, 0, 8], axis: 'y', angle }),
                shade_direction_override: 'up',
            }));
        case 'small_dripleaf_block':
            return smallDripleaf(assets);
        case 'stonecutter_block': {
            const saw = find('stonecutter2_saw') ?? find('stonecutter_saw');
            return saw && stonecutter({ north: textures.north ?? texture, down: textures.down ?? texture,
                up: textures.up ?? texture, east: saw });
        }
        case 'ice_crystal':
        case 'mangrove_propagule':
        case 'nether_sprouts':
            return crossedTexture(texture);
        case 'oak_leaves': {
            const green = find('leaves_oak_carried');
            return [box([0, 0, 0], [16, 16, 16], green ?? texture, {}, !green)];
        }
        case 'pointed_dripstone':
            return crossedTexture(find('pointed_dripstone_up_tip') ?? texture);
        case 'redstone_wire': {
            const cross = find('redstone_dust_cross') ?? textures.up ?? texture;
            const wire = plane([0, 0.25, 0], [16, 0.25, 16], cross, ['up']);
            wire.faces.up.tintindex = 3;
            return [wire];
        }
        case 'sulfur_spike':
            return crossedTexture(find('sulfur_spike_up_tip') ?? texture);
        case 'tripwire_hook':
            return tripwireHook(find('trip_wire_source') ?? texture, find('planks_oak') ?? find('oak_planks') ?? texture);
        case 'trip_wire':
            return [plane([0, 1, 7], [16, 1, 9], texture, ['up'], [0, 0, 16, 4])];
        case 'turtle_egg':
            return [textureBox([6, 0, 6], [10, 7, 10], texture, [1, 4, 5, 11], [0, 0, 4, 4])];
        case 'twisting_vines':
            return crossedTexture(find('twisting_vines_bottom') ?? texture);
        case 'vault':
            return vault(find('vault_front_off') ?? textures.north ?? texture,
                find('vault_side_off') ?? textures.east ?? texture, textures.up ?? texture, textures.down ?? texture);
        case 'waterlily': {
            const green = find('carried_waterlily');
            const leaf = plane([0, 0.25, 0], [16, 0.25, 16], green ?? texture, ['up']);
            if (!green) leaf.faces.up.tintindex = 0;
            return [leaf];
        }
        case 'weeping_vines':
            return crossedTexture(find('weeping_vines_bottom') ?? textures.down ?? texture);
        default:
            return undefined;
    }
}

module.exports = { crossedTexture, detailedBlockGeometry, tintColors };
