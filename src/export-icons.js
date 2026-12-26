'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { decode, encode } = require('./png');
const { box, modelFaces, render } = require('./block-renderer');
const { specialBlock } = require('./special-blocks');
const { renderItem } = require('./inventory-renderer');
const { potionVariants } = require('./potion-icons');
const { renderEffect, renderParticle } = require('./sprite-exporter');
const { openBedrock, bedrockEntity, bedrockBlock, bedrockItem, bedrockEffect } = require('./bedrock-exporter');
const { bedrockMob } = require('./bedrock-mobs');
const { openJavaMobs, javaMob } = require('./java-mobs');
const { openJavaEntities, javaEntity } = require('./java-entities');

const size = 128;
const defaultOutput = path.join(__dirname, '..', 'icons');
const exportModes = {
    blocks: {
        folder: 'blockstates', input: '.json', output: '.png', category: 'ブロック', label: '設置状態',
        render: (assets, id, definition) => renderBlock(assets, id, definition),
    },
    items: {
        folder: 'items', input: '.json', output: '.png', category: 'アイテム', label: 'インベントリ',
        render: (assets, id, definition) => renderItem(assets, id, definition, size),
    },
    effects: {
        folder: 'textures/mob_effect', input: '.png', output: '.png', category: 'エフェクト', label: '透過PNG',
        render: (assets, id) => renderEffect(assets, id, size),
    },
    particles: {
        folder: 'particles', input: '.json', output: '.gif', category: 'パーティクル', label: 'アニメーションGIF',
        render: (assets, id, definition) => renderParticle(assets, id, definition, size),
    },
    mobs: {
        output: '.png', size: 256, category: 'モブ', label: '透過PNG',
        render: (assets, id, _definition, iconSize) => javaMob(assets, id, iconSize),
    },
    entities: {
        output: '.png', size: 256, category: 'エンティティ', label: '透過PNG',
        render: (assets, id, _definition, iconSize) => javaEntity(assets, id, iconSize),
    },
};
const modes = Object.keys(exportModes);
const bedrockRenderers = { blocks: bedrockBlock, items: bedrockItem, effects: bedrockEffect, mobs: bedrockMob, entities: bedrockEntity };
const hidden = new Set(['air', 'cave_air', 'void_air']);
const symbols = { barrier: 'barrier', light: 'light_15', structure_void: 'structure_void' };

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function scanIds(folder, extension, prefix = '') {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
        const id = prefix + entry.name;
        if (entry.isDirectory()) return scanIds(path.join(folder, entry.name), extension, id + '/');
        return entry.isFile() && id.endsWith(extension) ? [id.slice(0, -extension.length)] : [];
    });
}

function resourceId(id) {
    const [namespace, local, extra] = id.includes(':') ? id.split(':') : ['minecraft', id];
    if (!/^[a-z0-9_.-]+$/.test(namespace) || ['.', '..'].includes(namespace)
        || extra !== undefined || !local
        || local.split('/').some(part => !/^[a-z0-9_.-]+$/.test(part) || ['.', '..'].includes(part))) {
        throw new Error('Invalid resource ID: ' + id);
    }
    return [namespace, local];
}

