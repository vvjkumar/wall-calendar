/** Reads a photo, crops it square and shrinks it to a small JPEG, so an avatar is about 15 KB. */
export function photoToAvatar(file: File, size = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d'); if (!g) return reject(new Error('canvas unavailable'));
      g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('could not read that photo')); };
    img.src = url;
  });
}
