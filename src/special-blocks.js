'use strict';

const { box } = require('./block-renderer');

const dyes = {
    white: 0xf9fffe, orange: 0xf9801d, magenta: 0xc74ebd, light_blue: 0x3ab3da,
    yellow: 0xfed83d, lime: 0x80c71f, pink: 0xf38baa, gray: 0x474f52,
    light_gray: 0x9d9d97, cyan: 0x169c9c, purple: 0x8932b8, blue: 0x3c44aa,
    brown: 0x835432, green: 0x5e7c16, red: 0xb02e26, black: 0x1d1d21,
};

// Map a cuboid to the six rectangles in a block entity's unfolded texture.
function entityBox(from, to, texture, atlas, origin, dimensions, tinted = false) {
    const [aw, ah] = atlas;
    const [x, y] = origin;
    const [w, h, d] = dimensions;
    const rect = (u, v, width, height) => [u * 16 / aw, v * 16 / ah, (u + width) * 16 / aw, (v + height) * 16 / ah];
    return box(from, to, texture, {
        up: rect(x + d, y, w, d),
        down: rect(x + d + w, y, w, d),
        west: rect(x + d + w, y + d, d, h),
        south: rect(x + d, y + d, w, h),
        east: rect(x, y + d, d, h),
        north: rect(x + d + w + d, y + d, w, h),
    }, tinted);
}

function chest(texture) {
    const atlas = [64, 64];
    return [
        entityBox([1, 0, 1], [15, 10, 15], texture, atlas, [0, 19], [14, 10, 14]),
        entityBox([1, 10, 1], [15, 14, 15], texture, atlas, [0, 0], [14, 5, 14]),
        entityBox([7, 7, 15], [9, 11, 16], texture, atlas, [0, 0], [2, 4, 1]),
    ];
}

function banner(color, wall) {
    const atlas = [64, 64];
    const texture = 'entity/banner/banner_base';
    const end = wall ? 5 : 8;
    const shapes = [
        entityBox([0, 6, end], [16, 36, end + 1], texture, atlas, [0, 0], [20, 40, 1], true),
        entityBox([0, 35, end - 1], [16, 37, end + 1], texture, atlas, [0, 42], [20, 2, 2]),
    ];
    if (!wall) shapes.push(entityBox([7, 0, 7], [9, 36, 9], texture, atlas, [44, 0], [2, 42, 2]));
    return { elements: shapes, tint: dyes[color] };
}

const heads = {
    creeper: ['entity/creeper/creeper', [64, 32]],
    skeleton: ['entity/skeleton/skeleton', [64, 32]],
    wither_skeleton: ['entity/skeleton/wither_skeleton', [64, 32]],
    zombie: ['entity/zombie/zombie', [64, 64]],
    player: ['entity/player/wide/steve', [64, 64]],
    piglin: ['entity/piglin/piglin', [64, 64]],
    dragon: ['entity/enderdragon/dragon', [256, 256]],
};

function head(kind, wall) {
    const [texture, atlas] = heads[kind];
    const y = wall ? 4 : 0;
    const z = wall ? 1 : 4;
    if (kind === 'dragon') {
        return [
            entityBox([1, y + 2, z], [15, y + 14, z + 10], texture, atlas, [112, 30], [16, 16, 16]),
            entityBox([2, y, z + 8], [14, y + 7, z + 17], texture, atlas, [176, 44], [12, 5, 16]),
            entityBox([2, y + 12, z + 1], [4, y + 16, z + 7], texture, atlas, [0, 0], [2, 4, 6]),
            entityBox([12, y + 12, z + 1], [14, y + 16, z + 7], texture, atlas, [0, 0], [2, 4, 6]),
        ];
    }
    const shapes = [entityBox([4, y, z], [12, y + 8, z + 8], texture, atlas, [0, 0], [8, 8, 8])];
    if (kind === 'player' || kind === 'zombie') {
        shapes.push(entityBox([3.8, y - 0.2, z - 0.2], [12.2, y + 8.2, z + 8.2], texture, atlas, [32, 0], [8, 8, 8]));
    }
    if (kind === 'piglin') {
        shapes.push(
            entityBox([6, y + 1, z + 8], [10, y + 4, z + 10], texture, atlas, [31, 1], [4, 3, 2]),
            entityBox([2, y + 2, z + 3], [4, y + 7, z + 7], texture, atlas, [51, 6], [1, 5, 4]),
            entityBox([12, y + 2, z + 3], [14, y + 7, z + 7], texture, atlas, [39, 6], [1, 5, 4]),
        );
    }
    return shapes;
}

