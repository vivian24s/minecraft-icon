'use strict';

const { inflateSync, deflateSync } = require('node:zlib');

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const channelsByType = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(left, up, corner) {
    const estimate = left + up - corner;
    const dl = Math.abs(estimate - left);
    const du = Math.abs(estimate - up);
    const dc = Math.abs(estimate - corner);
    if (dl <= du && dl <= dc) return left;
    return du <= dc ? up : corner;
}

function decode(png) {
    if (!png.subarray(0, 8).equals(signature)) throw new Error('Invalid PNG signature');
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const depth = png[24];
    const type = png[25];
    const channels = channelsByType[type];
    const interlace = png[28];
    if (!width || !height || !channels || ![1, 2, 4, 8, 16].includes(depth) || ![0, 1].includes(interlace)) {
        throw new Error('Unsupported PNG format');
    }

    const compressed = [];
    let palette;
    let transparency;
    for (let offset = 8; offset + 12 <= png.length;) {
        const length = png.readUInt32BE(offset);
        const name = png.toString('ascii', offset + 4, offset + 8);
        const data = png.subarray(offset + 8, offset + 8 + length);
        if (name === 'IDAT') compressed.push(data);
        if (name === 'PLTE') palette = data;
        if (name === 'tRNS') transparency = data;
        offset += length + 12;
    }

    // Adam7 stores seven independently filtered grids in the IDAT stream.
    const grids = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
        [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
    const passes = grids.map(([x, y, dx, dy]) => {
        const columns = Math.ceil((width - x) / dx);
        const rows = Math.ceil((height - y) / dy);
        return { x, y, dx, dy, columns, rows, rowBytes: Math.ceil(columns * depth * channels / 8) };
    }).filter(pass => pass.columns > 0 && pass.rows > 0);
    const uncompressedSize = passes.reduce((total, pass) => total + (pass.rowBytes + 1) * pass.rows, 0);
    const step = Math.ceil(depth * channels / 8);
    const raw = inflateSync(Buffer.concat(compressed), { maxOutputLength: uncompressedSize });
    if (raw.length !== uncompressedSize) throw new Error('Invalid PNG scanline length');
    const pixels = Buffer.alloc(width * height * 4);
    const maximum = (1 << depth) - 1;
    const toByte = value => Math.round(value * 255 / maximum);
    let offset = 0;
    for (const pass of passes) decodePass(pass);
    return { width, height, pixels };

    function decodePass(pass) {
        const { columns, rows, rowBytes } = pass;
        let previous = Buffer.alloc(rowBytes);
        for (let y = 0; y < rows; y++) {
            previous = decodeRow(previous, pass, y);
        }
    }

    function decodeRow(previous, { rowBytes, columns, x: startX, y: startY, dx, dy }, y) {
        const filter = raw[offset];
        const row = raw.subarray(offset + 1, offset + 1 + rowBytes);
        offset += rowBytes + 1;
        for (let x = 0; x < rowBytes; x++) {
            const left = x >= step ? row[x - step] : 0;
            const up = previous[x];
            const corner = x >= step ? previous[x - step] : 0;
            switch (filter) {
                case 0: break;
                case 1: row[x] += left; break;
                case 2: row[x] += up; break;
                case 3: row[x] += (left + up) >> 1; break;
                case 4: row[x] += paeth(left, up, corner); break;
                default: throw new Error('Invalid PNG filter');
            }
        }
        const sample = index => {
            if (depth === 8) return row[index];
            if (depth === 16) return row.readUInt16BE(index * 2);
            const bit = index * depth;
            return (row[bit >> 3] >> (8 - depth - (bit % 8))) & maximum;
        };
        for (let x = 0; x < columns; x++) {
            const index = x * channels;
            const start = ((startY + y * dy) * width + startX + x * dx) * 4;
            const first = sample(index);
            let alpha = 255;
            if (type === 3) {
                pixels[start] = palette[first * 3];
                pixels[start + 1] = palette[first * 3 + 1];
                pixels[start + 2] = palette[first * 3 + 2];
                alpha = transparency?.[first] ?? 255;
            } else if (type === 0 || type === 4) {
                pixels.fill(toByte(first), start, start + 3);
                if (type === 4) alpha = toByte(sample(index + 1));
                if (type === 0 && first === transparency?.readUInt16BE(0)) alpha = 0;
            } else {
                const green = sample(index + 1);
                const blue = sample(index + 2);
                pixels[start] = toByte(first);
                pixels[start + 1] = toByte(green);
                pixels[start + 2] = toByte(blue);
                if (type === 6) alpha = toByte(sample(index + 3));
                if (type === 2 && transparency && first === transparency.readUInt16BE(0)
                    && green === transparency.readUInt16BE(2) && blue === transparency.readUInt16BE(4)) alpha = 0;
            }
            pixels[start + 3] = alpha;
        }
        return row;
    }
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value;
});

function chunk(name, data) {
    const buffer = Buffer.alloc(data.length + 12);
    buffer.writeUInt32BE(data.length);
    buffer.write(name, 4);
    data.copy(buffer, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < buffer.length - 4; i++) {
        crc = (crc >>> 8) ^ crcTable[(crc ^ buffer[i]) & 255];
    }
    buffer.writeUInt32BE((crc ^ 0xffffffff) >>> 0, buffer.length - 4);
    return buffer;
}

function encode(width, height, pixels) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width);
    header.writeUInt32BE(height, 4);
    header[8] = 8;
    header[9] = 6;
    const stride = width * 4 + 1;
    const scanlines = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y++) {
        pixels.copy(scanlines, y * stride + 1, y * width * 4, (y + 1) * width * 4);
    }
    return Buffer.concat([
        signature, chunk('IHDR', header), chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0)),
    ]);
}

module.exports = { decode, encode };
