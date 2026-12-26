'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { decode } = require('./png');
const { villagers, villagerTexture } = require('./villager-variants');
const { decodeTga } = require('./tga');
const { box, modelFaces, render, elementRotation } = require('./block-renderer');
const { plane } = require('./bedrock-decoration-shapes');
const { mobPose } = require('./bedrock-mob-poses');

const excluded = new Set(['armor_stand', 'tripod_camera', 'villager', 'zombie_villager']);
const families = new Set(['mob', 'fish', 'animal', 'monster']);
const directions = ['north', 'south', 'east', 'west', 'up', 'down'];
const skeletonVariants = new Set(['skeleton', 'bogged', 'stray']);
const nautiluses = new Set(['nautilus', 'zombie_nautilus']);
const fishWithMirroredTails = new Set(['cod', 'tropicalfish']);

function openBedrockMobs(source, pack, readJson, filesIn) {
    const jsonFiles = folder => filesIn(folder).filter(file => file.endsWith('.json')).sort();
    const definitions = folder => jsonFiles(folder).map(file => readJson(file, {}));
    const clients = new Map();
    for (const file of jsonFiles(path.join(pack, 'entity'))) {
        const description = readJson(file, {})['minecraft:client_entity']?.description;
        if (!description?.identifier) continue;
        // Version 1.0 files are compatibility definitions for the same entity.
        if (/\.v1\.0(?:\.entity)?\.json$/.test(file) && clients.has(description.identifier)) continue;
        clients.set(description.identifier, description);
    }
    const controllers = new Map(definitions(path.join(pack, 'render_controllers')).flatMap(file =>
        Object.entries(file.render_controllers ?? {})));
    const models = new Map();
    for (const file of definitions(path.join(pack, 'models', 'entity'))) {
        for (const model of file['minecraft:geometry'] ?? []) models.set(model.description.identifier, model);
        for (const [id, model] of Object.entries(file)) {
            if (!id.startsWith('geometry.')) continue;
            const [name, parent] = id.split(':');
            models.set(name, { ...model, parent });
        }
    }
    function resolveModel(id, parents = new Set()) {
        const model = models.get(id);
        if (!model?.parent || parents.has(id)) return model;
        const base = resolveModel(model.parent, new Set([...parents, id]));
        if (!base) return model;
        const bones = new Map((base.bones ?? []).map(bone => [bone.name, bone]));
        for (const bone of model.bones ?? []) bones.set(bone.name, { ...bones.get(bone.name), ...bone });
        const resolved = { ...base, ...model, bones: [...bones.values()], parent: undefined };
        models.set(id, resolved);
        return resolved;
    }
    for (const id of models.keys()) resolveModel(id);
    const catalog = path.join(source, 'metadata', 'vanilladata_modules', 'mojang-entities.json');
    const registered = readJson(catalog, {}).data_items?.map(entry => entry.name);
    const mobs = new Map();
    for (const file of definitions(path.join(source, 'behavior_pack', 'entities'))) {
        const entity = file['minecraft:entity'];
        const name = entity?.description?.identifier;
        if (!name?.startsWith('minecraft:') || (registered && !registered.includes(name))) continue;
        const id = name.slice(10);
        if (excluded.has(id)) continue;
        const components = [entity.components, ...Object.values(entity.component_groups ?? {})];
        if (!components.some(group => group?.['minecraft:type_family']?.family?.some(family => families.has(family)))) continue;
        const client = clients.get(name);
        mobs.set(id, { id, client, baby: false });
        const babies = components.some(group => Object.hasOwn(group ?? {}, 'minecraft:is_baby'));
        // Tadpoles already have their own entity and appearance.
        if (babies && id !== 'tadpole') mobs.set(id + '_baby', { id, client, baby: true });
    }
    const images = new Map();
    function image(reference) {
        if (typeof reference !== 'string' || !/^textures\/[a-z0-9_./-]+$/i.test(reference)
            || reference.split('/').includes('..')) return undefined;
        if (!images.has(reference)) {
            const filepath = path.join(pack, reference.replace(/\.(png|tga)$/i, ''));
            let bitmap;
            if (fs.existsSync(filepath + '.png')) bitmap = decode(fs.readFileSync(filepath + '.png'));
            else if (fs.existsSync(filepath + '.tga')) bitmap = decodeTga(fs.readFileSync(filepath + '.tga'));
            images.set(reference, bitmap);
        }
        return images.get(reference);
    }
    const ids = [...mobs.keys()];
    if (mobs.has('villager_v2')) ids.push(...villagers.keys());
    return { ids: ids.sort(), mobs, models, controllers, image, clients, registered };
}

