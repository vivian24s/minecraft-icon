'use strict';

const { encode } = require('./png');

const center = [8, 8, 8];
const fullUV = [0, 0, 16, 16];
const add = (a, b) => a.map((v, i) => v + b[i]);
const subtract = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const normalize = vector => vector.map(v => v / (Math.hypot(...vector) || 1));
const directions = {
    up: [0, 1, 0], down: [0, -1, 0], north: [0, 0, -1],
    south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0],
};
const horizontal = {
    up: [1, 0, 0], down: [1, 0, 0], north: [-1, 0, 0],
    south: [1, 0, 0], west: [0, 0, 1], east: [0, 0, -1],
};
const vertical = Object.fromEntries(
    Object.keys(directions).map(name => [name, cross(horizontal[name], directions[name])]),
);

function rotate([x, y, z], axis, degrees) {
    if (!degrees) return [x, y, z];
    const angle = degrees * Math.PI / 180;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    if (axis === 'x') return [x, c * y - s * z, s * y + c * z];
    if (axis === 'y') return [c * x + s * z, y, c * z - s * x];
    return [c * x - s * y, s * x + c * y, z];
}

function elementRotation(point, rotation) {
    if (!rotation) return point;
    const { axis, angle, origin = center } = rotation;
    let relative = subtract(point, origin);
    if (axis) {
        relative = rotate(relative, axis, angle);
        if (rotation.rescale) {
            const fixed = 'xyz'.indexOf(axis);
            const factor = Math.max(Math.abs(Math.cos(angle * Math.PI / 180)),
                Math.abs(Math.sin(angle * Math.PI / 180)));
            relative = relative.map((v, i) => i === fixed ? v : v / factor);
        }
    } else {
        relative = rotate(rotate(rotate(relative, 'x', rotation.x), 'y', rotation.y), 'z', rotation.z);
    }
    return add(relative, origin);
}

function faceGeometry(name, [x0, y0, z0], [x1, y1, z1]) {
    switch (name) {
        case 'up': return [[[x0, y1, z0], [x1, y1, z0], [x0, y1, z1]], [x0, z0, x1, z1]];
        case 'down': return [[[x0, y0, z1], [x1, y0, z1], [x0, y0, z0]], [x0, 16 - z1, x1, 16 - z0]];
        case 'north': return [[[x1, y1, z0], [x0, y1, z0], [x1, y0, z0]], [16 - x1, 16 - y1, 16 - x0, 16 - y0]];
        case 'south': return [[[x0, y1, z1], [x1, y1, z1], [x0, y0, z1]], [x0, 16 - y1, x1, 16 - y0]];
        case 'west': return [[[x0, y1, z0], [x0, y1, z1], [x0, y0, z0]], [z0, 16 - y1, z1, 16 - y0]];
        case 'east': return [[[x1, y1, z1], [x1, y1, z0], [x1, y0, z1]], [16 - z1, 16 - y1, 16 - z0, 16 - y0]];
        default: throw new Error('Unknown face direction ' + name);
    }
}

function faceUV(name, uv, degrees, stateRotation, locked) {
    const [u0, v0, u1, v1] = uv;
    // Minecraft rotates UVs in top-left, bottom-left, bottom-right, top-right order.
    const corners = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
    const turn = (((degrees ?? 0) / 90) % 4 + 4) % 4;
    const points = [corners[turn], corners[(turn + 3) % 4], corners[(turn + 1) % 4]];
    if (!locked) return points;

    const normal = stateRotation(directions[name]);
    const target = Object.keys(directions).find(key => dot(normal, directions[key]) > 0.99);
    const uAxis = stateRotation(horizontal[name]);
    const vAxis = stateRotation(vertical[name]);
    return points.map(([u, v]) => {
        const offset = uAxis.map((value, i) => value * (u - 8) + vAxis[i] * (v - 8));
        return [8 + dot(offset, horizontal[target]), 8 + dot(offset, vertical[target])];
    });
}

function modelFaces(elements, state, getImage, getTint) {
    const faces = [];
    const rotation = vector => rotate(rotate(vector, 'x', -state.x), 'y', -state.y);
    for (const element of elements) {
        for (const [name, face] of Object.entries(element.faces)) {
            const [vertices, defaultUV] = faceGeometry(name, element.from, element.to);
            const points = vertices.map(point => {
                const rotated = elementRotation(point, element.rotation);
                const local = element.transform ? element.transform(rotated) : rotated;
                return add(center, rotation(subtract(local, center)));
            });
            const normal = normalize(cross(subtract(points[2], points[0]), subtract(points[1], points[0])));
            const override = directions[element.shade_direction_override];
            const shade = element.shade === false || element.light_emission >= 12
                ? 1 : lighting(override ? rotation(override) : normal);
            faces.push({
                points, normal, shade, image: getImage(face.texture),
                tint: face.tintindex >= 0 ? getTint(face.tintindex) : 0xffffff,
                uv: faceUV(name, face.uv || defaultUV, face.rotation, rotation, state.uvlock),
            });
        }
    }
    return faces;
}

function lighting([x, y, z]) {
    const total = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    return (Math.abs(x) * 0.72 + Math.abs(y) * (y >= 0 ? 1 : 0.56) + Math.abs(z) * 0.86) / total;
}

// Use the standard block inventory pitch and yaw as the shared placed-block view.
const placedRotation = { pitch: 30, yaw: 225 };
const fromPlacedView = vector => rotate(rotate(vector, 'x', -placedRotation.pitch), 'y', -placedRotation.yaw);
const placedView = {
    camera: fromPlacedView([0, 0, 1]),
    right: fromPlacedView([1, 0, 0]),
    up: fromPlacedView([0, 1, 0]),
    fit: true,
};
const inventoryView = { camera: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], fit: false };

