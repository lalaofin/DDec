/**
 * Removes metadata segments from a JPEG without re-encoding:
 * APP1..APP15 (EXIF, XMP, GPS, maker notes, ICC, Photoshop/IPTC) and COM
 * comments. APP0 (JFIF) is kept because it carries no identifying data.
 * Clients already re-encode the image; this is a second, server-side layer.
 *
 * Limitation: this cannot remove information visible in the image itself
 * (faces, signs, landmarks). Moderators must keep photos private.
 */
export class InvalidImageError extends Error {}

export function stripJpegMetadata(input: Buffer): Buffer {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) throw new InvalidImageError("Not a JPEG image.");
  const out: Buffer[] = [input.subarray(0, 2)];
  let i = 2;
  while (i < input.length) {
    if (input[i] !== 0xff) throw new InvalidImageError("Malformed JPEG.");
    const marker = input[i + 1];
    if (marker === undefined) throw new InvalidImageError("Malformed JPEG.");
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    // Start of scan: copy the rest (compressed data + EOI) verbatim.
    if (marker === 0xda) {
      out.push(input.subarray(i));
      return Buffer.concat(out);
    }
    // Standalone markers without length
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(input.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(input.subarray(i, i + 2));
      return Buffer.concat(out);
    }
    if (i + 4 > input.length) throw new InvalidImageError("Malformed JPEG.");
    const len = input.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > input.length) throw new InvalidImageError("Malformed JPEG.");
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(input.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  throw new InvalidImageError("Malformed JPEG.");
}
