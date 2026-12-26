'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { decode } = require('./png');
const { villagers, villagerTexture } = require('./villager-variants');
const { box, elementRotation, modelFaces, render } = require('./block-renderer');
const { plane } = require('./bedrock-decoration-shapes');

const models = {
    allay: ['animal.allay.AllayModel', 'allay/allay', { yaw: 35 }],
    armadillo: ['animal.armadillo.AdultArmadilloModel', 'armadillo/armadillo'],
    armadillo_baby: ['animal.armadillo.BabyArmadilloModel', 'armadillo/armadillo_baby'],
    axolotl: ['animal.axolotl.AdultAxolotlModel', 'axolotl/axolotl_lucy'],
    axolotl_baby: ['animal.axolotl.BabyAxolotlModel', 'axolotl/axolotl_lucy_baby'],
    bat: ['ambient.BatModel', 'bat/bat'],
    bee: ['animal.bee.AdultBeeModel', 'bee/bee'],
    bee_baby: ['animal.bee.BabyBeeModel', 'bee/bee_baby'],
    blaze: ['monster.blaze.BlazeModel', 'blaze/blaze'],
    bogged: ['monster.skeleton.BoggedModel', 'skeleton/bogged', { coat: 'skeleton/bogged_overlay', coatInflate: 0.2, yaw: 25 }],
    breeze: ['monster.breeze.BreezeModel', 'breeze/breeze', { extraLayers: [
        ['createWindLayer', 'breeze/breeze_wind'], ['createEyesLayer', 'breeze/breeze_eyes'],
    ] }],
    camel: ['animal.camel.AdultCamelModel', 'camel/camel'],
    camel_baby: ['animal.camel.BabyCamelModel', 'camel/camel_baby'],
    camel_husk: ['animal.camel.AdultCamelModel', 'camel/camel_husk'],
    cat: ['animal.feline.AdultFelineModel', 'cat/cat_calico', { factory: 'createBodyMesh', mesh: [64, 32] }],
    cat_baby: ['animal.feline.BabyFelineModel', 'cat/cat_calico_baby', { factory: 'createBabyLayer' }],
    cave_spider: ['monster.spider.SpiderModel', 'spider/cave_spider', { factory: 'createSpiderBodyLayer', overlay: 'spider/spider_eyes' }],
    chicken: ['animal.chicken.AdultChickenModel', 'chicken/chicken_temperate'],
    chicken_baby: ['animal.chicken.BabyChickenModel', 'chicken/chicken_temperate_baby'],
    cod: ['animal.fish.CodModel', 'fish/cod', { yaw: -22 }],
    copper_golem: ['animal.golem.CopperGolemModel', 'copper_golem/copper_golem', { overlay: 'copper_golem/copper_golem_eyes' }],
    cow: ['animal.cow.CowModel', 'cow/cow_temperate'],
    cow_baby: ['animal.cow.BabyCowModel', 'cow/cow_temperate_baby'],
    creaking: ['monster.creaking.CreakingModel', 'creaking/creaking', { overlay: 'creaking/creaking_eyes' }],
    creeper: ['monster.creeper.CreeperModel', 'creeper/creeper', { undeformed: true }],
    dolphin: ['animal.dolphin.DolphinModel', 'dolphin/dolphin', { yaw: -20 }],
    dolphin_baby: ['animal.dolphin.BabyDolphinModel', 'dolphin/dolphin_baby', { yaw: -20 }],
    donkey: ['animal.equine.DonkeyModel', 'horse/donkey', { args: [0.87] }],
    donkey_baby: ['animal.equine.BabyDonkeyModel', 'horse/donkey_baby', { factory: 'createBabyLayer' }],
    drowned: ['monster.zombie.DrownedModel', 'zombie/drowned', { undeformed: true, coat: 'zombie/drowned_outer_layer' }],
    drowned_baby: ['monster.zombie.BabyDrownedModel', 'zombie/drowned_baby', { undeformed: true, coat: 'zombie/drowned_outer_layer_baby' }],
    elder_guardian: ['monster.guardian.GuardianModel', 'guardian/guardian_elder', { factory: 'createElderGuardianLayer' }],
    ender_dragon: ['monster.dragon.EnderDragonModel', 'enderdragon/dragon', { overlay: 'enderdragon/dragon_eyes', yaw: 15 }],
    enderman: ['monster.enderman.EndermanModel', 'enderman/enderman', { overlay: 'enderman/enderman_eyes', yaw: 30 }],
    endermite: ['monster.endermite.EndermiteModel', 'endermite/endermite'],
    evoker: ['monster.illager.IllagerModel', 'illager/evoker'],
    fox: ['animal.fox.AdultFoxModel', 'fox/fox'],
    fox_baby: ['animal.fox.BabyFoxModel', 'fox/fox_baby'],
    frog: ['animal.frog.FrogModel', 'frog/frog_temperate'],
    ghast: ['monster.ghast.GhastModel', 'ghast/ghast'],
    giant: ['HumanoidModel', 'zombie/zombie', { factory: 'createMesh', mesh: [64, 64] }],
    glow_squid: ['animal.squid.SquidModel', 'squid/glow_squid'],
    glow_squid_baby: ['animal.squid.BabySquidModel', 'squid/glow_squid_baby'],
    goat: ['animal.goat.GoatModel', 'goat/goat'],
    goat_baby: ['animal.goat.BabyGoatModel', 'goat/goat_baby'],
    guardian: ['monster.guardian.GuardianModel', 'guardian/guardian'],
    happy_ghast: ['animal.ghast.HappyGhastModel', 'ghast/happy_ghast', { args: [0, { grow: 0 }] }],
    happy_ghast_baby: ['animal.ghast.HappyGhastModel', 'ghast/happy_ghast_baby', { args: [1, { grow: 0 }] }],
    hoglin: ['monster.hoglin.HoglinModel', 'hoglin/hoglin'],
    hoglin_baby: ['monster.hoglin.BabyHoglinModel', 'hoglin/hoglin_baby'],
    horse: ['animal.equine.AbstractEquineModel', 'horse/horse_brown', { factory: 'createBodyMesh', mesh: [64, 64] }],
    horse_baby: ['animal.equine.BabyHorseModel', 'horse/horse_brown_baby', { factory: 'createBabyMesh', mesh: [64, 64] }],
    husk: ['HumanoidModel', 'zombie/husk', { factory: 'createMesh', mesh: [64, 64] }],
    husk_baby: ['monster.zombie.BabyZombieModel', 'zombie/husk_baby', { undeformed: true }],
    illusioner: ['monster.illager.IllagerModel', 'illager/illusioner'],
    iron_golem: ['animal.golem.IronGolemModel', 'iron_golem/iron_golem'],
    llama: ['animal.llama.LlamaModel', 'llama/llama_creamy', { undeformed: true }],
    llama_baby: ['animal.llama.BabyLlamaModel', 'llama/llama_creamy_baby', { undeformed: true }],
    magma_cube: ['monster.slime.MagmaCubeModel', 'slime/magmacube'],
    mooshroom: ['animal.cow.CowModel', 'cow/mooshroom_red'],
    mooshroom_baby: ['animal.cow.BabyCowModel', 'cow/mooshroom_red_baby'],
    mule: ['animal.equine.DonkeyModel', 'horse/mule', { args: [0.92] }],
    mule_baby: ['animal.equine.BabyDonkeyModel', 'horse/mule_baby', { factory: 'createBabyLayer' }],
    nautilus: ['animal.nautilus.NautilusModel', 'nautilus/nautilus', { yaw: 180 }],
    nautilus_baby: ['animal.nautilus.NautilusModel', 'nautilus/nautilus_baby', { factory: 'createBabyBodyLayer', yaw: 180 }],
    ocelot: ['animal.feline.AdultFelineModel', 'cat/ocelot', { factory: 'createBodyMesh', mesh: [64, 32] }],
    ocelot_baby: ['animal.feline.BabyFelineModel', 'cat/ocelot_baby', { factory: 'createBabyLayer' }],
    panda: ['animal.panda.PandaModel', 'panda/panda'],
    panda_baby: ['animal.panda.BabyPandaModel', 'panda/panda_baby'],
    parched: ['monster.skeleton.SkeletonModel', 'skeleton/parched', { factory: 'createSingleModelDualBodyLayer', yaw: 25 }],
    parrot: ['animal.parrot.ParrotModel', 'parrot/parrot_red_blue'],
    phantom: ['monster.phantom.PhantomModel', 'phantom/phantom', { overlay: 'phantom/phantom_eyes' }],
    pig: ['animal.pig.PigModel', 'pig/pig_temperate', { undeformed: true }],
    pig_baby: ['animal.pig.BabyPigModel', 'pig/pig_temperate_baby', { undeformed: true }],
    piglin: ['monster.piglin.AdultPiglinModel', 'piglin/piglin'],
    piglin_baby: ['monster.piglin.BabyPiglinModel', 'piglin/piglin_baby'],
    piglin_brute: ['monster.piglin.AdultPiglinModel', 'piglin/piglin_brute'],
    pillager: ['monster.illager.IllagerModel', 'illager/pillager'],
    polar_bear: ['animal.polarbear.PolarBearModel', 'bear/polarbear'],
    polar_bear_baby: ['animal.polarbear.BabyPolarBearModel', 'bear/polarbear_baby'],
    pufferfish: ['animal.fish.PufferfishBigModel', 'fish/pufferfish', { yaw: -12 }],
    rabbit: ['animal.rabbit.AdultRabbitModel', 'rabbit/rabbit_brown'],
    rabbit_baby: ['animal.rabbit.BabyRabbitModel', 'rabbit/rabbit_brown_baby'],
    ravager: ['monster.ravager.RavagerModel', 'illager/ravager'],
    salmon: ['animal.fish.SalmonModel', 'fish/salmon', { yaw: -22 }],
    sheep: ['animal.sheep.SheepModel', 'sheep/sheep', { fur: true }],
    sheep_baby: ['animal.sheep.BabySheepModel', 'sheep/sheep_baby'],
    shulker: ['monster.shulker.ShulkerModel', 'shulker/shulker_purple', { yaw: 20 }],
    silverfish: ['monster.silverfish.SilverfishModel', 'silverfish/silverfish', { yaw: 10 }],
    skeleton: ['monster.skeleton.SkeletonModel', 'skeleton/skeleton'],
    skeleton_horse: ['animal.equine.AbstractEquineModel', 'horse/horse_skeleton', { factory: 'createBodyMesh', mesh: [64, 64] }],
    skeleton_horse_baby: ['animal.equine.BabyHorseModel', 'horse/horse_skeleton_baby', { factory: 'createBabyMesh', mesh: [64, 64] }],
    slime: ['monster.slime.SlimeModel', 'slime/slime', { factory: 'createInnerBodyLayer', outer: true }],
    sniffer: ['animal.sniffer.SnifferModel', 'sniffer/sniffer'],
    sniffer_baby: ['animal.sniffer.SniffletModel', 'sniffer/snifflet'],
    snow_golem: ['animal.golem.SnowGolemModel', 'snow_golem/snow_golem'],
    spider: ['monster.spider.SpiderModel', 'spider/spider', { factory: 'createSpiderBodyLayer', overlay: 'spider/spider_eyes' }],
    squid: ['animal.squid.SquidModel', 'squid/squid'],
    squid_baby: ['animal.squid.BabySquidModel', 'squid/squid_baby'],
    stray: ['monster.skeleton.SkeletonModel', 'skeleton/stray', { coat: 'skeleton/stray_overlay', coatInflate: 0.25 }],
    strider: ['monster.strider.AdultStriderModel', 'strider/strider'],
    strider_baby: ['monster.strider.BabyStriderModel', 'strider/strider_baby'],
    sulfur_cube: ['monster.slime.SulfurCubeModel', 'sulfur_cube/sulfur_cube_inner', { factory: 'createInnerBodyLayer', extraLayers: [
        ['createOuterBodyLayer', 'sulfur_cube/sulfur_cube_outer'],
    ] }],
    tadpole: ['animal.frog.TadpoleModel', 'tadpole/tadpole', { yaw: -22 }],
    trader_llama: ['animal.llama.LlamaModel', 'llama/llama_creamy', { undeformed: true, coat: 'equipment/llama_body/trader_llama' }],
    trader_llama_baby: ['animal.llama.BabyLlamaModel', 'llama/llama_creamy_baby', { undeformed: true, coat: 'equipment/llama_body/trader_llama_baby' }],
    tropical_fish: ['animal.fish.TropicalFishSmallModel', 'fish/tropical_a', { undeformed: true, yaw: -22, coat: 'fish/tropical_a_pattern_1' }],
    turtle: ['animal.turtle.AdultTurtleModel', 'turtle/turtle'],
    turtle_baby: ['animal.turtle.BabyTurtleModel', 'turtle/turtle_baby'],
    vex: ['monster.vex.VexModel', 'illager/vex', { yaw: 35 }],
    villager: ['npc.VillagerModel', 'villager/villager', { factory: 'createBodyModel', mesh: [64, 64], coat: 'villager/type/plains' }],
    villager_baby: ['npc.BabyVillagerModel', 'villager/villager_baby', { factory: 'createBodyModel', mesh: [64, 64], coat: 'villager/baby/plains' }],
    vindicator: ['monster.illager.IllagerModel', 'illager/vindicator'],
    wandering_trader: ['npc.VillagerModel', 'wandering_trader/wandering_trader', { factory: 'createBodyModel', mesh: [64, 64] }],
    warden: ['monster.warden.WardenModel', 'warden/warden', { overlay: 'warden/warden_bioluminescent_layer' }],
    witch: ['monster.witch.WitchModel', 'witch/witch'],
    wither: ['monster.wither.WitherBossModel', 'wither/wither', { undeformed: true }],
    wither_skeleton: ['monster.skeleton.SkeletonModel', 'skeleton/wither_skeleton'],
    wolf: ['animal.wolf.AdultWolfModel', 'wolf/wolf', { mesh: [64, 32] }],
    wolf_baby: ['animal.wolf.BabyWolfModel', 'wolf/wolf_baby'],
    zoglin: ['monster.hoglin.HoglinModel', 'hoglin/zoglin'],
    zoglin_baby: ['monster.hoglin.BabyHoglinModel', 'hoglin/zoglin_baby'],
    zombie: ['HumanoidModel', 'zombie/zombie', { factory: 'createMesh', mesh: [64, 64] }],
    zombie_baby: ['monster.zombie.BabyZombieModel', 'zombie/zombie_baby', { undeformed: true }],
    zombie_horse: ['animal.equine.AbstractEquineModel', 'horse/horse_zombie', { factory: 'createBodyMesh', mesh: [64, 64] }],
    zombie_horse_baby: ['animal.equine.BabyHorseModel', 'horse/horse_zombie_baby', { factory: 'createBabyMesh', mesh: [64, 64] }],
    zombie_nautilus: ['animal.nautilus.NautilusModel', 'nautilus/zombie_nautilus', { yaw: 180 }],
    zombie_villager: ['monster.zombie.ZombieVillagerModel', 'zombie_villager/zombie_villager'],
    zombie_villager_baby: ['monster.zombie.BabyZombieVillagerModel', 'zombie_villager/zombie_villager_baby'],
    zombified_piglin: ['monster.piglin.AdultZombifiedPiglinModel', 'piglin/zombified_piglin'],
    zombified_piglin_baby: ['monster.piglin.BabyZombifiedPiglinModel', 'piglin/zombified_piglin_baby'],
};
const modelPackage = 'net.minecraft.client.model.';
const modelBuilders = /^(?:create(?:\w*(?:Layer|Model|Mesh)|Legs|BodyLayerWithCustomLeftArmsAndLegs)|addHead|getSpike(?:[XYZ]|Offset)|modifyMesh|lambda\$createBodyLayer\$0)$/;
const branches = {
    ifeq: value => value === 0,
    ifle: value => value <= 0,
    if_icmpge: (left, right) => left >= right,
    if_icmple: (left, right) => left <= right,
};

