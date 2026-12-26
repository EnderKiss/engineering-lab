// ZIP "store" entries: JPEG and WebP are already compressed.
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++)
    i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
  return i;
});
function checksum(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size) {
  const bytes = new Uint8Array(size),
    view = new DataView(bytes.buffer);
  return {
    bytes,
    short: (i, v) => view.setUint16(i, v, true),
    long: (i, v) => view.setUint32(i, v, true),
  };
}
export async function archive(files) {
  const parts = [],
    directory = [];
  let offset = 0,
    length = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name),
      size = file.blob.size;
    const crc = checksum(new Uint8Array(await file.blob.arrayBuffer()));
    const local = header(30),
      central = header(46);
    local.long(0, 0x04034b50);
    local.short(4, 20);
    local.short(6, 0x800);
    local.short(12, 33);
    local.long(14, crc);
    local.long(18, size);
    local.long(22, size);
    local.short(26, name.length);
    central.long(0, 0x02014b50);
    central.short(4, 20);
    central.bytes.set(local.bytes.subarray(4), 6);
    central.long(42, offset);
    parts.push(local.bytes, name, file.blob);
    directory.push(central.bytes, name);
    offset += 30 + name.length + size;
    length += 46 + name.length;
  }
  const end = header(22);
  end.long(0, 0x06054b50);
  end.short(8, files.length);
  end.short(10, files.length);
  end.long(12, length);
  end.long(16, offset);
  return new Blob([...parts, ...directory, end.bytes], {
    type: "application/zip",
  });
}
