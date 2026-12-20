'use strict';

const { modelFaces, render, inventoryFaces, inventoryView } = require('./block-renderer');
const { specialBlock, entityBox } = require('./special-blocks');

const invisible = new Set(['air', 'cave_air', 'void_air']);

function rotateQuaternion([x, y, z], [qx, qy, qz, qw]) {
    const tx = 2 * (qy * z - qz * y);
    const ty = 2 * (qz * x - qx * z);
    const tz = 2 * (qx * y - qy * x);
    return [
        x + qw * tx + qy * tz - qz * ty,
        y + qw * ty + qz * tx - qx * tz,
        z + qw * tz + qx * ty - qy * tx,
    ];
}

function createTransform({
    left_rotation: left = [0, 0, 0, 1],
    right_rotation: right = [0, 0, 0, 1],
    scale = [1, 1, 1],
    translation = [0, 0, 0],
}) {
    return point => {
        const scaled = rotateQuaternion(point, right).map((value, i) => value * scale[i]);
        return rotateQuaternion(scaled, left).map((value, i) => value + 16 * translation[i]);
    };
}

function generatedLayers(textures) {
    return Array.from({ length: 5 }, (_, index) => index)
        .filter(index => Object.hasOwn(textures, 'layer' + index))
        .map(index => ({
            from: [0, 0, 8 + index / 100],
            to: [16, 16, 8 + index / 100],
            shade: false,
            faces: { south: { texture: '#layer' + index, tintindex: index } },
        }));
}

function itemTint(assets, tint) {
    if (!tint) return 0xffffff;
    switch (tint.type.replace(/^minecraft:/, '')) {
        case 'constant': {
            if (Array.isArray(tint.value)) {
                return tint.value.slice(0, 3).reduce((rgb, channel) => (rgb << 8) | Math.floor(channel * 255), 0);
            }
            return tint.value & 0xffffff;
        }
        case 'grass': {
            const limit = value => Math.max(0, Math.min(value, 1));
            const temperature = limit(tint.temperature);
            const humidity = limit(tint.downfall) * temperature;
            const { width, height, pixels } = assets.image('colormap/grass');
            const offset = (Math.floor((1 - humidity) * (height - 1)) * width
                + Math.floor((1 - temperature) * (width - 1))) * 4;
            return (pixels[offset] << 16) | (pixels[offset + 1] << 8) | pixels[offset + 2];
        }
        default: return (tint.default ?? 0xffffff) & 0xffffff;
    }
}

function shield(assets) {
    const modern = 'entity/shield/shield_base_nopattern';
    const texture = assets.textureExists(modern) ? modern : 'entity/shield_base_nopattern';
    const atlas = [64, 64];
    return { elements: [
        entityBox([-6, -11, 1], [6, 11, 2], texture, atlas, [0, 0], [12, 22, 1]),
        entityBox([-1, -3, -5], [1, 3, 1], texture, atlas, [26, 0], [2, 6, 6]),
    ] };
}

function renderSpecial(assets, id, node) {
    const base = assets.model(node.base);
    const type = node.model.type.replace(/^minecraft:/, '');
    const special = type === 'shield' ? shield(assets) : specialBlock(id, assets.textureExists);
    if (!special) throw new Error('Unsupported special inventory model: ' + node.model.type);
    const faces = modelFaces(special.elements, {}, assets.image, () => special.tint ?? 0xffffff);
    let gui = base.gui;
    const transforms = [];
    // The reusable special shapes are upright in block coordinates. Entity-local
    // display transformations are already represented by those shapes.
    if (type === 'copper_golem_statue') {
        gui = { ...gui, rotation: [30, 45, 0] };
        transforms.push(([x, y, z]) => [x, y - 5, z]);
    } else if (type === 'banner') {
        transforms.push(([x, y, z]) => [8 + (x - 8) * 2 / 3, 8 + (y - 14) * 2 / 3, z]);
    }
    return inventoryFaces(faces, gui, transforms, base.guiLight === 'front');
}

function collectFaces(assets, id, node, parents = []) {
    const type = node.type.replace(/^minecraft:/, '');
    const transforms = node.transformation ? [...parents, createTransform(node.transformation)] : parents;
    switch (type) {
        case 'model': {
            const model = assets.model(node.model);
            const elements = model.generated ? generatedLayers(model.textures) : model.elements;
            if (!elements.length) throw new Error('No geometry for inventory model ' + node.model);
            const tints = (node.tints || []).map(tint => itemTint(assets, tint));
            const faces = modelFaces(elements, {},
                reference => assets.image(assets.resolveTexture(reference, model.textures)), index => tints[index] ?? 0xffffff);
            return { faces: inventoryFaces(faces, model.gui, transforms, model.guiLight === 'front'),
                method: model.generated ? 'inventory_sprite' : 'inventory_model' };
        }
        case 'special':
            return { faces: renderSpecial(assets, id, node), method: 'inventory_special' };
        case 'composite':
            return { faces: node.models.flatMap(child => collectFaces(assets, id, child, transforms).faces),
                method: 'inventory_composite' };
        case 'select': {
            const gui = node.property.replace(/^minecraft:/, '') === 'display_context'
                ? node.cases.find(entry => [entry.when].flat().includes('gui'))?.model : undefined;
            const selected = gui ?? node.fallback;
            return selected ? collectFaces(assets, id, selected, transforms) : { faces: [] };
        }
        case 'range_dispatch': {
            // Use the zero input frame for time, direction, and actions in progress.
            let selected = node.fallback;
            for (const entry of node.entries) {
                if (entry.threshold > 0) break;
                selected = entry.model;
            }
            return selected ? collectFaces(assets, id, selected, transforms) : { faces: [] };
        }
        case 'condition':
            return collectFaces(assets, id, node.on_false, transforms);
        case 'empty':
            return { faces: [] };
        default:
            throw new Error('Unsupported inventory model type: ' + node.type);
    }
}

function renderItem(assets, item, definition, size) {
    const itemId = 'minecraft:' + item;
    if (invisible.has(item)) return { png: render([], size).png, method: 'transparent', itemId };
    const { faces, method } = collectFaces(assets, item, definition.model);
    if (!faces.length) return { skipped: 'empty_inventory_model', itemId };
    const result = render(faces, size, inventoryView);
    if (!result.visible) throw new Error('No visible inventory geometry for ' + itemId);
    return { png: result.png, method, itemId };
}

module.exports = { renderItem };
