// Универсальный фильтр файлов для загрузки медиа

// Поддерживаемые форматы изображений
const imageExtensions = /\.(jpeg|jpg|png|gif|webp|heic|heif|bmp|tiff|tif|svg|ico|avif|jfif)$/i;
const imageMimes = [
  'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
  'image/heic', 'image/heif', 'image/bmp', 'image/tiff', 'image/svg+xml',
  'image/x-icon', 'image/vnd.microsoft.icon', 'image/avif', 'image/jfif'
];

// Поддерживаемые форматы видео
const videoExtensions = /\.(mp4|mov|webm|avi|mkv|m4v|3gp|wmv|flv|mpeg|mpg|ogv|ts|mts|m2ts|vob|asf|rm|rmvb|divx|f4v)$/i;
const videoMimes = [
  'video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo',
  'video/x-matroska', 'video/x-m4v', 'video/3gpp', 'video/x-ms-wmv',
  'video/x-flv', 'video/mpeg', 'video/ogg', 'video/mp2t',
  'video/x-ms-asf', 'video/vnd.rn-realvideo', 'video/divx', 'video/x-f4v'
];

// Фильтр только для изображений (для обложек)
const imageOnlyFilter = (req, file, cb) => {
  const extValid = imageExtensions.test(file.originalname);
  const mimeValid = imageMimes.includes(file.mimetype) || file.mimetype.startsWith('image/');
  
  if (extValid || mimeValid) {
    cb(null, true);
  } else {
    console.error('Rejected image:', file.originalname, 'mime:', file.mimetype);
    cb(new Error('Неподдерживаемый формат изображения. Поддерживаются: JPG, PNG, GIF, WEBP, HEIC, BMP, TIFF, SVG, AVIF'));
  }
};

// Фильтр для изображений и видео (для медиа-галереи)
const mediaFilter = (req, file, cb) => {
  const isImage = imageExtensions.test(file.originalname) || 
                  imageMimes.includes(file.mimetype) || 
                  file.mimetype.startsWith('image/');
  
  const isVideo = videoExtensions.test(file.originalname) || 
                  videoMimes.includes(file.mimetype) || 
                  file.mimetype.startsWith('video/');
  
  // Разрешаем application/octet-stream для файлов с неопределённым типом
  const isUnknown = file.mimetype === 'application/octet-stream';
  
  if (isImage || isVideo || isUnknown) {
    cb(null, true);
  } else {
    console.error('Rejected media:', file.originalname, 'mime:', file.mimetype);
    cb(new Error('Неподдерживаемый формат. Поддерживаются изображения (JPG, PNG, GIF, WEBP, HEIC) и видео (MP4, MOV, WEBM, AVI, MKV)'));
  }
};

// Определение типа файла
const getFileType = (file) => {
  const isVideo = videoExtensions.test(file.originalname) || 
                  videoMimes.includes(file.mimetype) || 
                  file.mimetype.startsWith('video/');
  return isVideo ? 'video' : 'image';
};

module.exports = {
  imageOnlyFilter,
  mediaFilter,
  getFileType,
  imageExtensions,
  imageMimes,
  videoExtensions,
  videoMimes
};