function conditionValue(expression, baby) {
    const query = expression.trim().replace(/^\(|\)$/g, '').trim();
    if (/^!?\s*(q|query)\.is_baby$/i.test(query)) return query.startsWith('!') ? !baby : baby;
    if (/^!?\s*(q|query)\.is_[\w]+$/i.test(query)) return query.startsWith('!');
    return undefined;
}

function controllerReference(expression, arrays, baby) {
    if (typeof expression !== 'string') return undefined;
    const ternary = expression.indexOf('?');
    if (ternary !== -1) {
        let depth = 0;
        for (let i = ternary + 1; i < expression.length; i++) {
            if (expression[i] === '?') depth++;
            if (expression[i] === ':' && depth-- === 0) {
                const value = conditionValue(expression.slice(0, ternary), baby);
                const yes = expression.slice(ternary + 1, i);
                const no = expression.slice(i + 1);
                return controllerReference(value ? yes : no, arrays, baby)
                    ?? controllerReference(value ? no : yes, arrays, baby);
            }
        }
    }
    const array = expression.match(/\bArray\.[\w.]+/i)?.[0];
    if (array) {
        const key = Object.keys(arrays).find(name => name.toLowerCase() === array.toLowerCase());
        const index = Number(expression.match(/\[\s*(\d+)\s*\]/)?.[1] ?? 0);
        return controllerReference(arrays[key]?.[index], {}, baby);
    }
    return expression.match(/\b(?:Geometry|Texture)\.([\w.]+)/i)?.[1];
}

function lookup(aliases, key) {
    return key && (aliases[key] ?? Object.entries(aliases).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1]);
}

function preferred(aliases, baby) {
    const keys = Object.keys(aliases);
    const young = keys.filter(key => /(?:^|[_.])baby(?:$|[_.])/i.test(key));
    return [
        ...(baby ? ['baby', 'baby_default', ...young] : []),
        'default', ...keys.filter(key => !young.includes(key)),
    ];
}

function findMaterial(assets, mob) {
    const { client, baby } = mob;
    const geo = client.geometry ?? {};
    const textures = client.textures ?? {};
    const controllers = (client.render_controllers ?? []).flatMap(entry => {
        if (typeof entry === 'string') return assets.controllers.get(entry) ?? [];
        return Object.entries(entry).filter(([, condition]) => conditionValue(condition, baby) !== false)
            .flatMap(([name]) => assets.controllers.get(name) ?? []);
    });
    const geomRefs = controllers.map(controller => controllerReference(controller.geometry, controller.arrays?.geometries ?? {}, baby));
    const texRefs = controllers.flatMap(controller => (controller.textures ?? []).map(expression =>
        controllerReference(expression, controller.arrays?.textures ?? {}, baby)));
    function order(aliases, selected) {
        const prioritized = preferred(aliases, baby);
        const explicit = prioritized.slice(0, prioritized.indexOf('default') + 1);
        return [...explicit, ...selected, ...prioritized];
    }
    const geometry = order(geo, geomRefs).map(alias => lookup(geo, alias)).find(id => assets.models.has(id));
    const variants = mob.id === 'elder_guardian' ? ['elder']
        : mob.id === 'shulker' ? ['purple', 'undyed'] : [];
    const texture = [...variants, ...order(textures, texRefs)].map(alias => lookup(textures, alias)).find(id => assets.image(id));
    return { geometry, texture };
}

