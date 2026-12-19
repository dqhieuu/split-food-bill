/// <reference path="./qrcode-core.d.ts" />
import { create } from 'qrcode/lib/core/qrcode';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
	let c = n;
	for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	crcTable[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array {
	const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
	const output = new Uint8Array(data.length + 12);
	const view = new DataView(output.buffer);
	view.setUint32(0, data.length);
	for (let index = 0; index < 4; index++) output[4 + index] = type.charCodeAt(index);
	output.set(data, 8);
	const checksum = new Uint8Array(data.length + 4);
	checksum.set(output.subarray(4, 8), 0);
	checksum.set(data, 4);
	view.setUint32(data.length + 8, crc32(checksum));
	return output;
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new CompressionStream('deflate'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Encodes a VietQR payload as a grayscale PNG without browser/canvas dependencies. */
export async function qrPngBytes(text: string, scale = 6, margin = 4): Promise<Uint8Array> {
	const qr = create(text, { errorCorrectionLevel: 'M' });
	const size = qr.modules.size;
	const width = (size + margin * 2) * scale;
	const raw = new Uint8Array((width + 1) * width);
	for (let row = 0; row < width; row++) {
		const moduleRow = Math.floor(row / scale) - margin;
		let offset = row * (width + 1);
		raw[offset++] = 0;
		for (let column = 0; column < width; column++) {
			const moduleColumn = Math.floor(column / scale) - margin;
			const dark =
				moduleRow >= 0 &&
				moduleRow < size &&
				moduleColumn >= 0 &&
				moduleColumn < size &&
				qr.modules.data[moduleRow * size + moduleColumn];
			raw[offset++] = dark ? 0 : 255;
		}
	}
	const header = new Uint8Array(13);
	const view = new DataView(header.buffer);
	view.setUint32(0, width);
	view.setUint32(4, width);
	header[8] = 8;
	header[9] = 0;
	header[10] = 0;
	header[11] = 0;
	header[12] = 0;
	const compressed = await deflate(raw);
	return concat([
		new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', header),
		chunk('IDAT', compressed),
		chunk('IEND', new Uint8Array())
	]);
}