function golem(texture) {
    const atlas = [64, 64];
    // The standing model uses downward Y and a front along negative Z.
    function part([x, y, z], dimensions, uv, inflate = 0) {
        const [width, height, depth] = dimensions;
        const from = [8 + x - inflate, -y - height - inflate, 8 - z - depth - inflate];
        const to = [8 + x + width + inflate, -y + inflate, 8 - z + inflate];
        const element = entityBox(from, to, texture, atlas, uv, dimensions);
        const down = element.faces.down.uv;
        [down[1], down[3]] = [down[3], down[1]];
        return element;
    }
    return [
        part([-4, -11, -3], [8, 6, 6], [0, 15]), // Body
        part([-4, -16, -5], [8, 5, 10], [0, 0], 0.015), // Head
        part([-1, -13, -6], [2, 3, 2], [56, 0]), // Nose
        part([-1, -20, -1], [2, 4, 2], [37, 8], -0.015), // Rod shaft
        part([-2, -24, -2], [4, 4, 4], [37, 0], -0.015), // Rod tip
        part([-7, -12, -2], [3, 10, 4], [36, 16]), // Right arm
        part([4, -12, -2], [3, 10, 4], [50, 16]), // Left arm
        part([-4, -5, -2], [4, 5, 4], [0, 27]), // Right leg
        part([0, -5, -2], [4, 5, 4], [16, 27]), // Left leg
    ];
}

function fluid(id) {
    const type = id === 'lava' ? 'lava' : 'water';
    const body = box([0, 0, 0], [16, 14, 16], 'block/' + type + '_still', {}, type === 'water');
    for (const name of ['north', 'south', 'east', 'west']) {
        body.faces[name].texture = 'block/' + type + '_flow';
    }
    return { elements: [body], tint: 0x3f76e4 };
}

function specialBlock(id, textureExists) {
    const bare = id.replace(/^waxed_/, '');
    const copper = bare.match(/^(?:(exposed|weathered|oxidized)_)?copper_(chest|golem_statue)$/);
    if (copper) {
        const suffix = copper[1] ? '_' + copper[1] : '';
        return { elements: copper[2] === 'chest' ? chest('entity/chest/copper' + suffix)
            : golem('entity/copper_golem/copper_golem' + suffix) };
    }
    const chests = { chest: 'normal', trapped_chest: 'trapped', ender_chest: 'ender' };
    if (Object.hasOwn(chests, id)) return { elements: chest('entity/chest/' + chests[id]) };

    const flag = id.match(/^(.+?)(_wall)?_banner$/);
    if (flag && Object.hasOwn(dyes, flag[1])) return banner(flag[1], Boolean(flag[2]));
    const skull = id.match(/^(.+?)(_wall)?_(?:head|skull)$/);
    if (skull && Object.hasOwn(heads, skull[1])) {
        const elements = head(skull[1], Boolean(skull[2]));
        if (textureExists(elements[0].faces.south.texture)) return { elements };
        if (skull[1] === 'player' && textureExists('entity/steve')) {
            return { elements: [entityBox([4, 0, 4], [12, 8, 12], 'entity/steve', [64, 64], [0, 0], [8, 8, 8])] };
        }
    }
    if (id.endsWith('shulker_box')) {
        const color = id.slice(0, -'shulker_box'.length);
        const texture = 'entity/shulker/shulker' + (color ? '_' + color.slice(0, -1) : '');
        if (textureExists(texture)) {
            const atlas = [64, 64];
            return { elements: [
                entityBox([0, 0, 0], [16, 8, 16], texture, atlas, [0, 28], [16, 8, 16]),
                entityBox([0, 8, 0], [16, 16, 16], texture, atlas, [0, 0], [16, 12, 16]),
            ] };
        }
    }
    if (['water', 'lava', 'bubble_column'].includes(id)) return fluid(id);
    if (id === 'conduit') {
        return { elements: [entityBox([5, 5, 5], [11, 11, 11], 'entity/conduit/base', [32, 16], [0, 0], [6, 6, 6])] };
    }
    if (id === 'decorated_pot') {
        const base = 'entity/decorated_pot/decorated_pot_base';
        const body = box([1, 0, 1], [15, 14, 15], 'entity/decorated_pot/decorated_pot_side');
        const ends = entityBox([1, 0, 1], [15, 14, 15], base, [32, 32], [0, 13], [14, 0, 14]);
        body.faces.up = ends.faces.up;
        body.faces.down = ends.faces.up;
        return { elements: [
            body,
            entityBox([6, 14, 6], [10, 16, 10], base, [32, 32], [0, 0], [4, 4, 4]),
            entityBox([5, 16, 5], [11, 17, 11], base, [32, 32], [0, 8], [6, 1, 6]),
        ] };
    }
    if (id === 'end_portal' || id === 'end_gateway') {
        const element = box([0, 12, 0], [16, id === 'end_gateway' ? 16 : 12, 16], 'entity/end_portal/end_portal');
        element.shade = false;
        return { elements: [element] };
    }
    return null;
}

module.exports = { specialBlock, entityBox };
