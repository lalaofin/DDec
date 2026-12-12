import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/**
 * Re-encodes a picked image as a downscaled JPEG. Re-encoding through the
 * manipulator does not carry EXIF/GPS metadata over; the API also strips
 * metadata segments server-side.
 */
export async function sanitizePhoto(uri: string): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri).resize({ width: 1280 });
  const image = await ctx.renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return result.uri;
}
