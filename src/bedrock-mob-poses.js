'use strict';

const equine = new Set(['horse', 'donkey', 'mule', 'skeleton_horse', 'zombie_horse']);
const spiderLegs = [
    [45, -45], [-45, 45], [22.5, -33.3], [-22.5, 33.3],
    [-22.5, -33.3], [22.5, 33.3], [-45, -45], [45, 45],
];
// Extended spikes sit along the rim and four corners, leaving the eye in the center.
const guardianSpikes = [
    [[0, 13, 7], [-45, 0, 0]], [[0, 13, -7], [45, 0, 0]],
    [[6, 13, 0], [0, 0, -45]], [[-6, 13, 0], [0, 0, 45]],
    [[-6, 8, -7], [90, -45, 0]], [[6, 8, -7], [90, 45, 0]],
    [[6, 8, 7], [-90, -45, 0]], [[-6, 8, 7], [-90, 45, 0]],
    [[0, 3, 7], [-135, 0, 0]], [[0, 3, -7], [135, 0, 0]],
    [[6, 3, 0], [0, 0, -135]], [[-6, 3, 0], [0, 0, 135]],
];

function dragonPose(name) {
    if (name === 'neck') return {
        offsets: [-34, -25, -16, -7, 53, 62, 71, 80, 89, 98, 107].map(z => [0, 0, z]),
    };
    if (name === 'head' || name === 'jaw') return { offset: [0, 0, -41] };
    if (name === 'wing1') return { reverseX: 24 };
    if (name === 'wingtip1') return { reverseX: 0 };
    const leg = /^(rear|front)(legtip|foot)(1?)$/.exec(name);
    if (leg) {
        const [, end, part, opposite] = leg;
        const rear = end === 'rear';
        return { offset: [(rear ? 16 : 12) * (opposite ? 1 : -1), part === 'foot' ? -31 : -12, rear ? 42 : 2] };
    }
    return {};
}

function mobPose(id, baby, bone) {
    const name = bone.name.toLowerCase();
    if (id === 'thrown_trident') return { rotation: [0, 0, 42] };
    if (id === 'evocation_fang') {
        if (name === 'base') return { height: 3 };
        const side = name === 'upper_jaw' ? -1 : 1;
        return { rotation: [0, 0, -22 * side], pivot: [0, 0, 0], offset: [1.5 * side, 3, 0] };
    }
    if (equine.has(id)) {
        if (/^(bag|saddle|reins|bridle|bit|headsaddle)/.test(name)) return { hidden: true };
        if (/^muleear/.test(name) && !['donkey', 'mule'].includes(id)) return { hidden: true };
    }
    if (['camel', 'camel_husk', 'pig', 'strider'].includes(id) && name.includes('saddle')) return { hidden: true };
    if (id === 'blaze' && name.startsWith('upperbodyparts')) {
        const index = Number(name.slice('upperbodyparts'.length));
        const ring = Math.floor(index / 4);
        const radius = [9, 7, 5][ring];
        const phase = (index * 90 + [0, 45, 27][ring]) * Math.PI / 180;
        return { offset: [Math.cos(phase) * radius, [2, -2, -11][ring], Math.sin(phase) * radius] };
    }
    if (id === 'ender_dragon') return dragonPose(name);
    if (id === 'enderman') {
        if (name === 'head') return { offset: [0, 14, 0] };
        if (name === 'rightarm') return { offset: [-2, 0, 0] };
    }
    if (id === 'llama' || id === 'trader_llama') {
        if (name.startsWith('chest')) return { hidden: true };
        if (!baby && name === 'body') return { rotation: [90, 0, 0] };
    }
    if (id === 'tadpole' && name === 'tail') return { rotation: [0, -22.5, 0] };
    if (id === 'shulker' && name === 'lid') return { offset: [0, 9, 0] };
    if (id === 'allay' && name.endsWith('_wing')) {
        return { rotation: [22.5, name === 'left_wing' ? -60 : 60, 0] };
    }
    if (id === 'vex') {
        if (name.endsWith('wing')) return { rotation: [27, name === 'leftwing' ? -18 : 18, name === 'leftwing' ? -25 : 25] };
        if (name.endsWith('arm')) return { rotation: [0, 0, name === 'leftarm' ? 22 : -22] };
    }
    if (['spider', 'cave_spider'].includes(id) && /^leg[0-7]$/.test(name)) {
        const [y, z] = spiderLegs[Number(name.slice(3))];
        return { rotation: [0, y, -z * 0.8] };
    }
    if (['cat', 'ocelot'].includes(id) && !baby) {
        if (name === 'body' && !bone.bind_pose_rotation) return { rotation: [90, 0, 0] };
        if (name.startsWith('tail') && !bone.bind_pose_rotation) {
            return { rotation: [75, 0, 0], offset: name === 'tail2' ? [0, -2, -0.5] : undefined };
        }
    }
    if (id === 'polar_bear' && !baby && name === 'body') {
        return { rotation: [90, 0, 0], offset: [0, 0, -3] };
    }
    if (id === 'turtle' && name === 'eggbelly') return { hidden: true };
    if (id === 'snow_golem' && name === 'arm2') return { rotation: [0, 180, 0] };
    if (['guardian', 'elder_guardian'].includes(id)) {
        if (name === 'eye') return { offset: [0, 0, -8.25] };
        if (name === 'tailpart1') return { offset: [-1.5, 0, 14] };
        if (name === 'tailpart2') return { offset: [-1, 0, 20] };
        const spike = name.startsWith('spikepart') && guardianSpikes[Number(name.slice(9))];
        if (spike) {
            const [[x, y, z], rotation] = spike;
            return { pivot: [0, 19.5, 0], rotation, offset: [x, y - 19.5, z] };
        }
    }
    return {};
}

module.exports = { mobPose };