function readMethods(source, name) {
    let listing;
    try {
        listing = execFileSync('javap', ['-classpath', source, '-c', '-p', name], {
            encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
        });
    } catch (error) {
        if (error.code === 'ENOENT') throw new Error('JDK の javap を PATH に追加してください。');
        throw error;
    }
    const methods = new Map();
    let instructions;
    for (const line of listing.split(/\r?\n/)) {
        if (/^  \S/.test(line)) {
            const name = line.trim() === 'static {};' ? '<clinit>' : line.match(/ ([\w$]+)\(/)?.[1];
            instructions = name && (name === '<clinit>' || modelBuilders.test(name)) ? [] : undefined;
            if (instructions) methods.set(name, instructions);
        }
        const instruction = line.match(/^\s+(\d+):\s+(\w+)\s*(.*)$/);
        if (instruction && instructions) instructions.push(instruction.slice(1));
    }
    return methods;
}

function readStaticField(assets, owner, name) {
    if (!assets.fields.has(owner)) {
        assets.fields.set(owner, new Map());
        buildLayer(assets, owner, '<clinit>');
    }
    const fields = assets.fields.get(owner);
    if (!fields.has(name)) throw new Error('Unsupported model field: ' + name);
    return fields.get(name);
}

function modelField(className, operand) {
    const match = operand.match(/\/\/\s+Field (?:(\S+)\.)?([\w$]+):/);
    if (!match) throw new Error('Unrecognized model field: ' + operand);
    return [match[1]?.replaceAll('/', '.') ?? className, match[2]];
}

function legacyRandom(seed) {
    const multiplier = 25214903917n;
    const mask = (1n << 48n) - 1n;
    let state = (BigInt(seed) ^ multiplier) & mask;
    return bound => {
        let bits, value;
        do {
            state = (state * multiplier + 11n) & mask;
            bits = Number(state >> 17n);
            if ((bound & (bound - 1)) === 0) return Math.floor(bits * bound / 2 ** 31);
            value = bits % bound;
        } while (bits - value + bound - 1 >= 2 ** 31);
        return value;
    };
}

// Run only the small builder instruction set used by the prototype's model factories.
// The Minecraft client and its libraries are never loaded.
function buildLayer(assets, className, method, args = []) {
    if (!assets.methods.has(className)) assets.methods.set(className, readMethods(assets.source, className));
    const instructions = assets.methods.get(className).get(method);
    if (!instructions?.length) throw new Error('Model builder method not found: ' + method);
    const stack = [];
    const locals = [...args];
    const builders = {
        'MeshDefinition."<init>"': () => undefined,
        'MeshDefinition.getRoot': mesh => mesh,
        'MeshDefinition.apply': (mesh, transform) => transform(mesh),
        'MeshDefinition.transformed': (mesh, transform) => ({
            ...mesh, ...transform({ offset: mesh.offset ?? [0, 0, 0], angles: mesh.angles ?? [0, 0, 0] }),
        }),
        'CubeListBuilder."<init>"': () => undefined,
        'CubeListBuilder.create': () => ({ cubes: [], uv: [0, 0], mirror: false }),
        'CubeListBuilder.texOffs': (builder, u, v) => {
            builder.uv = [u, v];
            return builder;
        },
        'CubeListBuilder.mirror': (builder, mirror = true) => {
            builder.mirror = Boolean(mirror);
            return builder;
        },
        'CubeDeformation."<init>"': (deformation, grow) => { deformation.grow = grow; },
        'CubeDeformation.extend': (deformation, grow) => ({ grow: deformation.grow + grow }),
        'PartPose.offset': (x, y, z) => ({ offset: [x, y, z], angles: [0, 0, 0] }),
        'PartPose.offsetAndRotation': (x, y, z, rx, ry, rz) => ({ offset: [x, y, z], angles: [rx, ry, rz] }),
        'PartPose.rotation': (rx, ry, rz) => ({ offset: [0, 0, 0], angles: [rx, ry, rz] }),
        'PartPose.translated': (pose, ...offset) => ({ ...pose, offset: pose.offset.map((value, index) => value + offset[index]) }),
        'PartDefinition.getChild': (parent, name) => parent.children.get(name),
        'PartDefinition.clearChild': (parent, name) => { parent.children.delete(name); return parent; },
        'PartDefinition.retainPartsAndChildren': (parent, names) => {
            function prune(part) {
                part.cubes = [];
                for (const [name, child] of part.children) {
                    if (!names.includes(name) && !prune(child)) part.children.delete(name);
                }
                return part.children.size > 0;
            }
            prune(parent);
        },
        'Set.of': (...names) => names,
        'PartDefinition.addOrReplaceChild': (parent, name, builder, pose) => {
            const part = { ...pose, cubes: builder.cubes.slice(), children: parent.children.get(name)?.children ?? new Map() };
            parent.children.set(name, part);
            return part;
        },
        'LayerDefinition.create': (root, width, height) => ({ root, width, height }),
        'LayerDefinition.apply': (layer, transform) => transform(layer),
        'MeshTransformer.scaling': scale => layer => ({ ...layer, scale: (layer.scale ?? 1) * scale }),
        // Whole-model translations cancel out when render() centers the projected bounds.
        'MeshTransformer.translating': () => layer => layer,
        'RandomSource.createThreadLocalInstance': legacyRandom,
        'RandomSource.nextInt': (random, bound) => random(bound),
        'Mth.cos': Math.cos,
        'Mth.sin': Math.sin,
        'Math.cos': Math.cos,
        'Math.sin': Math.sin,
        addHead: (...values) => buildLayer(assets, modelPackage + 'monster.piglin.AbstractPiglinModel', 'addHead', values),
        getPartName: index => 'part' + index,
        createTentacleName: index => 'tentacle' + index,
        getSegmentName: index => 'segment' + index,
        createSegmentName: index => 'segment' + index,
        getLayerName: index => 'layer' + index,
        'PartNames.tentacle': index => 'tentacle' + index,
        neckName: index => 'neck' + index,
        tailName: index => 'tail' + index,
        createSpikeName: index => 'spike' + index,
    };
    const address = new Map(instructions.map(([offset], index) => [offset, index]));
    for (let pc = 0, steps = 0; pc < instructions.length; pc++) {
        if (++steps > 20000) throw new Error('Model builder did not finish: ' + method);
        const [, op, operand] = instructions[pc];
        const local = op.match(/^[aifd](load|store)(?:_(\d+))?$/);
        const constant = op.match(/^[if]const_(m1|\d)$/);
        if (local) {
            const [, access, shortIndex] = local;
            const index = shortIndex ?? Number(operand.trim());
            if (access === 'load') stack.push(locals[index]);
            else locals[index] = stack.pop();
        } else if (constant) {
            stack.push(constant[1] === 'm1' ? -1 : Number(constant[1]));
        } else if (op === 'bipush' || op === 'sipush') {
            stack.push(Number(operand.trim()));
        } else if (['ldc', 'ldc_w', 'ldc2_w'].includes(op)) {
            const value = operand.match(/\/\/\s+(String|float|int|double|long) (.*)$/);
            if (!value) throw new Error('Unsupported model constant: ' + operand);
            stack.push(value[1] === 'String' ? value[2] : Number.parseFloat(value[2]));
        } else if (op === 'new' && /\/MeshDefinition\s*$/.test(operand)) {
            stack.push({ children: new Map() });
        } else if (op === 'new' && /\/CubeListBuilder\s*$/.test(operand)) {
            stack.push(builders['CubeListBuilder.create']());
        } else if (op === 'new' && /\/CubeDeformation\s*$/.test(operand)) {
            stack.push({ grow: 0 });
        } else if (op === 'getstatic' && /\/CubeDeformation\.NONE:/.test(operand)) {
            stack.push({ grow: 0 });
        } else if (op === 'getstatic' && /\/PartPose\.ZERO:/.test(operand)) {
            stack.push(builders['PartPose.offset'](0, 0, 0));
        } else if (op === 'getstatic') {
            const [owner, name] = modelField(className, operand);
            stack.push(readStaticField(assets, owner, name));
        } else if (op === 'putstatic') {
            const [owner, name] = modelField(className, operand);
            assets.fields.get(owner).set(name, stack.pop());
        } else if (op === 'newarray' || op === 'anewarray') {
            stack.push(new Array(stack.pop()).fill(0));
        } else if (/^[aif]astore$/.test(op)) {
            const value = stack.pop();
            const index = stack.pop();
            stack.pop()[index] = value;
        } else if (/^[aif]aload$/.test(op)) {
            const index = stack.pop();
            stack.push(stack.pop()[index]);
        } else if (/^i(add|sub|mul|div|rem)$/.test(op)) {
            const right = stack.pop();
            const left = stack.pop();
            const operations = { iadd: () => left + right, isub: () => left - right, imul: () => left * right,
                idiv: () => Math.trunc(left / right), irem: () => left % right };
            stack.push(operations[op]());
        } else if (/^f(add|sub|mul|div)$/.test(op)) {
            const right = stack.pop();
            const left = stack.pop();
            const operations = { fadd: () => left + right, fsub: () => left - right, fmul: () => left * right, fdiv: () => left / right };
            stack.push(Math.fround(operations[op]()));
        } else if (/^d(add|mul|div)$/.test(op)) {
            const right = stack.pop();
            const left = stack.pop();
            stack.push(op === 'dadd' ? left + right : op === 'dmul' ? left * right : left / right);
        } else if (op === 'i2f' || op === 'd2f') {
            stack.push(Math.fround(stack.pop()));
        } else if (op === 'i2d' || op === 'f2d') {
            // JavaScript already stores these numbers as doubles.
        } else if (op === 'iinc') {
            const [slot, amount] = operand.trim().split(/,\s*/).map(Number);
            locals[slot] += amount;
        } else if (Object.hasOwn(branches, op) || op === 'goto') {
            const compare = branches[op];
            if (!compare || compare(...stack.splice(-compare.length))) {
                const target = address.get(operand.trim());
                if (target === undefined) throw new Error('Invalid branch in model builder: ' + operand);
                pc = target - 1;
            }
        } else if (op === 'dup') {
            stack.push(stack.at(-1));
        } else if (op === 'pop') {
            stack.pop();
        } else if (op === 'invokedynamic' && className.endsWith('.DonkeyModel') && method === '<clinit>') {
            stack.push(layer => {
                buildLayer(assets, className, 'modifyMesh', [layer.root]);
                return layer;
            });
        } else if (op === 'invokedynamic' && className.endsWith('.CopperGolemModel') && method === 'createBodyLayer') {
            stack.push(pose => buildLayer(assets, className, 'lambda$createBodyLayer$0', [pose]));
        } else if (['invokestatic', 'invokevirtual', 'invokespecial', 'invokeinterface'].includes(op)) {
            const call = operand.match(/\/\/\s+(?:Interface)?Method (\S+):\(([^)]*)\)(\S+)/);
            if (!call) throw new Error('Unsupported model builder call: ' + operand);
            const [, target, parameters, result] = call;
            const count = (parameters.match(/L[^;]+;|[DFIJZ]/g) ?? []).length;
            const values = stack.splice(stack.length - count, count);
            if (op !== 'invokestatic') values.unshift(stack.pop());
            let value;
            const builder = target.split('/').at(-1);
            if (builder === 'CubeListBuilder.addBox') {
                const cubeList = values.shift();
                if (typeof values[0] === 'string') values.shift();
                const [x, y, z, w, h, d, extra, texV] = values;
                const uv = texV === undefined ? cubeList.uv : [extra, texV];
                const mirror = parameters.endsWith('Z') ? Boolean(extra) : cubeList.mirror;
                cubeList.cubes.push({ origin: [x, y, z], size: [w, h, d], inflate: extra?.grow ?? 0, uv, mirror });
                value = cubeList;
            } else if (Object.hasOwn(builders, builder)) {
                value = builders[builder](...values);
            } else {
                const separator = target.lastIndexOf('.');
                const owner = separator === -1 ? className : target.slice(0, separator).replaceAll('/', '.');
                const name = target.slice(separator + 1);
                if (!owner.startsWith(modelPackage) || !modelBuilders.test(name)) {
                    throw new Error('Unsupported model builder: ' + target);
                }
                value = buildLayer(assets, owner, name, values);
            }
            if (result !== 'V') stack.push(value);
        } else if (op === 'areturn' || op === 'freturn') {
            return stack.pop();
        } else if (op === 'return') {
            return undefined;
        } else {
            throw new Error('Unsupported model instruction: ' + op);
        }
    }
    throw new Error('Model builder did not return a layer: ' + method);
}

