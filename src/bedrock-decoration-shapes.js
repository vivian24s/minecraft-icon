'use strict';

const { box } = require('./block-renderer');
const { entityBox } = require('./special-blocks');

const directions = ['north', 'south', 'east', 'west', 'up', 'down'];
const fullUV = [0, 0, 16, 16];

function textureBox(from, to, texture, side, top) {
    return box(from, to, texture, Object.fromEntries(directions.map(face => [
        face, face === 'up' || face === 'down' ? top : side,
    ])));
}

function plane(from, to, texture, names, uv = fullUV, rotation) {
    return {
        from, to, rotation,
        faces: Object.fromEntries(names.map(name => [name, { texture, uv }])),
    };
}

function geometryCuboids(model, texture, offset = [8, 0, 8], shade = true) {
    const { texture_width: width, texture_height: height } = model.description;
    const translate = point => point.map((value, index) => value + offset[index]);
    return model.bones.flatMap(bone => bone.cubes.map(cube => {
        const from = translate(cube.origin);
        const to = from.map((value, index) => value + cube.size[index]);
        const rotation = cube.rotation && {
            x: cube.rotation[0], y: cube.rotation[1], z: cube.rotation[2],
            origin: translate(cube.pivot ?? [0, 0, 0]),
        };
        return {
            from, to, rotation, shade,
            faces: Object.fromEntries(Object.entries(cube.uv).map(([name, face]) => {
                const [u, v] = face.uv;
                const [w, h] = face.uv_size;
                return [name, { texture, rotation: face.uv_rotation,
                    uv: [u * 16 / width, v * 16 / height, (u + w) * 16 / width, (v + h) * 16 / height] }];
            })),
        };
    }));
}

function bambooGeometry(assets, sapling) {
    if (sapling) {
        const texture = assets.find('block', ['bamboo_sapling']);
        if (!texture) return undefined;
        return [
            plane([0, 0, 8], [16, 16, 8], texture, ['north', 'south']),
            plane([8, 0, 0], [8, 16, 16], texture, ['east', 'west']),
        ];
    }
    const stem = assets.find('block', ['bamboo_stem']);
    if (!stem) return undefined;
    const stalk = textureBox([6.5, 0, 6.5], [9.5, 16, 9.5], stem, [0, 0, 3, 16], [13, 0, 16, 3]);
    stalk.faces.down.uv = [13, 4, 16, 7];
    const leaf = assets.find('block', ['bamboo_small_leaf', 'bamboo_leaf']);
    return leaf ? [
        stalk,
        plane([0.8, 0, 8], [15.2, 16, 8], leaf, ['north', 'south']),
        plane([8, 0, 0.8], [8, 16, 15.2], leaf, ['east', 'west']),
    ] : [stalk];
}

function bedGeometry(assets) {
    const texture = name => assets.find('block', ['bed_' + name]);
    const headTop = texture('head_top');
    const headSide = texture('head_side');
    const headEnd = texture('head_end');
    const feetTop = texture('feet_top');
    const feetSide = texture('feet_side');
    const feetEnd = texture('feet_end');
    if (![headTop, headSide, headEnd, feetTop, feetSide, feetEnd].every(Boolean)) return undefined;

    function half(z, head, top, side, end) {
        const strip = [0, 7, 16, 13];
        const faces = {
            // The bed's top tiles place the head-to-foot direction along U.
            up: { texture: top, rotation: 270 },
            down: { texture: top },
            east: { texture: side, uv: strip },
            west: { texture: side, uv: [16, 7, 0, 13] },
            [head ? 'north' : 'south']: { texture: end, uv: strip },
        };
        const farEnd = head ? z : z + 13;
        const legs = [0, 13].map(x => textureBox([x, 0, farEnd], [x + 3, 3, farEnd + 3],
            end, [x, 13, x + 3, 16], [x, 13, x + 3, 16]));
        return [{ from: [0, 3, z], to: [16, 9, z + 16], faces }, ...legs];
    }
    return [...half(0, true, headTop, headSide, headEnd), ...half(16, false, feetTop, feetSide, feetEnd)];
}

function strawBedGeometry(assets) {
    const texture = assets.find('block', ['straw_bed']);
    const { strawBedHead, strawBedFoot } = assets;
    if (!texture || !strawBedHead || !strawBedFoot) return undefined;
    return [
        ...geometryCuboids(strawBedFoot, texture),
        ...geometryCuboids(strawBedHead, texture, [8, 0, 24]),
    ];
}

function bellGeometry(assets) {
    const texture = assets.find('entity', ['textures/entity/bell/bell']);
    const wood = assets.find('block', ['planks_big_oak', 'planks_oak']);
    const stone = assets.find('block', ['stone']);
    if (!texture || !wood || !stone) return undefined;
    return [
        textureBox([0, 0, 6], [2, 16, 10], stone, [0, 0, 4, 16], [0, 0, 2, 4]),
        textureBox([14, 0, 6], [16, 16, 10], stone, [0, 0, 4, 16], [0, 0, 2, 4]),
        textureBox([2, 13, 7], [14, 15, 9], wood, [2, 1, 14, 3], [2, 3, 14, 5]),
        entityBox([5, 5, 5], [11, 12, 11], texture, [32, 32], [0, 0], [6, 7, 6]),
        entityBox([4, 4, 4], [12, 6, 12], texture, [32, 32], [0, 13], [8, 2, 8]),
        textureBox([7, 12, 7], [9, 13, 9], wood, [2, 1, 4, 2], [2, 1, 4, 3]),
    ];
}

