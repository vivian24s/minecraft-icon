'use strict';

function decodeTga(data) {
    const type = data[2];
    const width = data.readUInt16LE(12);
    const height = data.readUInt16LE(14);
    const bytes = data[16] / 8;
    const flags = data[17];
    if (!width || !height || data[1] || ![2, 10].includes(type) || ![3, 4].includes(bytes)) {
        throw new Error('Unsupported TGA format');
    }
    let offset = 18 + data[0];
    const pixels = Buffer.alloc(width * height * 4);
    const readPixel = () => {
        if (offset + bytes > data.length) throw new Error('Truncated TGA pixel data');
        const pixel = [data[offset + 2], data[offset + 1], data[offset], bytes === 4 && (flags & 15) ? data[offset + 3] : 255];
        offset += bytes;
        return pixel;
    };
    let rendered = 0;
    while (rendered < width * height) {
        const packet = type === 10 ? data[offset++] : 0;
        const count = (packet & 127) + 1;
        if (rendered + count > width * height) throw new Error('Invalid TGA packet length');
        const repeated = (packet & 128) ? readPixel() : null;
        for (let i = 0; i < count; i++, rendered++) {
            const column = rendered % width;
            const row = Math.floor(rendered / width);
            const x = flags & 16 ? width - 1 - column : column;
            const y = flags & 32 ? row : height - 1 - row;
            pixels.set(repeated ?? readPixel(), (y * width + x) * 4);
        }
    }
    return { width, height, pixels };
}

module.exports = { decodeTga };