function boxUV([u, v], [w, h, d]) {
    return {
        north: [u + d, v + d, w, h], south: [u + 2 * d + w, v + d, w, h],
        east: [u + d + w, v + d, d, h], west: [u, v + d, d, h],
        up: [u + d, v, w, d], down: [u + d + w, v, w, d],
    };
}

function cubeFaces(cube, bone, texture, width, height) {
    const unfolded = Array.isArray(cube.uv) || cube.uv === undefined;
    const uv = unfolded ? boxUV(cube.uv ?? [0, 0], cube.size) : cube.uv;
    const mirror = cube.mirror ?? bone.mirror;
    return Object.fromEntries(directions.flatMap(direction => {
        const mirroredSide = { east: 'west', west: 'east' }[direction];
        const face = uv[mirror && mirroredSide ? mirroredSide : direction];
        if (!face) return [];
        const [u, v, w, h] = unfolded ? face : [...face.uv, ...(face.uv_size ?? [Math.abs(cube.size[0]), Math.abs(cube.size[1])])];
        if (!w || !h) return [];
        const from = (mirror ? u + w : u) * 16 / width;
        const to = (mirror ? u : u + w) * 16 / width;
        return [[direction, { texture, uv: [from, v * 16 / height, to, (v + h) * 16 / height], rotation: face.uv_rotation }]];
    }));
}

function bedrockRotation(value, pivot) {
    if (!value) return undefined;
    return { origin: pivot ?? [0, 0, 0], x: -value[0], y: -value[1], z: value[2] };
}