function javaCube(cube, width, height, texture) {
    const [u, v] = cube.uv;
    const [x, y, z] = cube.origin;
    const [w, h, d] = cube.size;
    const grow = cube.inflate;
    // Java entities use downward Y, while the icon renderer uses upward Y.
    const from = [x - grow, -y - h - grow, z - grow];
    const to = [x + w + grow, -y + grow, z + d + grow];
    const regions = {
        west: [u, v + d, d, h], north: [u + d, v + d, w, h],
        east: [u + d + w, v + d, d, h], south: [u + 2 * d + w, v + d, w, h],
        up: [u + d, v, w, d], down: [u + d + w, v + d, w, -d],
    };
    if (cube.mirror) [regions.east, regions.west] = [regions.west, regions.east];
    const uv = Object.fromEntries(Object.entries(regions).map(([face, [left, top, span, rows]]) => [
        face, [(cube.mirror ? left : left + span) * 16 / width, top * 16 / height,
            (cube.mirror ? left + span : left) * 16 / width, (top + rows) * 16 / height],
    ]));
    return box(from, to, texture, uv);
}

function javaElements(layer, texture, id) {
    function children(part, name, parents) {
        if (/^(?:right|left)_chest$/.test(name) && /^(?:llama|trader_llama|donkey|mule)(?:_baby)?$/.test(id)) return [];
        let transform;
        if (part.offset) {
            const [rx, ry, rz] = part.angles.map(value => value * 180 / Math.PI);
            const [x, y, z] = part.offset;
            const rotation = { origin: [0, 0, 0], x: -rx, y: ry, z: -rz };
            if (id === 'evoker_fangs' && name.endsWith('_jaw')) {
                // Freeze the bite with both rows of teeth visible above ground.
                rotation.z = name === 'upper_jaw' ? -158 : -202;
            }
            if ((id === 'allay' || id === 'vex') && name.endsWith('_wing')) {
                rotation.x -= 22.5;
                rotation.y += name === 'left_wing' ? 60 : -60;
            }
            if (id === 'ocelot' && name === 'tail2') rotation.x = -47;
            const lidLift = id === 'shulker' && name === 'lid' ? 9 : 0;
            transform = point => {
                const rotated = elementRotation(point, rotation);
                return [rotated[0] + x, rotated[1] - y + lidLift, rotated[2] + z];
            };
        }
        const chain = transform ? [transform, ...parents] : parents;
        const elements = (part.cubes ?? []).flatMap(cube => {
            const element = javaCube(cube, layer.width, layer.height, texture);
            if (id === 'evoker_fangs' && name === 'base') element.from[1] = -3;
            const { faces } = element;
            if (id === 'evoker_fangs' && name.endsWith('_jaw')) {
                const [u, v, right, bottom] = faces.down.uv;
                faces.down.uv = [right, v, u, bottom];
            }
            if (id === 'chicken' && /^(right|left)_leg$/.test(name)) {
                faces.north = faces.south;
            }
            if (id === 'tadpole' && name === 'tail') {
                // Both sides of the flat tail use the painted side of the atlas.
                const [u0, v0, u1, v1] = faces.west.uv;
                faces.east = { ...faces.west, uv: [u1, v0, u0, v1] };
            }
            if ((id === 'tadpole' && name === 'body') || (id === 'silverfish' && name === 'segment0')) {
                const [u0, v0, u1, v1] = faces.up.uv;
                faces.up.uv = [u0, v1, u1, v0];
            }
            if ((id === 'allay' || id === 'vex') && name.endsWith('_wing')) {
                const painted = cube.mirror ? 'east' : 'west';
                const other = cube.mirror ? 'west' : 'east';
                const [u0, v0, u1, v1] = faces[painted].uv;
                faces[other] = { ...faces[painted], uv: [u1, v0, u0, v1] };
            }
            const apply = point => chain.reduce((value, parent) => parent(value), point);
            if (id === 'shulker' && name === 'base') {
                const [x, y, z] = element.from;
                const [right, , back] = element.to;
                const floor = box([x, y + 4, z], [right, y + 4, back], texture, { up: faces.down.uv });
                floor.faces = { up: floor.faces.up };
                return [{ ...element, transform: apply }, { ...floor, transform: apply }];
            }
            return [{ ...element, transform: apply }];
        });
        return [...elements, ...[...part.children].flatMap(([childName, child]) => children(child, childName, chain))];
    }
    const scale = layer.scale ?? 1;
    return children(layer.root, '', scale === 1 ? [] : [point => point.map(coord => coord * scale)]);
}