function render(faces, size, view = placedView, extent = 0.82) {
    const projected = faces
        .filter(face => dot(face.normal, view.camera) > 1e-7)
        .map(face => {
            const points = face.points.map(point => [dot(point, view.right), -dot(point, view.up), dot(point, view.camera)]);
            points.push(add(points[1], subtract(points[2], points[0])));
            return { ...face, points };
        });
    const pixels = Buffer.alloc(size * size * 4);
    if (!projected.length) return { png: encode(size, size, pixels), visible: false };

    let scale = size / 16;
    let centerX = 0;
    let centerY = 0;
    if (view.fit) {
        const all = projected.flatMap(face => face.points);
        const minX = Math.min(...all.map(p => p[0]));
        const maxX = Math.max(...all.map(p => p[0]));
        const minY = Math.min(...all.map(p => p[1]));
        const maxY = Math.max(...all.map(p => p[1]));
        centerX = (minX + maxX) / 2;
        centerY = (minY + maxY) / 2;
        scale = size * extent / Math.max(maxX - minX, maxY - minY, 12);
    }
    const opaqueDepth = new Float64Array(size * size).fill(-Infinity);
    const transparent = new Map();

    for (const [index, face] of projected.entries()) {
        const points = face.points.map(([x, y, z]) => [
            (x - centerX) * scale + size / 2,
            (y - centerY) * scale + size / 2,
            z,
        ]);
        const [origin, rightPoint, downPoint] = points;
        const h = subtract(rightPoint, origin);
        const v = subtract(downPoint, origin);
        const determinant = h[0] * v[1] - h[1] * v[0];
        if (Math.abs(determinant) < 1e-9) continue;
        const left = Math.max(0, Math.floor(Math.min(...points.map(p => p[0]))));
        const rightEdge = Math.min(size, Math.ceil(Math.max(...points.map(p => p[0]))));
        const top = Math.max(0, Math.floor(Math.min(...points.map(p => p[1]))));
        const bottom = Math.min(size, Math.ceil(Math.max(...points.map(p => p[1]))));
        const [start, uvRight, uvDown] = face.uv;
        const tint = [face.tint >> 16, (face.tint >> 8) & 255, face.tint & 255]
            .map(value => value * face.shade / 255);
        const { image } = face;
        for (let y = top; y < bottom; y++) {
            for (let x = left; x < rightEdge; x++) {
                const dx = x + 0.5 - origin[0];
                const dy = y + 0.5 - origin[1];
                const s = (dx * v[1] - dy * v[0]) / determinant;
                const t = (dy * h[0] - dx * h[1]) / determinant;
                if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
                const p = y * size + x;
                const depth = origin[2] + s * h[2] + t * v[2] + index * 1e-7;
                if (depth < opaqueDepth[p]) continue;
                const uv = start.map((value, i) => value + s * (uvRight[i] - value) + t * (uvDown[i] - value));
                const u = Math.max(0, Math.min(image.width - 1, Math.floor(uv[0] * image.width / 16)));
                const w = Math.max(0, Math.min(image.height - 1, Math.floor(uv[1] * image.height / 16)));
                const offset = (w * image.width + u) * 4;
                const alpha = image.pixels[offset + 3];
                if (!alpha) continue;
                const rgb = tint.map((value, i) => Math.round(value * image.pixels[offset + i]));
                if (alpha === 255) {
                    opaqueDepth[p] = depth;
                    pixels.set([...rgb, alpha], p * 4);
                } else {
                    let layers = transparent.get(p);
                    if (!layers) transparent.set(p, layers = []);
                    layers.push({ depth, rgb, alpha: alpha / 255 });
                }
            }
        }
    }

    for (const [p, layers] of transparent) {
        for (const layer of layers.sort((a, b) => a.depth - b.depth)) {
            if (layer.depth < opaqueDepth[p]) continue;
            const offset = p * 4;
            const behind = pixels[offset + 3] / 255 * (1 - layer.alpha);
            const alpha = behind + layer.alpha;
            for (let i = 0; i < 3; i++) {
                pixels[offset + i] = Math.round((layer.rgb[i] * layer.alpha + pixels[offset + i] * behind) / alpha);
            }
            pixels[offset + 3] = Math.round(alpha * 255);
        }
    }
    const visible = pixels.some((value, index) => index % 4 === 3 && value !== 0);
    return { png: encode(size, size, pixels), visible };
}

function box(from, to, texture, uv = {}, tinted = false) {
    const faces = Object.fromEntries(Object.keys(directions).map(name => [
        name, { texture, uv: uv[name] || fullUV, tintindex: tinted ? 0 : undefined },
    ]));
    return { from, to, faces };
}

function inventoryFaces(faces, gui = {}, transforms = [], frontLight = false) {
    const { rotation = [0, 0, 0], scale = [1, 1, 1], translation = [0, 0, 0] } = gui;
    const [x, y, z] = rotation;
    return faces.map(face => {
        const points = face.points.map(point => {
            const local = transforms.reduceRight((value, transform) => transform(value), point);
            const scaled = subtract(local, center).map((value, i) => value * scale[i]);
            return add(translation, rotate(rotate(rotate(scaled, 'z', z), 'y', y), 'x', x));
        });
        const normal = normalize(cross(subtract(points[2], points[0]), subtract(points[1], points[0])));
        return { ...face, points, normal, shade: frontLight ? 1 : face.shade };
    });
}

module.exports = { box, modelFaces, render, inventoryFaces, inventoryView, elementRotation };