function openAssets(source) {
    const root = path.join(source, 'assets');
    const models = new Map();
    const images = new Map();
    const asset = (id, folder, extension) => {
        const [namespace, local] = resourceId(id);
        return path.join(root, namespace, folder, local + extension);
    };
    const textureFile = id => {
        const file = asset(id, 'textures', '.png');
        if (fs.existsSync(file)) return file;
        return asset(id.replace(/^(.*:)?(block|item)\//, '$1$2s/'), 'textures', '.png');
    };
    const textureExists = id => fs.existsSync(textureFile(id));

    function model(id, parents = new Set()) {
        const canonical = resourceId(id).join(':');
        if (models.has(canonical)) return models.get(canonical);
        if (parents.has(canonical)) throw new Error('Cyclic model inheritance: ' + id);
        const file = asset(canonical, 'models', '.json');
        const current = readJson(file);
        const parent = current.parent?.replace(/^minecraft:/, '');
        const inherited = parent && !parent.startsWith('builtin/')
            ? model(current.parent, new Set([...parents, canonical])) : {};
        const result = {
            elements: current.elements ?? inherited.elements ?? [],
            textures: { ...inherited.textures, ...current.textures },
            gui: current.display?.gui ?? inherited.gui,
            guiLight: current.gui_light ?? inherited.guiLight,
            generated: parent === 'builtin/generated' || inherited.generated,
        };
        models.set(canonical, result);
        return result;
    }

    function readTexture(id) {
        const file = textureFile(id);
        try {
            const image = decode(fs.readFileSync(file));
            const meta = file + '.mcmeta';
            return { image, metadata: fs.existsSync(meta) ? readJson(meta).animation : null };
        } catch (error) {
            throw new Error('Texture ' + id + ': ' + error.message);
        }
    }

    function image(id) {
        const canonical = resourceId(id).join(':');
        if (images.has(canonical)) return images.get(canonical);
        const { image: sourceImage, metadata } = readTexture(canonical);
        const result = metadata ? cropFrame(sourceImage, frameGrid(sourceImage, metadata), metadata.frames?.[0] ?? 0) : sourceImage;
        images.set(canonical, result);
        return result;
    }

    const animations = new Map();
    function animation(id) {
        if (animations.has(id)) return animations.get(id);
        const { image: sourceImage, metadata } = readTexture(id);
        let frames = [{ image: sourceImage, ticks: 1 }];
        if (metadata) {
            const grid = frameGrid(sourceImage, metadata);
            const order = metadata.frames?.length ? metadata.frames
                : Array.from({ length: grid.count }, (_, index) => index);
            frames = order.map(frame => {
                const ticks = frame.time ?? metadata.frametime ?? 1;
                if (!Number.isInteger(ticks) || ticks < 1 || ticks > 13107) throw new Error('Invalid texture frame delay: ' + id);
                return { image: cropFrame(sourceImage, grid, frame), ticks };
            });
        }
        animations.set(id, frames);
        return frames;
    }
    return { model, image, animation, textureExists, asset, resolveTexture };
}

function frameGrid(image, animation) {
    const shortest = Math.min(image.width, image.height);
    const width = animation.width ?? (animation.height === undefined ? shortest : image.width);
    const height = animation.height ?? (animation.width === undefined ? shortest : image.height);
    const columns = Math.floor(image.width / width);
    if (!columns || !Number.isInteger(height) || height < 1 || !Number.isInteger(width) || width < 1) {
        throw new Error('Invalid animation frame dimensions');
    }
    return { width, height, columns, count: columns * Math.floor(image.height / height) };
}

function cropFrame(image, { width, height, columns, count }, frame) {
    const index = typeof frame === 'number' ? frame : frame.index;
    if (!Number.isInteger(index) || index < 0 || index >= count) {
        throw new Error('Invalid animation frame');
    }
    const x = (index % columns) * width;
    const y = Math.floor(index / columns) * height;
    const pixels = Buffer.alloc(width * height * 4);
    for (let row = 0; row < height; row++) {
        const offset = ((y + row) * image.width + x) * 4;
        image.pixels.copy(pixels, row * width * 4, offset, offset + width * 4);
    }
    return { width, height, pixels };
}

function resolveTexture(reference, textures) {
    const visited = new Set();
    for (;;) {
        if (reference && typeof reference === 'object') reference = reference.sprite;
        if (typeof reference !== 'string') throw new Error('Unresolved model texture');
        // Some models use a texture key without the usual '#' prefix.
        if (!reference.startsWith('#') && !Object.hasOwn(textures, reference)) return reference;
        if (visited.has(reference)) throw new Error('Cyclic model texture ' + reference);
        visited.add(reference);
        reference = textures[reference.replace(/^#/, '')];
    }
}

function parseState(key) {
    return Object.fromEntries(key ? key.split(',').map(pair => pair.split('=')) : []);
}

const statePreferences = {
    axis: ['y', 'x', 'z'],
    facing: ['north', 'east', 'south', 'west', 'up', 'down'],
    horizontal_facing: ['north', 'east', 'south', 'west'],
    half: ['lower', 'bottom'],
    type: ['single', 'bottom', 'normal'],
    part: ['foot'],
    shape: ['straight', 'north_south'],
    face: ['floor', 'wall', 'ceiling'],
    hinge: ['left'],
    leaves: ['small', 'large'],
    level: ['0', '1'],
    mode: ['compare', 'save'],
    copper_golem_pose: ['standing'],
};

const isConnectable = id => /(?:_fence|_wall|_pane|iron_bars)$/.test(id);

function preferredValues(property, id) {
    const prefersUpright = /^(amethyst_cluster|(small|medium|large)_amethyst_bud|(waxed_)?(exposed_|weathered_|oxidized_)?lightning_rod)$/.test(id);
    if (property === 'facing' && prefersUpright) {
        return ['up', ...statePreferences.facing.filter(value => value !== 'up')];
    }
    // Choose a representative stair state with the steps visible to the shared camera.
    if (property === 'facing' && id.endsWith('_stairs')) return ['south', 'west', 'north', 'east'];
    if (['east', 'west'].includes(property) && isConnectable(id)) return ['true', 'low', 'side'];
    if (property === 'up' && id.endsWith('_wall')) return ['true'];
    if (property === 'age' && !/bamboo|cactus|sweet_berry_bush|fire/.test(id)) return [];
    return statePreferences[property] ?? ['false', 'none', '0', 'unconnected'];
}

function rankValue(property, value, id) {
    const rank = preferredValues(property, id).indexOf(value);
    if (rank >= 0) return rank;
    // Show recognisable crops at a mature stage.
    if (property === 'age' && preferredValues(property, id).length === 0 && /^\d+$/.test(value)) {
        return 40 - Number(value);
    }
    return 50;
}

function selectVariant(entries, id) {
    const rank = state => Object.entries(state).reduce((score, [key, value]) => score + rankValue(key, value, id), 0);
    return entries.reduce((best, entry) => rank(entry.state) < rank(best.state) ? entry : best);
}

function multipartState(parts, id) {
    const values = new Map();
    function collect(condition) {
        for (const [key, value] of Object.entries(condition || {})) {
            if (key === 'OR' || key === 'AND') {
                value.forEach(collect);
            } else {
                const options = values.get(key) ?? new Set();
                for (const allowed of String(value).split('|')) {
                    if (allowed.startsWith('!')) {
                        options.add(allowed === '!true' ? 'false' : 'true');
                    } else {
                        options.add(allowed);
                    }
                }
                values.set(key, options);
            }
        }
    }
    for (const part of parts) collect(part.when);
    const state = {};
    for (const [key, choices] of values) {
        // Some blockstates list only conditions that add optional geometry.
        const preferred = ['flower_amount', 'segment_amount'].includes(key) ? ['1'] : [];
        if (key === 'side_chain') preferred.push('unconnected');
        if (isConnectable(id) && ['north', 'south'].includes(key)) {
            preferred.push(choices.has('low') ? 'none' : 'false');
        }
        state[key] = [...preferred, ...choices].reduce((best, choice) =>
            rankValue(key, choice, id) < rankValue(key, best, id) ? choice : best);
    }
    return state;
}

function matches(condition, state) {
    return Object.entries(condition || {}).every(([key, value]) => {
        if (key === 'OR') return value.some(clause => matches(clause, state));
        if (key === 'AND') return value.every(clause => matches(clause, state));
        const pattern = String(value);
        return pattern.startsWith('!')
            ? !pattern.slice(1).split('|').includes(state[key])
            : pattern.split('|').includes(state[key]);
    });
}

function chooseModel(models) {
    if (!Array.isArray(models)) return models;
    return models.reduce((best, entry) => (entry.weight ?? 1) > (best.weight ?? 1) ? entry : best);
}

function blockModels(definition, id) {
    if (definition.multipart) {
        const state = multipartState(definition.multipart, id);
        const entries = definition.multipart.filter(part => matches(part.when, state));
        return { state, models: entries.map(part => ({ variant: chooseModel(part.apply) })) };
    }
    const entries = Object.entries(definition.variants || {}).map(([key, variants]) => ({
        state: parseState(key), variant: chooseModel(variants),
    }));
    if (!entries.length) throw new Error('No blockstate variants');
    const selected = selectVariant(entries, id);
    const models = [{ variant: selected.variant }];
    const { state } = selected;
    for (const property of ['half', 'part']) {
        const alternate = property === 'half' ? 'upper' : 'head';
        const base = property === 'half' ? 'lower' : 'foot';
        if (state[property] !== base) continue;
        const sibling = entries.find(entry => entry.state[property] === alternate
            && Object.keys(state).every(key => key === property || state[key] === entry.state[key]));
        if (!sibling) continue;
        const bedOffset = { north: [0, 0, -16], south: [0, 0, 16], east: [16, 0, 0], west: [-16, 0, 0] };
        models.push({ variant: sibling.variant, offset: property === 'half' ? [0, 16, 0] : bedOffset[state.facing] });
    }
    return { state, models };
}

function tintForBlock(assets, id, index, state) {
    if (id === 'redstone_wire') return 0x4d0000;
    if (id === 'attached_pumpkin_stem' || id === 'attached_melon_stem') return 0xe0c71c;
    if (id === 'pumpkin_stem' || id === 'melon_stem') {
        const age = Number(state.age ?? 7);
        return (age * 32 << 16) | ((255 - age * 8) << 8) | age * 4;
    }
    const file = assets.asset(id, 'items', '.json');
    if (fs.existsSync(file)) {
        const tint = readJson(file).model?.tints?.[index];
        if (tint?.type === 'minecraft:constant' && typeof tint.value === 'number') return tint.value & 0xffffff;
    }
    if (id === 'spruce_leaves') return 0x619961;
    if (id === 'birch_leaves') return 0x80a755;
    const table = /leaves|vine/.test(id) ? 'foliage' : 'grass';
    if (!assets.textureExists('colormap/' + table)) return 0x91bd59;
    const image = assets.image('colormap/' + table);
    const at = (Math.floor((image.height - 1) / 2) * image.width + Math.floor((image.width - 1) / 2)) * 4;
    return image.pixels[at] << 16 | image.pixels[at + 1] << 8 | image.pixels[at + 2];
}

function sprite(image) {
    const pixels = Buffer.alloc(size * size * 4);
    const scale = Math.max(1, Math.floor(size * 0.8 / Math.max(image.width, image.height)));
    const width = Math.min(size, image.width * scale);
    const height = Math.min(size, image.height * scale);
    const left = Math.floor((size - width) / 2);
    const top = Math.floor((size - height) / 2);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const from = (Math.floor(y * image.height / height) * image.width
                + Math.floor(x * image.width / width)) * 4;
            image.pixels.copy(pixels, ((top + y) * size + left + x) * 4, from, from + 4);
        }
    }
    return encode(size, size, pixels);
}

function renderBlock(assets, id, definition) {
    if (hidden.has(id)) return { png: render([], size).png, method: 'transparent' };
    if (Object.hasOwn(symbols, id) && assets.textureExists('item/' + symbols[id])) {
        return { png: sprite(assets.image('item/' + symbols[id])), method: 'game_symbol' };
    }
    const { state, models } = blockModels(definition, id);
    const faces = [];
    const tints = new Map();
    const tint = index => {
        if (!tints.has(index)) tints.set(index, tintForBlock(assets, id, index, state));
        return tints.get(index);
    };
    let particle;
    for (const { variant, offset } of models) {
        const model = assets.model(variant.model);
        if (model.textures.particle) particle = resolveTexture(model.textures.particle, model.textures);
        const part = modelFaces(model.elements, variant,
            reference => assets.image(resolveTexture(reference, model.textures)), tint);
        for (const face of part) {
            if (offset) face.points = face.points.map(point => point.map((value, i) => value + offset[i]));
            faces.push(face);
        }
    }
    let method = 'block_model';
    if (!faces.length) {
        const special = specialBlock(id, assets.textureExists);
        if (special) {
            method = 'special_model';
            // These shapes use south as their front in the shared item renderer.
            faces.push(...modelFaces(special.elements, { y: 180 }, assets.image, () => special.tint ?? 0xffffff));
        } else if (id === 'moving_piston') {
            method = 'representative_model';
            const model = assets.model('block/piston_head');
            faces.push(...modelFaces(model.elements, {},
                reference => assets.image(resolveTexture(reference, model.textures)), tint));
        }
    }
    const result = render(faces, size);
    if (result.visible) return { png: result.png, method, state };
    if (particle && assets.textureExists(particle)) {
        if (/^(?:minecraft:)?items?\//.test(particle)) {
            return { png: sprite(assets.image(particle)), method: 'game_symbol', state };
        }
        const fallback = box([0, 0, 0], [16, 16, 16], particle);
        return { png: render(modelFaces([fallback], {}, assets.image, tint), size).png, method: 'particle_texture', state };
    }
    throw new Error('No visible block geometry or usable texture');
}

function runExport(versionFolder, outputRoot, mode) {
    const source = path.resolve(versionFolder);
    const { folder: definitions, input, output: extension, category, label, render: renderEntry } = exportModes[mode];
    const bedrock = fs.existsSync(path.join(source, 'resource_pack'));
    const iconSize = exportModes[mode].size ?? size;
    const renderBedrock = bedrockRenderers[mode];
    if (bedrock && !renderBedrock) {
        throw new Error('統合版ではブロック、アイテム、エフェクト、モブ、エンティティから選んでください。');
    }
    const folder = path.join(source, 'assets', 'minecraft', definitions ?? 'textures/entity');
    if (!bedrock && !fs.existsSync(folder)) {
        throw new Error(`assets\\minecraft\\${definitions ?? 'textures/entity'} が見つかりません。このフォルダを含む展開済みのバージョンを指定してください。\n${source}`);
    }
    const versionFile = path.join(source, 'version.json');
    const sampleVersion = path.basename(source).match(/^bedrock-samples-v(.+?)(?:-full)?$/i)?.[1];
    const rawVersion = bedrock ? sampleVersion : fs.existsSync(versionFile) ? readJson(versionFile).id : null;
    const version = String(rawVersion || path.basename(source)).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!version || version === '.' || version === '..') throw new Error('出力に使えるバージョン名がありません。');
    const output = path.resolve(outputRoot, bedrock ? 'bedrock' : 'java', version, mode);
    const mobFolder = path.join(output, '..', 'mobs');
    const assets = bedrock ? openBedrock(source, mode, mobFolder)
        : mode === 'mobs' ? openJavaMobs(source)
        : mode === 'entities' ? openJavaEntities(source, openAssets(source), mobFolder)
        : openAssets(source);
    const ids = assets.ids ?? scanIds(folder, input).sort();
    const variants = mode === 'items' ? potionVariants(ids, assets, bedrock) : new Map();
    ids.push(...variants.keys());
    if (!ids.length) throw new Error(`${category}の定義が見つかりません。`);
    fs.mkdirSync(output, { recursive: true });
    const entries = {};
    const report = { version: rawVersion || version, source, size: iconSize, total: ids.length, [mode]: entries };
    const counts = {};
    let errors = 0;
    let skipped = 0;
    console.log(`${bedrock ? '統合版 ' : ''}${category} ${ids.length} 件を確認します（${label}）。\n${output}`);
    for (const [index, id] of ids.entries()) {
        if (index > 0 && index % 200 === 0) console.log(`  ${index} / ${ids.length}`);
        const key = 'minecraft:' + id;
        const variant = variants.get(id);
        const baseId = variant?.item ?? id;
        let result;
        let file;
        try {
            resourceId(id);
            if (bedrock) {
                result = renderBedrock(assets, baseId, iconSize, variant?.texture);
            } else {
                const definition = input === '.json' ? readJson(path.join(folder, baseId + input)) : undefined;
                if (variant?.tint != null) {
                    const tint = definition.model.tints.find(t => t.type === 'minecraft:potion');
                    tint.default = variant.tint;
                }
                result = renderEntry(assets, baseId, definition, iconSize);
            }
            if (result.fileId !== undefined) resourceId(result.fileId);
            file = (result.fileId ?? id) + extension;
        } catch (error) {
            errors++;
            entries[key] = { error: error.message };
            continue;
        }
        if (result.skipped) {
            skipped++;
            entries[key] = { skipped: result.skipped, itemId: result.itemId };
            continue;
        }
        const dest = path.join(output, file);
        if (file.includes('/')) fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, result.data ?? result.png);
        entries[key] = { file, method: result.method, state: result.state, itemId: result.itemId, frames: result.frames };
        if (variant) {
            entries[key].itemId = 'minecraft:' + baseId;
            entries[key].potion = 'minecraft:' + variant.potion;
        }
        counts[result.method] = (counts[result.method] || 0) + 1;
    }
    report.generated = ids.length - errors - skipped;
    report.methods = counts;
    if (mode !== 'blocks' || bedrock) {
        report.mode = mode;
        report.skipped = skipped;
    }
    if (bedrock || mode === 'mobs' || mode === 'entities') report.edition = bedrock ? 'bedrock' : 'java';
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(report, null, 2) + '\n');
    const skippedLabel = bedrock || mode === 'mobs' || mode === 'entities' ? `、対応素材なし ${skipped} 件`
        : mode === 'items' ? `、表示用モデルなし ${skipped} 件` : '';
    console.log(`完了 ${report.generated} / ${ids.length} 件（失敗 ${errors} 件${skippedLabel}）`);
    if (errors) process.exitCode = 1;
}