function openJavaMobs(source) {
    const catalog = { ...models };
    if (fs.existsSync(path.join(source, 'net/minecraft/client/model/monster/zombie/FrostbiteModel.class'))) {
        const body = { factory: 'createBodyLayerWithCustomLeftArmsAndLegs', undeformed: true };
        catalog.frostbite = ['HumanoidModel', 'zombie/frostbite', { ...body, coat: 'zombie/frostbite_outer_layer' }];
        catalog.frostbite_baby = ['monster.zombie.BabyZombieModel', 'zombie/frostbite_baby', { undeformed: true }];
        catalog.drowned = ['HumanoidModel', 'zombie/drowned', { ...body, coat: 'zombie/drowned_outer_layer' }];
    }
    return { source, catalog, ids: [...Object.keys(catalog), ...villagers.keys()].sort(), methods: new Map(), fields: new Map() };
}

function javaMob(assets, id, size) {
    const variant = villagers.get(id);
    if (variant) {
        const [model, texture, settings] = assets.catalog.villager;
        return renderJavaModel(assets, 'villager', size, [model, texture, { ...settings, coat: null, variant }]);
    }
    return renderJavaModel(assets, id, size, assets.catalog[id]);
}

function renderJavaModel(assets, id, size, [name, reference, settings = {}]) {
    const model = modelPackage + name;
    const texture = 'entity/' + reference;
    const source = assets.source;
    const modelFile = path.join(source, ...model.split('.')) + '.class';
    const texturePath = key => path.join(source, 'assets', 'minecraft', 'textures', key + '.png');
    const textureFile = texturePath(texture);
    if (!fs.existsSync(modelFile)) return { skipped: 'no_java_mob_model' };
    if (!fs.existsSync(textureFile)) return { skipped: 'no_java_mob_texture' };
    const args = settings.args ?? (settings.mesh ? [{ grow: 0 }, 0] : settings.undeformed ? [{ grow: 0 }] : []);
    const built = buildLayer(assets, model, settings.factory ?? 'createBodyLayer', args);
    const layer = settings.mesh ? { root: built, width: settings.mesh[0], height: settings.mesh[1] } : built;
    let image = decode(fs.readFileSync(textureFile));
    if (settings.variant) {
        image = villagerTexture(image, settings.variant, key => {
            const file = texturePath('entity/villager/' + key);
            if (fs.existsSync(file)) return decode(fs.readFileSync(file));
        });
        if (!image) return { skipped: 'no_java_mob_texture' };
    }
    if (id === 'tropical_fish') {
        for (let i = 0; i < image.pixels.length; i += 4) {
            image.pixels[i + 1] = Math.round(image.pixels[i + 1] * 0.66);
            image.pixels[i + 2] = Math.round(image.pixels[i + 2] * 0.31);
        }
    }
    const stateRotation = { y: settings.yaw ?? 0 };
    const roll = { origin: [0, 0, 0], axis: 'z', angle: settings.roll };
    const draw = (geometry, key, bitmap, emissive = false) => modelFaces(
        javaElements(geometry, key, id).map(element => {
            if (settings.roll) {
                const transform = element.transform;
                element.transform = point => elementRotation(transform(point), roll);
            }
            return emissive ? { ...element, shade: false } : element;
        }),
        stateRotation, () => bitmap, () => 0xffffff);
    const faces = draw(layer, texture, image);
    if (id === 'evoker_fangs') {
        // The cutout texture exposes the inside of each jaw.
        faces.push(...faces.map(face => ({ ...face, normal: face.normal.map(n => -n) })));
    }
    if (settings.overlay) {
        const overlay = 'entity/' + settings.overlay;
        const file = texturePath(overlay);
        if (fs.existsSync(file)) faces.push(...draw(layer, overlay, decode(fs.readFileSync(file)), true));
    }
    if (settings.coat) {
        const coat = 'entity/' + settings.coat;
        const file = texturePath(coat);
        if (fs.existsSync(file)) {
            let clothing = layer;
            if (settings.coatInflate !== undefined) {
                const root = buildLayer(assets, modelPackage + 'HumanoidModel', 'createMesh', [{ grow: settings.coatInflate }, 0]);
                clothing = { root, width: 64, height: 32 };
            } else if (id === 'drowned' || id === 'drowned_baby' || id === 'frostbite') {
                clothing = buildLayer(assets, model, settings.factory ?? 'createBodyLayer', [{ grow: 0.25 }]);
            }
            faces.push(...draw(clothing, coat, decode(fs.readFileSync(file))));
        }
    }
    for (const [factory, reference] of settings.extraLayers ?? []) {
        const key = 'entity/' + reference;
        const file = texturePath(key);
        if (fs.existsSync(file)) faces.push(...draw(buildLayer(assets, model, factory, args), key, decode(fs.readFileSync(file))));
    }
    if (settings.fur) {
        const wool = 'entity/sheep/sheep_wool';
        const file = texturePath(wool);
        if (fs.existsSync(file)) {
            const fur = buildLayer(assets, modelPackage + 'animal.sheep.SheepFurModel', 'createFurLayer');
            faces.push(...draw(fur, wool, decode(fs.readFileSync(file))));
        }
    }
    if (settings.outer) {
        const shell = buildLayer(assets, model, 'createOuterBodyLayer');
        faces.push(...draw(shell, texture, image));
    }
    if (id === 'snow_golem') {
        const refs = ['block/pumpkin_side', 'block/carved_pumpkin', 'block/pumpkin_top'];
        if (refs.every(ref => fs.existsSync(texturePath(ref)))) {
            const images = new Map(refs.map(ref => [ref, decode(fs.readFileSync(texturePath(ref)))]));
            const pumpkin = box([-4.3, -4.1, -4.3], [4.3, 4.3, 4.3], refs[0]);
            pumpkin.faces.north.texture = refs[1];
            pumpkin.faces.up.texture = pumpkin.faces.down.texture = refs[2];
            faces.push(...modelFaces([pumpkin], stateRotation, ref => images.get(ref), () => 0xffffff));
        }
    }
    if (id === 'mooshroom') {
        const key = 'block/red_mushroom';
        const file = texturePath(key);
        if (fs.existsSync(file)) {
            const mushrooms = [[-3.2, 2, 7], [2.8, 2, 1], [0, 0, -11]].flatMap(([x, y, z]) =>
                [-24, 66].map(angle => plane([x - 5, y, z], [x + 5, y + 9, z], key, ['north', 'south'],
                    [0, 0, 16, 16], { origin: [x, y, z], axis: 'y', angle })));
            const mushroom = decode(fs.readFileSync(file));
            faces.push(...modelFaces(mushrooms, stateRotation, () => mushroom, () => 0xffffff));
        }
    }
    const baby = id.endsWith('_baby');
    const result = render(faces, size, undefined, baby ? 0.65 : 0.82);
    if (!result.visible) return { skipped: 'empty_entity_model' };
    return {
        png: result.png, method: 'java_mob_model',
        state: { entity: 'minecraft:' + id.replace(/_baby$/, ''), baby, model, texture, ...settings.variant },
    };
}

module.exports = { openJavaMobs, javaMob, renderJavaModel };