function candleGeometry(texture, height = 0) {
    const base = textureBox([7, height, 7], [9, height + 6, 9], texture, [0, 8, 2, 14], [0, 6, 2, 8]);
    base.faces.down.uv = [0, 14, 2, 16];
    const wick = [-45, 45].map(angle => plane([7.5, height + 6, 8], [8.5, height + 7, 8],
        texture, ['north', 'south'], [0, 5, 1, 6], { origin: [8, height + 6, 8], axis: 'y', angle }));
    return [base, ...wick];
}

function coralFanGeometry(texture, wall) {
    if (wall) return [-22.5, 22.5].map(angle => {
        const sheet = plane([0, 8, 0], [16, 8, 16], texture, ['up', 'down'], fullUV,
            { origin: [8, 8, 14], axis: 'x', angle, rescale: true });
        sheet.faces.down.uv = [16, 16, 0, 0];
        return sheet;
    });
    const lobes = [
        [[8, 0, 0], [24, 0, 16], [8, 0, 8], 'z', 22.5, 90],
        [[-8, 0, 0], [8, 0, 16], [8, 0, 8], 'z', -22.5, 270],
        [[0, 0, 8], [16, 0, 24], [8, 0, 8], 'x', -22.5, 180],
        [[0, 0, -8], [16, 0, 8], [8, 0, 8], 'x', 22.5, 0],
    ];
    return lobes.map(([from, to, origin, axis, angle, turn]) => {
        const sheet = plane(from, to, texture, ['up', 'down'], fullUV, { origin, axis, angle });
        sheet.faces.up.rotation = turn;
        sheet.faces.down.rotation = (360 - turn) % 360;
        return sheet;
    });
}

function brewingStandGeometry(assets) {
    const stand = assets.find('block', ['brewing_stand']);
    const base = assets.find('block', ['brewing_stand_base']);
    if (!stand || !base) return undefined;
    return [
        textureBox([7, 0, 7], [9, 14, 9], stand, [7, 2, 9, 16], [7, 7, 9, 9]),
        ...[[9, 5], [1, 1], [1, 9]].map(([x, z]) => box([x, 0, z], [x + 6, 2, z + 6], base, {
            up: [x, z, x + 6, z + 6], down: [x, z, x + 6, z + 6],
            north: [x, 14, x + 6, 16], south: [x, 14, x + 6, 16],
            east: [z, 14, z + 6, 16], west: [z, 14, z + 6, 16],
        })),
    ];
}

function chainGeometry(assets, id) {
    const chain = id === 'iron_chain' ? 'chain' : id.replace(/^waxed_/, '');
    const outer = assets.find('block', [chain + '1']);
    const inner = assets.find('block', [chain + '2']);
    if (!outer || !inner) return undefined;
    return [
        plane([6.5, 0, 8], [9.5, 16, 8], outer, ['north', 'south'], [0, 0, 3, 16]),
        plane([8, 0, 6.5], [8, 16, 9.5], inner, ['west', 'east'], [0, 0, 3, 16]),
    ];
}

function lanternGeometry(texture) {
    const gripRotation = { origin: [8, 8, 8], axis: 'y', angle: 45 };
    return [
        textureBox([5, 0, 5], [11, 7, 11], texture, [0, 2, 6, 9], [0, 9, 6, 15]),
        textureBox([6, 7, 6], [10, 9, 10], texture, [1, 0, 5, 2], [1, 10, 5, 14]),
        plane([6.5, 9, 8], [9.5, 11, 8], texture, ['north', 'south'], [11, 1, 14, 3], gripRotation),
        plane([8, 9, 6.5], [8, 11, 9.5], texture, ['east', 'west'], [11, 10, 14, 12], gripRotation),
    ];
}

function decorationGeometry(assets, id, texture, terrain) {
    switch (id) {
        case 'bamboo': return bambooGeometry(assets, false);
        case 'bamboo_sapling': return bambooGeometry(assets, true);
        case 'bed': return bedGeometry(assets);
        case 'straw_bed': return strawBedGeometry(assets);
        case 'bell': return bellGeometry(assets);
        case 'brewing_stand': return brewingStandGeometry(assets);
        default: break;
    }
    if (id === 'cake' || /(?:^|_)candle_cake$/.test(id)) {
        const cake = terrain([1, 0, 1], [15, 8, 15], true);
        if (id === 'cake') return [cake];
        const candle = assets.find('block', [id.slice(0, -5)]);
        return candle ? [cake, ...candleGeometry(candle, 8)] : [cake];
    }
    if (/(?:^|_)candle$/.test(id)) return candleGeometry(texture);
    if (/coral_(?:wall_)?fan$/.test(id)) return coralFanGeometry(texture, id.endsWith('_wall_fan'));
    if (/(?:^|_)copper_bars$/.test(id) || id === 'iron_bars') {
        return [plane([0, 0, 8], [16, 16, 8], texture, ['north', 'south'])];
    }
    if (/(?:^|_)copper_chain$/.test(id) || id === 'iron_chain') return chainGeometry(assets, id);
    if (id === 'lantern' || id === 'soul_lantern' || /(?:^|_)copper_lantern$/.test(id)) {
        return lanternGeometry(texture);
    }
    return undefined;
}

module.exports = { decorationGeometry, geometryCuboids, plane, textureBox };