function mobElements(model, texture, image, mob) {
    const width = model.description?.texture_width ?? model.texturewidth ?? image.width;
    const height = model.description?.texture_height ?? model.textureheight ?? image.height;
    const bones = new Map((model.bones ?? []).map(bone => [bone.name, bone]));
    const elements = [];
    for (const bone of bones.values()) {
        const chain = [];
        const visited = new Set();
        for (let current = bone; current && !visited.has(current.name); current = bones.get(current.parent)) {
            visited.add(current.name);
            const rotation = bedrockRotation(current.rotation, current.pivot);
            if (rotation) chain.push(rotation);
        }
        const bind = bedrockRotation(bone.bind_pose_rotation, bone.pivot);
        if (bind) chain.unshift(bind);
        const pose = mobPose(mob.id, mob.baby, bone);
        if (mob.variant && bone.name === 'brim') pose.rotation = [-90, 0, 0];
        if (mob.variant && bone.name === 'arms') {
            pose.rotation = [-42.97, 0, 0];
            pose.offset = [0, -1, -1];
        }
        if (pose.hidden) continue;
        const posedRotation = bedrockRotation(pose.rotation, pose.pivot ?? bone.pivot);
        const offsets = pose.offsets ?? [pose.offset ?? [0, 0, 0]];
        for (const offset of offsets) for (const cube of bone.cubes ?? []) {
            const inflate = cube.inflate ?? bone.inflate ?? 0;
            const from = cube.origin.map((value, i) => Math.min(value, value + cube.size[i]) - inflate);
            const to = cube.origin.map((value, i) => Math.max(value, value + cube.size[i]) + inflate);
            if (pose.height !== undefined) to[1] = from[1] + pose.height;
            const pivot = cube.pivot ?? cube.origin.map((value, i) => value + cube.size[i] / 2);
            const rotation = bedrockRotation(cube.rotation, pivot);
            const transform = point => {
                const rotated = chain.reduce(elementRotation, point);
                return elementRotation(rotated, posedRotation).map((value, i) => value + offset[i]);
            };
            if (pose.reverseX !== undefined) {
                const oldFrom = from[0];
                from[0] = pose.reverseX - to[0];
                to[0] = pose.reverseX - oldFrom;
            }
            const faces = cubeFaces(cube, bone, texture, width, height);
            if (mob.id === 'evocation_fang' && bone.name.endsWith('_jaw')) {
                [faces.east, faces.west] = [faces.west, faces.east];
                const [u, v, right, bottom] = faces.up.uv;
                faces.up.uv = [right, v, u, bottom];
            }
            if (mob.id === 'chicken' && !mob.baby && /^leg[01]$/.test(bone.name) && faces.south) {
                // The leg silhouette is drawn as one vertical strip per leg.
                faces.north = faces.south;
            }
            if (mob.id === 'allay' && bone.name.endsWith('_wing') && faces.west) {
                // The zero-width wings reuse the same painted side on both faces.
                faces.east = faces.west;
            }
            if (mob.id === 'tadpole' && bone.name === 'tail' && cube.size[0] === 0 && faces.west) {
                // Place the tapered edge of the atlas at the tip on both faces.
                faces.east = { ...faces.west };
            }
            if (nautiluses.has(mob.id) && cube.size[2] === 0 && faces.north) {
                // The inset shell and mouth surfaces are painted on one side of the atlas.
                const [u0, v0, u1, v1] = faces.north.uv;
                faces.south = { ...faces.north, uv: [u1, v0, u0, v1] };
            }
            const mirroredTail = fishWithMirroredTails.has(mob.id) && bone.name === 'tailfin' && cube.size[0] === 0;
            const tropicalBody = mob.id === 'tropicalfish' && bone.name === 'body' && cube.size[0] > 0;
            const silverfishHead = mob.id === 'silverfish' && bone.name === 'bodyPart_0';
            const tadpoleHead = mob.id === 'tadpole' && bone.name === 'body';
            const tadpoleTail = mob.id === 'tadpole' && bone.name === 'tail';
            if (mirroredTail || tropicalBody || silverfishHead || tadpoleHead || tadpoleTail) {
                for (const side of tadpoleTail ? ['west'] : ['east', 'west']) {
                    const face = faces[side];
                    if (!face) continue;
                    const [u0, v0, u1, v1] = face.uv;
                    face.uv = [u1, v0, u0, v1];
                }
            }
            if ((silverfishHead || tadpoleHead) && faces.up) {
                // Align the dark markings on top of the head with the front eyes.
                const [u0, v0, u1, v1] = faces.up.uv;
                faces.up.uv = [u0, v1, u1, v0];
            }
            if (mob.id === 'shulker' && bone.name === 'base' && faces.down) {
                // The bottom of the open shell is visible through its rim.
                const floor = from[1] + 4;
                elements.push(plane([from[0], floor, from[2]], [to[0], floor, to[2]], texture, ['up'], faces.down.uv));
            }
            elements.push({ from, to, rotation, transform, faces });
        }
    }
    return elements;
}

function decorativeParts(assets, mob, images) {
    const addTexture = reference => {
        const image = assets.image(reference);
        if (image) images.set(reference, image);
        return image;
    };
    if (mob.id === 'snow_golem') {
        const shell = 'textures/blocks/pumpkin_side';
        const front = 'textures/blocks/pumpkin_face_off';
        const top = 'textures/blocks/pumpkin_top';
        if (!addTexture(shell) || !addTexture(front) || !addTexture(top)) return [];
        const pumpkin = box([-4.5, 19.5, -4.5], [4.5, 28.5, 4.5], shell);
        pumpkin.faces.north.texture = front;
        pumpkin.faces.up.texture = pumpkin.faces.down.texture = top;
        return [pumpkin];
    }
    if (mob.id === 'mooshroom' && !mob.baby) {
        const mushroom = 'textures/blocks/mushroom_red';
        if (!addTexture(mushroom)) return [];
        return [[-2, 22, 1], [3, 22, 8], [0, 23, -9]].flatMap(([x, y, z]) =>
            [-30, 60].map(angle => plane([x - 4, y, z], [x + 4, y + 8, z], mushroom, ['north', 'south'],
                [0, 0, 16, 16], { origin: [x, y, z], axis: 'y', angle })));
    }
    if (mob.id === 'breeze') {
        return ['breeze_wind_bottom', 'breeze_wind_mid', 'breeze_wind_top', 'breeze_eyes'].flatMap(layer => {
            const texture = mob.client.textures[layer === 'breeze_eyes' ? layer : 'breeze_wind'];
            const model = assets.models.get(mob.client.geometry[layer]);
            const image = model && addTexture(texture);
            if (!image) return [];
            return mobElements(model, texture, image, mob).map(element => ({ ...element, shade: false }));
        });
    }
    if (mob.id === 'sulfur_cube') {
        const { geometry, textures } = mob.client;
        const model = assets.models.get(mob.baby ? geometry.small : geometry.default);
        const texture = mob.baby ? textures.outer_small : textures.outer;
        const image = model && addTexture(texture);
        if (image) return mobElements(model, texture, image, mob);
    }
    if (mob.id === 'slime') {
        const model = assets.models.get(mob.client.geometry.armor);
        const texture = mob.client.textures.default;
        const image = model && addTexture(texture);
        if (image) {
            const bones = model.bones.filter(bone => bone.name === 'cube');
            return mobElements({ ...model, bones }, texture, image, mob);
        }
    }
    if (skeletonVariants.has(mob.id)) {
        const clothing = assets.models.get(mob.client.geometry.overlay);
        const clothingTexture = mob.client.textures.overlay;
        const clothingImage = clothing && addTexture(clothingTexture);
        if (clothingImage) return mobElements(clothing, clothingTexture, clothingImage, mob);
    }
    return [];
}

