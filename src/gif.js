'use strict';

function colorsFor(frames) {
    const counts = new Map();
    for (const { pixels } of frames) {
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 96) continue;
            const color = pixels.readUIntBE(i, 3);
            counts.set(color, (counts.get(color) ?? 0) + 1);
        }
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 255).map(([color]) => color);
}

function paletteIndex(colors) {
    const known = new Map(colors.map((color, index) => [color, index + 1]));
    return color => {
        if (known.has(color)) return known.get(color);
        let best = 1;
        let distance = Infinity;
        for (const [index, candidate] of colors.entries()) {
            const r = (color >>> 16) - (candidate >>> 16);
            const g = ((color >>> 8) & 255) - ((candidate >>> 8) & 255);
            const b = (color & 255) - (candidate & 255);
            const error = r * r + g * g + b * b;
            if (error < distance) {
                best = index + 1;
                distance = error;
            }
        }
        known.set(color, best);
        return best;
    };
}

function compress(indices) {
    const clear = 256;
    const end = 257;
    const dictionary = new Map();
    const bytes = [];
    let next = end + 1;
    let bits = 0;
    let word = 0;
    // Reset before the dictionary grows beyond 9-bit codes.
    function write(code) {
        word |= code << bits;
        bits += 9;
        while (bits >= 8) {
            bytes.push(word & 255);
            word >>>= 8;
            bits -= 8;
        }
    }
    write(clear);
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
        const suffix = indices[i];
        const key = (prefix << 8) | suffix;
        const code = dictionary.get(key);
        if (code !== undefined) {
            prefix = code;
            continue;
        }
        write(prefix);
        if (next === 511) {
            write(clear);
            dictionary.clear();
            next = end + 1;
        } else {
            dictionary.set(key, next++);
        }
        prefix = suffix;
    }
    write(prefix);
    write(end);
    if (bits) bytes.push(word);
    const data = Buffer.from(bytes);
    const blocks = [Buffer.from([8])];
    for (let i = 0; i < data.length; i += 255) {
        const block = data.subarray(i, i + 255);
        blocks.push(Buffer.from([block.length]), block);
    }
    blocks.push(Buffer.from([0]));
    return blocks;
}

function encodeGif(size, frames) {
    const colors = colorsFor(frames);
    const indexOf = paletteIndex(colors);
    const header = Buffer.alloc(13);
    header.write('GIF89a');
    header.writeUInt16LE(size, 6);
    header.writeUInt16LE(size, 8);
    header[10] = 0xf7;
    const palette = Buffer.alloc(256 * 3);
    for (const [index, color] of colors.entries()) palette.writeUIntBE(color, (index + 1) * 3, 3);
    const loop = Buffer.from([0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0]);
    const image = Buffer.alloc(10);
    image[0] = 0x2c;
    image.writeUInt16LE(size, 5);
    image.writeUInt16LE(size, 7);
    const output = [header, palette, loop];
    for (const { pixels, delay } of frames) {
        const control = Buffer.from([0x21, 0xf9, 4, 9, 0, 0, 0, 0]);
        control.writeUInt16LE(delay, 4);
        const indices = Buffer.alloc(size * size);
        for (let i = 0; i < indices.length; i++) {
            const offset = i * 4;
            if (pixels[offset + 3] >= 96) indices[i] = indexOf(pixels.readUIntBE(offset, 3));
        }
        output.push(control, image, ...compress(indices));
    }
    output.push(Buffer.from([0x3b]));
    return Buffer.concat(output);
}

module.exports = { encodeGif };
