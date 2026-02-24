import { ExternalLink } from 'lucide-react';

const AdBanner = () => {
  return (
    <a
      href="https://lanaaihelper.ru"
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-0 left-0 right-0 bg-gradient-to-r from-gray-800 to-gray-900 text-white py-2 px-4 flex items-center justify-center gap-2 z-40"
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}
    >
      <span className="text-xs text-gray-400">Разработано:</span>
      <span className="text-sm font-medium">Lana AI Helper</span>
      <ExternalLink className="w-3 h-3 text-gray-400" />
    </a>
  );
};

export default AdBanner;
