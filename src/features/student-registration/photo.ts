/** Local preview limit only, consistent with the existing logo UI's 2 MiB.
 * No profile-photo persistence contract or upload permission is implied. */
export const photoPreviewMaxBytes = 2 * 1024 * 1024;
export async function validatePreviewPhoto(file: File): Promise<string | undefined> {
  if (file.size === 0 || file.size > photoPreviewMaxBytes) return "Selecione uma imagem de até 2 MB.";
  const png = file.type === "image/png" && /\.png$/i.test(file.name);
  const jpeg = file.type === "image/jpeg" && /\.jpe?g$/i.test(file.name);
  if (!png && !jpeg) return "Use PNG ou JPEG. SVG não é aceito nesta prévia.";
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const valid = png ? [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)
    : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return valid ? undefined : "O conteúdo do arquivo não corresponde a uma imagem PNG ou JPEG.";
}