function usage() {
    console.log('export-icons.bat <blocks|items|effects|particles|mobs|entities> "<展開済みバージョンフォルダ>" ["<出力先の親フォルダ>"]');
    console.log('モード: blocks（Java版・統合版ブロック）, items（Java版・統合版アイテム）, effects（Java版・統合版エフェクト）, particles（Java版パーティクル）, mobs（統合版・Java版試作モブ）, entities（Java版・統合版エンティティ）');
    console.log('mobs は両版で村人の13職業・無職・ニート × 7バイオームの105枚も出力します。');
}

function unquote(value) {
    const input = value.trim();
    return input.startsWith('"') && input.endsWith('"') ? input.slice(1, -1) : input;
}

async function main(args) {
    if (args[0] === '--help' || args[0] === '-h') return usage();
    if (!args.length) {
        const input = readline.createInterface({ input: process.stdin, output: process.stdout });
        try {
            for (;;) {
                const choice = (await input.question('\n1. ブロックの設置状態（Java版・統合版）\n2. アイテムのインベントリ表示（Java版・統合版）\n3. エフェクト（Java版・統合版の透過PNG）\n4. パーティクル（Java版・ループGIF）\n5. モブ（統合版・Java版試作の透過PNG）\n6. エンティティ（Java版・統合版の透過PNG）\nEnter. 終了\n選択: ')).trim();
                if (choice === '') return;
                const mode = modes[Number(choice) - 1];
                if (!mode) continue;
                const folder = unquote(await input.question('バージョンフォルダ: '));
                if (!folder) return;
                const output = unquote(await input.question(`出力先の親フォルダ（Enter で ${defaultOutput}）: `));
                return runExport(folder, output || defaultOutput, mode);
            }
        } finally {
            input.close();
        }
    }
    if (!modes.includes(args[0]) || !args[1]?.trim() || args.length > 3) {
        usage();
        process.exitCode = 1;
        return;
    }
    runExport(args[1], args[2] || defaultOutput, args[0]);
}

const batchArgs = ['EXPORT_ICONS_MODE', 'EXPORT_ICONS_VERSION_FOLDER', 'EXPORT_ICONS_OUTPUT_ROOT', 'EXPORT_ICONS_EXTRA']
    .map(key => process.env[key] ?? '');
while (batchArgs.length && batchArgs.at(-1) === '') batchArgs.pop();
main(process.argv[2] === '--from-batch' ? batchArgs : process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
