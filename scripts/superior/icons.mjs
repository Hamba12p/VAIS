import sharp from 'sharp';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#065f46"/><path d="M350 156H206c-60 0-60 100 0 100h100c60 0 60 100 0 100H162" fill="none" stroke="#ecfdf5" stroke-width="40" stroke-linecap="round"/></svg>';
for(const size of [192,512])await sharp(Buffer.from(svg)).resize(size,size).png().toFile(`public/superior-icon-${size}.png`);
