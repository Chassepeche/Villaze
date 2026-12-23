import { deflateSync } from 'node:zlib';
// Fixtures géométriques en mémoire uniquement, jamais écrites dans public/assets.
export function solidPng(width: number, height: number, color: readonly number[]): Buffer {
  function chunk(name: string, data: Buffer) {
    const type = Buffer.from(name), payload=Buffer.concat([type,data]); let crc=0xffffffff;
    for (const byte of payload) { crc^=byte; for(let bit=0;bit<8;bit++) crc=crc&1 ? (crc>>>1)^0xedb88320 : crc>>>1; }
    const length=Buffer.alloc(4), checksum=Buffer.alloc(4); length.writeUInt32BE(data.length); checksum.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([length,payload,checksum]);
  }
  const header=Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height,4); header[8]=8; header[9]=6;
  const pixels=Buffer.alloc((width*4+1)*height);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) color.forEach((value,i)=>{pixels[y*(width*4+1)+1+x*4+i]=value;});
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
