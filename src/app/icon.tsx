import { drawIcon } from "@/components/icone";

const SIZES = [48, 192, 512];

export const contentType = "image/png";

export function generateImageMetadata() {
  return SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType,
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  return drawIcon(Number(await id));
}