function closedShell(image, model) {
    const head = model.bones.find(bone => bone.name === 'head');
    const lower = head?.cubes.find(cube => cube.origin[1] === 0 && cube.size[2] > 0 && Array.isArray(cube.uv));
    if (!lower) return image;
    const pixels = Buffer.from(image.pixels);
    const uv = boxUV(lower.uv, lower.size);
    // The ends of the lower shell panels have transparent texels. Extend the painted shell
    // along each row so the side joins the rear face while leaving the mouth opening intact.
    for (const face of ['east', 'west']) {
        const [u, v, w, h] = uv[face];
        for (let y = v; y < v + h; y++) {
            const start = (y * image.width + u) * 4;
            const end = start + w * 4;
            const edge = face === 'west' ? start : end - 4;
            const step = face === 'west' ? 4 : -4;
            let sample = edge;
            while (sample >= start && sample < end && !image.pixels[sample + 3]) sample += step;
            if (sample < start || sample >= end) continue;
            for (let p = edge; p !== sample; p += step) image.pixels.copy(pixels, p, sample, sample + 4);
        }
    }
    return { ...image, pixels };
}

function tropicalFishColors(image, pattern) {
    const pixels = Buffer.from(image.pixels);
    for (let i = 0; i < pixels.length; i += 4) {
        pixels[i + 1] = Math.round(pixels[i + 1] * 0.66);
        pixels[i + 2] = Math.round(pixels[i + 2] * 0.31);
        if (pattern?.width === image.width && pattern.height === image.height && pattern.pixels[i + 3]) {
            pattern.pixels.copy(pixels, i, i, i + 4);
        }
    }
    return { ...image, pixels };
}

function layerTexture(image, overlay) {
    if (overlay?.width !== image.width || overlay.height !== image.height) return image;
    const pixels = Buffer.from(image.pixels);
    for (let i = 0; i < pixels.length; i += 4) {
        const alpha = overlay.pixels[i + 3] / 255;
        if (!alpha) continue;
        const under = pixels[i + 3] / 255 * (1 - alpha);
        for (let j = 0; j < 3; j++) pixels[i + j] =
            Math.round((overlay.pixels[i + j] * alpha + pixels[i + j] * under) / (alpha + under));
        pixels[i + 3] = Math.round((alpha + under) * 255);
    }
    return { ...image, pixels };
}

function bedrockMob(assets, id, size) {
    const variant = villagers.get(id);
    if (variant) {
        const result = renderBedrockModel(assets, { ...assets.mobs.get('villager_v2'), variant }, size);
        return { ...result, fileId: id };
    }
    return renderBedrockModel(assets, assets.mobs.get(id), size);
}

function renderBedrockModel(assets, mob, size) {
    const id = mob.id;
    if (!mob.client) return { skipped: 'no_client_entity' };
    const { geometry, texture } = findMaterial(assets, mob);
    if (!geometry || !texture) return { skipped: !geometry ? 'no_entity_model' : 'no_entity_texture' };
    const mainImage = assets.image(texture);
    const model = assets.models.get(geometry);
    const elements = mobElements(model, texture, mainImage, mob);
    const images = new Map([[texture, mainImage]]);
    if (['cave_spider', 'spider', 'enderman'].includes(mob.id)) {
        // These materials use alpha 3 as an emissive eye mask.
        const pixels = Buffer.from(mainImage.pixels);
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] === 3) pixels[i] = 255;
        }
        images.set(texture, { ...mainImage, pixels });
    }
    if (mob.id === 'blaze' || mob.id === 'glow_squid') {
        // These textures use alpha 90 for their glowing material, not for transparency.
        const pixels = Buffer.from(mainImage.pixels);
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] === 90) pixels[i] = 255;
        }
        images.set(texture, { ...mainImage, pixels });
    }
    if (nautiluses.has(mob.id)) images.set(texture, closedShell(mainImage, model));
    if (mob.id === 'tropicalfish' && geometry === mob.client.geometry.typeA) {
        images.set(texture, tropicalFishColors(mainImage, assets.image(mob.client.textures.aPattern1)));
    }
    if (mob.id === 'sheep') {
        // The sheep material uses alpha as a dye mask. The face and legs are opaque.
        const pixels = Buffer.from(mainImage.pixels);
        for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
        images.set(texture, { ...mainImage, pixels });
        if (!mob.baby) {
            const body = assets.models.get(mob.client.geometry.sheared);
            if (body) elements.unshift(...mobElements(body, texture, mainImage, mob));
        }
    }
    elements.push(...decorativeParts(assets, mob, images));
    if (mob.variant) {
        const image = villagerTexture(mainImage, mob.variant, key => assets.image(mob.client.textures[key]), true);
        if (!image) return { skipped: 'no_entity_texture' };
        images.set(texture, image);
    } else if (mob.id === 'villager_v2') {
        const biome = mob.client.textures[mob.baby ? 'baby_plains' : 'plains'];
        images.set(texture, layerTexture(mainImage, assets.image(biome)));
    }
    if (mob.id === 'trader_llama') {
        const decor = mob.client.textures[mob.baby ? 'baby_decor_wandering_trader' : 'decor_wandering_trader'];
        images.set(texture, layerTexture(mainImage, assets.image(decor)));
    }
    const yaw = nautiluses.has(mob.id) ? 180
        : ['allay', 'vex', 'enderman'].includes(mob.id) ? 35
        : skeletonVariants.has(mob.id) ? 25
        : mob.id === 'shulker' ? 20
        : fishWithMirroredTails.has(mob.id) ? -22
        : mob.id === 'tadpole' ? -15
        : mob.id === 'silverfish' ? 10
        : mob.id === 'polar_bear' && !mob.baby ? 15 : 0;
    const viewState = { y: ['thrown_trident', 'evocation_fang'].includes(id) ? 45 : yaw };
    const faces = modelFaces(elements, viewState, reference => images.get(reference), () => 0xffffff);
    if (id === 'evocation_fang') {
        faces.push(...faces.map(face => ({ ...face, normal: face.normal.map(n => -n) })));
    }
    const result = render(faces, size, undefined, mob.baby ? 0.65 : 0.82);
    const state = { entity: 'minecraft:' + mob.id, baby: mob.baby, geometry, texture, ...mob.variant };
    const fileId = id.replace(/^(villager|zombie_villager)_v2$/, '$1') + (mob.baby ? '_baby' : '');
    return result.visible ? { png: result.png, method: 'bedrock_mob_model', state, fileId } : { skipped: 'empty_entity_model' };
}

module.exports = { openBedrockMobs, bedrockMob, renderBedrockModel };
